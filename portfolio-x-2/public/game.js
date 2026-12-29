{
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
// ---------- rules ----------
const total=m=>{let t=0;for(let i=0;i<12;i++)if(m>>i&1)t+=i+1;return t};
const bySum=Array.from({length:13},()=>[]);
for(let m=1;m<4096;m++){const t=total(m);if(t<13)bySum[t].push(m)}
const moves=(open,r)=>bySum[r].filter(s=>(s&open)===s);
const oneOk=open=>open>0&&open<64;
// best[open] = lowest average final score reachable from that position
const best=new Float64Array(4096);
const avg=(open,dice)=>{let e=0;
  for(let r=dice;r<=6*dice;r++){const p=dice===1?1/6:(6-Math.abs(7-r))/36;let b=Infinity;
    for(const s of moves(open,r))b=Math.min(b,best[open^s]);
    e+=p*(b===Infinity?total(open):b)}
  return e};
for(let m=1;m<4096;m++)best[m]=oneOk(m)?Math.min(avg(m,1),avg(m,2)):avg(m,2);
const bestMove=(open,r)=>moves(open,r).reduce((a,b)=>best[open^b]<best[open^a]?b:a);
const bestDice=open=>oneOk(open)&&avg(open,1)<avg(open,2)?1:2;
// ---------- state ----------
let S={phase:'home',place:'apart',mode:1,len:1,round:1,played:0,level:'easy',n:12,names:['','','','',''],players:[],cur:0,first:0,open:4095,roll:null,sel:0,hint:0,step:'roll'};
try{Object.assign(S,JSON.parse(localStorage.getItem('stb-setup')||'{}'))}catch(e){}
S.mode=Math.min(3,Math.max(1,S.mode|0));
let timer=0,busy=false;
let myId='';try{myId=localStorage.getItem('stb-id')||''}catch(e){}
if(!/^[a-z0-9]{6,20}$/.test(myId)){myId='p'+Math.random().toString(36).slice(2,12).padEnd(8,'0');try{localStorage.setItem('stb-id',myId)}catch(e){}}
// at most 14 visible characters, never cutting an emoji in half
const parts=s=>window.Intl?.Segmenter?[...new Intl.Segmenter().segment(s)].map(x=>x.segment):[...s];
const clip=s=>{let o='',n=0;for(const c of parts(String(s))){if(++n>14||o.length+c.length>40)break;o+=c}return o};
const T=window.TABLE||{},online=!!(T.url&&T.key);
const mine=()=>S.online?me().id===myId:!me().cpu;
const sum=()=>S.roll.reduce((x,y)=>x+y,0);
const me=()=>S.players[S.cur];
const list=m=>[...Array(12).keys()].filter(i=>m>>i&1).map(i=>i+1).join(' + ');
const later=(f,ms)=>{clearTimeout(timer);timer=setTimeout(f,ms)};
function save(){try{localStorage.setItem('stb-setup',JSON.stringify({place:S.place,mode:S.mode,len:S.len,level:S.level,n:S.n,names:S.names}))}catch(e){}}
// ---------- drawing ----------
const pips=[,[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
const side=v=>[...Array(9).keys()].map(i=>`<i class="${pips[v].includes(i)?'p':''}"></i>`).join('');
const where={1:'',6:'rotateY(180deg)',3:'rotateY(90deg)',4:'rotateY(-90deg)',5:'rotateX(90deg)',2:'rotateX(-90deg)'},turnTo={1:[0,0],6:[0,180],3:[0,-90],4:[0,90],5:[-90,0],2:[90,0]};
const pose=(v,x=0,y=0)=>`rotateX(-16deg) rotateY(-14deg) rotateX(${turnTo[v][0]+x}deg) rotateY(${turnTo[v][1]+y}deg)`;
const cubes=a=>a.map(v=>`<div class="die" role="img" aria-label="${v}"><div class="cube" style="transform:${pose(v)}">${[1,2,3,4,5,6].map(f=>`<div style="transform:${where[f]} translateZ(33px)">${side(f)}</div>`).join('')}</div></div>`).join('');
const drawDice=a=>$('dice').innerHTML=cubes(a);
function opts(id,key,arr){$(id).innerHTML=arr.map(([v,t])=>`<button data-k="${key}" data-v="${v}" aria-pressed="${S[key]==v}">${t}</button>`).join('')}
function drawNames(){const c=S.place==='here'?S.mode+1:1;$('nl').textContent=c>1?"Players' names, in turn order":"What's your name?";
  $('names').innerHTML=S.names.slice(0,c).map((x,i)=>`<input id="name${i}" autocomplete="off" aria-label="Player ${i+1} name" placeholder="${c>1?`Player ${i+1} name`:'Type your name'}" value="${esc(x)}">`).join('')}
const lens=c=>c>2?[[1,'One game'],[3,'First to 2 wins'],[5,'First to 3 wins']]:[[1,'One game'],[3,'Best of 3'],[5,'Best of 5']];
const need=()=>(S.len+1)/2;
// the match is over when one player alone has enough wins, so a shared win can't end it in a tie
function champ(){const t=Math.max(...S.players.map(p=>p.m)),w=S.players.filter(p=>p.m===t);return t>=need()&&w.length===1?w[0]:null}
// tables this phone has joined, newest first, so that several games can go on side by side
let tables=[];try{tables=JSON.parse(localStorage.getItem('stb-tables')||'[]')}catch(e){}
if(!Array.isArray(tables))tables=[];tables=tables.filter(t=>t&&/^[A-Z0-9]{6}$/.test(t.code)).slice(0,6);
const keepTables=()=>{try{localStorage.setItem('stb-tables',JSON.stringify(tables))}catch(e){}};
function remember(){const who=seats.filter(s=>s.id!==myId).map(s=>s.name).join(', ')||tables.find(t=>t.code===S.code)?.who||'';
  tables=[{code:S.code,who},...tables.filter(t=>t.code!==S.code)].slice(0,6);keepTables()}
const forget=c=>{tables=tables.filter(t=>t.code!==c);keepTables()};
// the front screen: carry on with a game, or start one of three kinds
const status={};
const playing=()=>S.phase==='play'||S.phase==='over';
let saved=null;try{saved=JSON.parse(localStorage.getItem('stb-game')||'null')}catch(e){}
if(!saved||!Array.isArray(saved.players)||!['play','over'].includes(saved.phase))saved=null;
function saveGame(){if(S.online)return;
  saved=playing()?JSON.parse(JSON.stringify(Object.fromEntries(['phase','place','level','n','len','round','played','players','cur','first','open','roll','sel','step','last'].map(k=>[k,S[k]])))):null;
  try{saved?localStorage.setItem('stb-game',JSON.stringify(saved)):localStorage.removeItem('stb-game')}catch(e){}}
function drawHome(){
  if(!$('hdice').firstChild)$('hdice').innerHTML=cubes([5,3]);
  const rows=(saved?`<button class="go" data-h="resume">Continue your game<small>${esc(saved.players.map(p=>p.name).join(', '))}</small></button>`:'')
    +(online?tables.map(t=>{const s=status[t.code]||{};return`<button class="${s.mine?'go':''}" data-t="${t.code}">${t.who?`Play with ${esc(clip2(t.who))}`:`Table ${t.code}`}<small>${esc(s.text||'Tap to go back to this table')}</small></button>`}).join(''):'');
  $('cont').innerHTML=rows?`<p>Keep playing</p>${rows}`:'';
  $('ways').innerHTML=(rows?'<p>Start something new</p>':'')+[...(online?[['apart','Play with family','Everyone on their own phone']]:[]),['here','Share this phone','2 to 4 people, taking turns'],['cpu','Play the computer','Just you']].map(([v,t,d],i)=>`<button class="${!rows&&!i?'go':''}" data-w="${v}">${t}<small>${d}</small></button>`).join('')}
async function checkTables(){if(!online)return;
  await Promise.all(tables.map(async({code})=>{const t=openTable(code);let s=null;t.sub(x=>s=x);
    try{if(!await t.find())forget(code);else{const g=clean(s.game),on=g&&g.phase==='play',p=on&&g.players[g.cur],mineNow=on&&p.id===myId;
      status[code]={mine:mineNow,text:on?mineNow?"It's your turn":`Waiting for ${p.name}`:g&&g.phase==='over'?'Ready for the next game':'No game going right now'}}}catch(e){}t.close()}));
  if(S.phase==='home')drawHome()}
const clip2=s=>String(s).slice(0,180);
let typing=false; // entering a table code by hand
function drawSetup(){const c=$('code').value.trim(),ap=S.place==='apart';
  $('sh').textContent=ap?c&&!typing?`Join table ${c}`:'Play with family':S.place==='here'?'Share this phone':'Play the computer';
  opts('mode','mode',[[1,'One on one'],[2,'3 players'],[3,'4 players']]);
  opts('level','level',[['easy','Easy'],['tough','Tough']]);opts('size','n',[[9,'1 to 9'],[12,'1 to 12']]);
  $('lv').hidden=S.place!=='cpu';$('mlv').hidden=ap;opts('mlen','len',lens(S.place==='here'?S.mode+1:2));
  $('mv').hidden=S.place!=='here';$('sv').hidden=ap;$('cv').hidden=!ap||!typing;$('hascode').hidden=!ap||typing;$('hascode').textContent=c?'Use a different code':'I have a table code';
  $('start').textContent=!ap?'Start game':c||typing?'Join table':'Start a table';drawNames()}
function drawTiles(){const t=$('tiles');
  if(t.children.length!==S.n){t.style.setProperty('--cols',S.n);
    t.innerHTML=[...Array(S.n).keys()].map(i=>`<button data-i="${i}" style="--i:${i}">${i+1}</button>`).join('')}
  t.classList.toggle('stuck',S.phase==='play'&&S.step==='done'&&!busy&&S.open>0);
  if(S.open===(1<<S.n)-1&&t.querySelector('.shut')){t.classList.add('deal');setTimeout(()=>t.classList.remove('deal'),1000)}
  const can=S.phase==='play'&&S.step==='pick'&&mine()&&!busy;
  [...t.children].forEach((b,i)=>{const o=S.open>>i&1,s=S.sel>>i&1;
    b.className=!o?'shut':s?'sel':S.hint>>i&1?'hint':'';b.disabled=!o||!can;b.setAttribute('aria-pressed',!!s);
    b.setAttribute('aria-label',`${i+1}${o?'':', shut'}`)})}
function draw(){
  const lob=S.phase==='lobby',front=S.phase==='home',end=S.phase==='ended',set=front||lob||S.phase==='setup';
  $('home').hidden=!front;$('setup').hidden=S.phase!=='setup';$('lobby').hidden=!lob;$('play').hidden=set;
  $('help').hidden=$('scores').hidden=!front;$('menu').hidden=!playing();$('back').hidden=front||playing();$('back').textContent=lob||end?'Home':'Back';
  if(!playing()&&$('menubox').open)$('menubox').close();
  drawTiles();if(!set)saveGame();$('tally').innerHTML='';
  $('seats').innerHTML=set||end?'':S.players.map((p,i)=>`<div class="${S.phase==='play'&&i===S.cur?'now':''}">${esc(p.name)}<b>${S.phase==='play'&&i===S.cur?total(S.open):p.score??'–'}</b><small>${S.len>1?`${p.m} of ${need()} wins`:`${p.wins} ${p.wins===1?'win':'wins'}`}</small></div>`).join('');
  const wins=S.players.map(p=>S.len>1?p.m:p.wins),top=Math.max(0,...wins),ahead=S.players.filter((p,i)=>wins[i]===top),done=S.players.filter(p=>p.score!=null);
  $('lead').hidden=!playing();
  if(playing()){const low=done.length?Math.min(...done.map(p=>p.score)):null;
    $('lead').textContent=[top?ahead.length===1?`👑 ${ahead[0].name} leads with ${top} ${top===1?'win':'wins'}`:`👑 ${ahead.map(p=>p.name).join(' and ')} are tied for the lead`:'',S.phase==='play'&&low!=null?`Score to beat: ${low}`:''].filter(Boolean).join('. ')||'No wins yet. Lowest score takes the first one.'}
  if(!(S.phase==='over'||end))stopBoom();
  if(front)return drawHome();
  if(lob)return drawLobby();if(set)return drawSetup();
  const ready=S.phase==='play'&&S.step==='roll'&&mine()&&!busy;
  if(!busy){$('dice').className=ready?'ready':'';S.phase!=='play'?$('dice').innerHTML='':drawDice(S.roll||[5,3])}
  let m='',a=[];const n=esc(S.phase==='play'?me().name:''),cpu=S.phase==='play'&&!mine();
  $('dice').hidden=end||S.phase==='over';
  if(end){const l=[...S.players].sort((x,y)=>y.wins-x.wins),t=l[0].wins,w=l.filter(p=>p.wins===t).map(p=>esc(p.name));
    if(t)boom(l.filter(p=>p.wins===t).map(p=>p.name),`end${S.gid||''}${S.played}`);else stopBoom();
    m=!t?'Series over. No games were finished, so there\'s nothing to add up.':w.length>1?`${w.join(' and ')} tie the series! 🏆`:`${w[0]} wins the series! 🏆`;
    if(t)$('tally').innerHTML=`<ol class="rank">${l.map(p=>`<li><strong>${l.findIndex(q=>q.wins===p.wins)+1}</strong><div>${esc(p.name)}</div><strong>${p.wins}<span>${p.wins===1?'win':'wins'}</span></strong></li>`).join('')}</ol><p>${S.played?`${S.played} ${S.played===1?'game':'games'} played. `:''}Added to the leaderboard.</p>`;
    a=[['fresh','New series',1],['board','Leaderboard',0]]}
  else if(S.phase==='over'){
    const lo=Math.min(...S.players.map(p=>p.score)),w=S.players.filter(p=>p.score===lo).map(p=>esc(p.name));
    boom(S.players.filter(p=>p.score===lo).map(p=>p.name),`${S.gid||''}${S.played}`);
    m=(w.length>1?`${w.join(' and ')} tie`:`${w[0]} wins`)+(lo?` with ${lo}.`:' by shutting the box!');a=[['again','Play again',1]];
    if(S.len>1){const c=champ();m=c?`${esc(c.name)} wins the match${S.players.length>2?` with ${c.m} wins`:`, ${S.players.map(p=>p.m).sort((x,y)=>y-x).join(' to ')}`}! 🏆`:`Round ${S.round}: ${m} First to ${need()} takes the match.`;a=[['again',c?'New match':'Next round',1]]}
    if(inIt())a.push(['end','End series',0]);else a=[]}
  else if(busy)m=`${n} is rolling…`;
  else if(S.step==='roll'){m=cpu?`${S.last?`${n} shut ${list(S.last)}. `:''}Waiting for ${n} to roll.`:S.open===(1<<S.n)-1?`${n}, it's your turn. Tap the dice to roll.`:oneOk(S.open)?`${n}, roll again. One die or two?`:`${n}, tap the dice to roll again.`;
    if(!cpu)a=oneOk(S.open)?[['r2','Roll 2 dice',1],['r1','Roll 1 die',1]]:[['r2','Roll the dice',1]]}
  else if(S.step==='pick'){const r=S.roll.reduce((x,y)=>x+y),t=total(S.sel);
    m=cpu?`${n} rolled ${r}${S.sel?` and shuts ${list(S.sel)}`:S.online?' and is choosing tiles':''}.`:S.sel?`${t===r&&!list(S.sel).includes('+')?`${r}. Closing…`:list(S.sel)}${t===r?!list(S.sel).includes('+')?'':` = ${r}. Closing…`:t<r?` = ${t}. You need ${r-t} more.`:` = ${t}. That's ${t-r} too many.`}`:`You rolled ${r}. Pick tiles that add up to ${r}.`;
    if(!cpu)a=[['shut','Shut tiles now',1,t!==r],['hint','Hint',0]]}
  else{const s=total(S.open),r=S.roll.reduce((x,y)=>x+y),k=S.players.filter(p=>p.score==null).length;
    m=s?`${n} rolled ${r}. Nothing adds up to ${r}, so ${n} scores ${s}.`:`${n} shut the box! Score: 0.`;
    if(mine()||!S.online)a=[['next',k>1?`Next: ${esc(S.players[(S.cur+1)%S.players.length].name)}`:'See who won',1]]}
  if(S.online&&S.phase==='play'&&!mine())a=[['nudge',`Text ${n} a nudge`,0]];
  const had=$('acts').contains(document.activeElement);
  $('msg').innerHTML=m;$('acts').innerHTML=a.map(([id,t,main,off])=>`<button data-a="${id}" class="${main?'main':''}" ${off?'disabled':''}>${t}</button>`).join('');
  if(had)$('acts').querySelector('button:not(:disabled)')?.focus();
}
// ---------- the dice explode and spell the winner's name ----------
let boomKey='',boomRun=0;
function stopBoom(){if(!boomKey&&$('boom').hidden)return;boomKey='';cancelAnimationFrame(boomRun);$('boom').hidden=true}
function boom(names,key){if(key===boomKey)return;stopBoom();boomKey=key;
  const c=$('boom');c.hidden=false;const W=c.clientWidth||340,H=c.clientHeight||190,d=Math.min(2,devicePixelRatio||1),x=c.getContext('2d',{willReadFrequently:true});c.width=W*d;c.height=H*d;
  // write the name small, then turn its ink into pieces
  const lines=names.length>2?['Tie!']:names.length>1?[names[0]+' &',names[1]]:names,room=(H-26)/lines.length;let size=Math.min(124,room*.8);const font=s=>`700 ${s}px "Libre Baskerville",Georgia,serif`;
  x.setTransform(d,0,0,d,0,0);x.font=font(size);const wide=Math.max(...lines.map(l=>x.measureText(l).width));size*=Math.min(1,(W-36)/wide);
  x.font=font(size);x.textAlign='center';x.textBaseline='middle';const write=()=>{x.fillStyle='#f2c14e';lines.forEach((l,i)=>x.fillText(l,W/2,H/2+(i-(lines.length-1)/2)*Math.min(room,size*1.25)))};write();
  const px=x.getImageData(0,0,c.width,c.height).data,gap=Math.max(2.2,size/27),bits=[];
  for(let v=0;v<H;v+=gap)for(let u=0;u<W;u+=gap){const i=(Math.floor(v*d)*c.width+Math.floor(u*d))*4;if(px[i+3]>120)bits.push({u,v,col:`rgb(${px[i]},${px[i+1]},${px[i+2]})`})}
  const s=62,at=[W/2-s*.75,W/2+s*.75],calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  for(const b of bits){const k=Math.random()<.5?0:1,a=Math.random()*6.283,f=(.25+Math.random()*.75)*W*.62;b.x=at[k]+(Math.random()-.5)*s;b.y=H/2+(Math.random()-.5)*s;b.ex=b.x+Math.cos(a)*f;b.ey=b.y+Math.sin(a)*f*.62;b.w=Math.random()*.22;b.r=Math.random()*6-3;b.white=Math.random()<.8}
  const die=(cx,v,rot,g)=>{x.save();x.translate(cx,H/2);x.rotate(rot);x.scale(g,g);x.fillStyle='#fffaf0';x.beginPath();x.roundRect?x.roundRect(-s/2,-s/2,s,s,12):x.rect(-s/2,-s/2,s,s);x.fill();x.fillStyle='#1d120a';for(const p of pips[v]){x.beginPath();x.arc((p%3-1)*s*.27,(Math.floor(p/3)-1)*s*.27,s*.085,0,7);x.fill()}x.restore()};
  const out=t=>1-(1-t)**3,soft=t=>t<.5?4*t**3:1-(-2*t+2)**3/2,sq=gap*.98;
  const frame=ms=>{x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,W,H);
    if(ms<650){const t=ms/650,q=Math.sin(ms/22)*.16*t;die(at[0],6,q,1+t*.22);die(at[1],6,-q,1+t*.22);return true}
    const e=Math.min(1,(ms-650)/480),g=Math.min(1.22,Math.max(0,(ms-1050)/1150));let more=false;
    for(const b of bits){const m=soft(Math.min(1,Math.max(0,g-b.w))),o=out(e),X=b.x+(b.ex-b.x)*o,Y=b.y+(b.ey-b.y)*o;if(m<1)more=true;
      const z=sq*(1+(1-m)*1.3);x.fillStyle=m<.85&&b.white?'#fffaf0':b.col;x.save();x.translate(X+(b.u-X)*m,Y+(b.v-Y)*m);x.rotate(b.r*(1-m));x.fillRect(-z/2,-z/2,z,z);x.restore()}
    if(!more){x.clearRect(0,0,W,H);write()}
    return more};
  if(calm){frame(9999);return}
  try{[523,659,784,1047].forEach((f,i)=>{if(ear?.state!=='running')return;const o=ear.createOscillator(),g=ear.createGain(),t=ear.currentTime+.62+i*.11;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.2,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.5);o.connect(g).connect(ear.destination);o.start(t);o.stop(t+.55)})}catch(e){}
  const t0=performance.now(),run=n=>{if(frame(n-t0))boomRun=requestAnimationFrame(run)};boomRun=requestAnimationFrame(run)}
// ---------- play ----------
const inIt=()=>!S.online||S.players.some(p=>p.id===myId);
function newRound(){Object.assign(S,{phase:'play',cur:S.first});S.players.forEach(p=>p.score=null);newTurn()}
// newTurn, a finished roll, shut and next each publish the shared game when playing from different houses
function newTurn(){Object.assign(S,{open:(1<<S.n)-1,roll:null,sel:0,hint:0,last:0,step:'roll'});push();go()}
function go(){draw();if(S.phase==='play'&&!S.online&&me().cpu&&!busy)later(cpuStep,S.step==='pick'&&S.sel?1500:1000)}
const face=()=>1+Math.floor(Math.random()*6),dice=d=>Array.from({length:d},face);
// throw the dice in from the side, bouncing and spinning, so that they stop on the given numbers
function throwDice(vals,done){busy=true;$('dice').className='';drawDice(vals);draw();
  const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,ms=calm?450:1300,w=$('felt').clientWidth;
  [...$('dice').children].forEach((d,i)=>{const c=d.firstChild,v=vals[i],s=i?1:-1;if(!d.animate)return;
    if(calm){d.animate([{opacity:0},{opacity:1}],{duration:ms});return}
    d.animate([{transform:`translate(${-w*.75}px,${60+s*25}px)`,easing:'cubic-bezier(.2,.6,.4,1)'},{transform:`translate(${-w*.32}px,-70px)`,offset:.28,easing:'cubic-bezier(.6,0,.8,.5)'},{transform:`translate(${w*.06}px,${18+s*12}px)`,offset:.52,easing:'cubic-bezier(.2,.6,.4,1)'},{transform:`translate(${w*.09}px,-26px)`,offset:.68,easing:'cubic-bezier(.6,0,.8,.5)'},{transform:`translate(${w*.04}px,6px)`,offset:.84},{transform:'none'}],{duration:ms});
    c.animate([{transform:pose(v,-1080-i*360,-720)},{transform:pose(v)}],{duration:ms,easing:'cubic-bezier(.15,.55,.35,1)'})});
  later(()=>{busy=false;done()},ms+60)}
function roll(d){if(busy||S.step!=='roll')return;S.sel=S.hint=0;S.roll=Array.from({length:d},()=>1+Math.floor(Math.random()*6));
  S.step=moves(S.open,sum()).length?'pick':'done';push();throwDice(S.roll,go)}
function shut(){clearTimeout(auto);if(!S.roll||S.step!=='pick'||total(S.sel)!==sum())return;S.open^=S.sel;S.last=S.sel;S.sel=S.hint=0;S.step=S.open?'roll':'done';push();go()}
function next(){me().score=total(S.open);
  if(S.players.some(p=>p.score==null)){S.cur=(S.cur+1)%S.players.length;return newTurn()}
  const lo=Math.min(...S.players.map(p=>p.score));S.players.forEach(p=>{if(p.score===lo){p.wins++;p.m++}});S.played++;S.phase='over';S.roll=null;if(!S.online)keep(lo);push();draw()}
// add up the series and close it. The database does the same for a shared table, once
function endSeries(){clearTimeout(timer);clearTimeout(auto);busy=false;const t=Math.max(...S.players.map(p=>p.wins));
  if(!S.online&&t>0){const b=local();for(const p of S.players)if(p.wins===t){const e=b['n:'+p.name.toLowerCase()];if(e)e.series=(e.series||0)+1}try{localStorage.setItem('stb-board',JSON.stringify(b))}catch(e){}}
  Object.assign(S,{phase:'ended',roll:null,sel:0,hint:0,open:(1<<S.n)-1});push();draw()}
function cpuStep(){const hard=S.level==='tough';
  if(S.step==='roll')return roll(hard?bestDice(S.open):2);
  if(S.step==='pick'){if(S.sel)return shut();
    const r=S.roll.reduce((x,y)=>x+y),o=moves(S.open,r);S.sel=hard?bestMove(S.open,r):o[Math.floor(Math.random()*o.length)];return go()}
}
// ---------- leaderboard ----------
let board={},lastCode='';try{lastCode=localStorage.getItem('stb-table')||''}catch(e){}
const local=()=>{try{return JSON.parse(localStorage.getItem('stb-board')||'{}')||{}}catch(e){return{}}};
function keep(lo){const b=local();for(const p of S.players){const k='n:'+p.name.toLowerCase(),e=b[k]||{games:0,wins:0,shut:0,best:99};
    b[k]={...e,name:p.name,games:e.games+1,wins:e.wins+(p.score===lo),shut:e.shut+(p.score===0),best:Math.min(e.best,p.score)}}
  try{localStorage.setItem('stb-board',JSON.stringify(b))}catch(e){}}
function ranks(b,empty){const int=v=>Math.max(0,Math.floor(Number(v))||0),l=Object.values(b||{}).filter(x=>x&&typeof x==='object').map(x=>({name:clip(x.name),games:int(x.games),wins:int(x.wins),shut:int(x.shut),best:int(x.best),series:int(x.series)})).sort((x,y)=>y.wins-x.wins||x.best-y.best||x.games-y.games).slice(0,20);
  return l.length?`<ol class="rank">${l.map((x,i)=>`<li><strong>${i+1}</strong><div>${esc(x.name)}<span>${x.series?`${x.series} series won, best`:'Best'} score ${x.best}, ${x.games} ${x.games===1?'game':'games'}${x.shut?`, shut the box ${x.shut===1?'once':x.shut+' times'}`:''}</span></div><strong>${x.wins}<span>${x.wins===1?'win':'wins'}</span></strong></li>`).join('')}</ol>`:`<p>${empty}</p>`}
async function showBoard(){const code=S.online&&live?S.code:online?lastCode:'';
  const show=(b,msg)=>$('ranks').innerHTML=(code?`<h3>Table ${esc(code)}</h3>${b?ranks(b,'No finished games at this table yet.'):`<p>${msg}</p>`}`:'')+`<h3>On this phone</h3>${ranks(local(),'No finished games yet. Games against the computer or on one shared phone show up here.')}`;
  show(S.online&&live?board:null,'Loading…');if(!$('scorebox').open)$('scorebox').showModal();
  if(code&&!(S.online&&live)){const t=openTable(code);let b=null;t.sub(s=>b=s.board||{});try{const ok=await t.find();show(b,ok?'':"This table isn't there any more.")}catch(e){show(null,"Couldn't load this table's scores. Check your connection.")}t.close()}}
$('help').onclick=()=>$('helpbox').showModal();$('scores').onclick=showBoard;
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target.closest('[data-close]'))d.close()}));
// ---------- different houses: one shared table ----------
// the server's copy of the table, read about once a second while the page is showing
function openTable(code){
  const call=async(fn,body)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),8000);
    try{const r=await fetch(`${T.url}/rest/v1/rpc/${fn}`,{method:'POST',signal:c.signal,headers:{apikey:T.key,'Content-Type':'application/json'},body:JSON.stringify({p_code:code,...body})});
      if(!r.ok)throw Error(r.status);return await r.json()}finally{clearTimeout(t)}};
  let v=0,now=null,stop=false,miss=0,tick=0;const subs=[];
  const got=s=>{if(stop||!s||s.v<=v)return;v=s.v;now=s;subs.forEach(f=>f(s))};
  const poll=async()=>{clearTimeout(tick);if(stop)return;
    if(!document.hidden)try{const s=await call('stb_get');if(stop)return;got(s);if(miss>2)note('');miss=0}catch(e){if(++miss===3&&!stop)note('Connection lost. Still trying to reach the table.')}
    clearTimeout(tick);if(!stop)tick=setTimeout(poll,1000)};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!stop)poll()});
  const write=async(fn,body)=>{const s=await call(fn,body);if(!s)throw Error('gone');got(s);if(fn!=='stb_open')ping(code)};
  const sub=f=>{subs.push(f);if(now)f(now)};
  return{code,find:async()=>{const s=await call('stb_get');got(s);return!!s},make:()=>write('stb_open'),start:poll,close(){stop=true;clearTimeout(tick)},
    play:d=>write('stb_play',{p_game:d}),seat:(id,name)=>write('stb_seat',{p_id:id,p_name:name}),sub}}
let db=null,seats=[],raw=null,live=false,sending=0,queue=Promise.resolve();
const game=()=>({set:d=>db.play(d)}),seat=id=>({set:d=>db.seat(id,d.name),delete:()=>db.seat(id,null)}),rid=()=>Math.random().toString(36).slice(2,10);
const seated=()=>seats.some(s=>s.id===myId);
function note(t,retry){$('net').hidden=!t;$('net').textContent=t||'';if(retry){const b=document.createElement('button');b.textContent='Try again';b.onclick=()=>{note('');retry()};$('net').append(b)}}
function failed(e,retry){note("That didn't reach the other houses.",retry)}
function push(){if(!S.online)return;S.stamp=rid();
  const d=JSON.parse(JSON.stringify({gid:S.gid,stamp:S.stamp,phase:S.phase,n:S.n,len:S.len,round:S.round,played:S.played,players:S.players,cur:S.cur,first:S.first,open:S.open,roll:S.roll,step:S.step,last:S.last||0}));
  sending++;queue=queue.then(()=>game().set(d)).then(()=>{note('')},e=>failed(e,()=>push())).then(()=>{sending--;if(!sending)take()})}
// shared data is untrusted: force every field to the shape the page expects
function clean(d){if(!d||!Array.isArray(d.players)||!d.players.length||!['play','over','ended'].includes(d.phase))return null;
  const int=(v,a,b)=>Math.min(b,Math.max(a,Math.floor(Number(v))||0)),n=d.n===9?9:12,ps=d.players.slice(0,5);
  const g={gid:String(d.gid),stamp:String(d.stamp),phase:d.phase,n,len:[1,3,5].includes(d.len)?d.len:1,round:int(d.round,1,999),played:int(d.played,0,9999),cur:int(d.cur,0,ps.length-1),first:int(d.first,0,ps.length-1),open:int(d.open,0,(1<<n)-1),last:int(d.last,0,4095),
    roll:Array.isArray(d.roll)&&d.roll.length?d.roll.slice(0,2).map(v=>int(v,1,6)):null,step:['roll','pick','done'].includes(d.step)?d.step:'roll',
    players:ps.map(p=>({id:String(p?.id),name:clip(p?.name),score:p?.score==null?null:int(p.score,0,78),wins:int(p?.wins,0,9999),m:int(p?.m,0,99)}))};
  if(g.step!=='roll'&&!g.roll&&g.phase==='play')g.step='roll';return g}
function take(){if(!S.online||sending)return;const g=clean(raw);
  if(S.phase==='lobby'){if(g&&g.phase!=='ended'&&g.players.some(p=>p.id===myId))return enter(g);return draw()}
  if(!g||g.stamp===S.stamp)return;enter(g)}
function enter(g){const fresh=g.roll&&g.step!=='roll'&&!(S.phase==='play'&&S.gid===g.gid&&String(S.roll)===String(g.roll)&&S.open===g.open);
  clearTimeout(timer);busy=false;const was=S.phase==='play'&&mine();Object.assign(S,g,{sel:0,hint:0});if(S.phase==='play'&&!was&&mine())tell("It's your turn!");fresh?throwDice(g.roll,draw):draw()}
function drawLobby(){const g=clean(raw),on=g&&g.phase!=='ended';$('lsum').textContent=`Game options: ${lens(seats.length).find(x=>x[0]===S.len)[1].toLowerCase()}, ${S.n} tiles`;opts('llen','len',lens(seats.length));opts('lsize','n',[[9,'1 to 9'],[12,'1 to 12']]);
  $('inv').hidden=!live;$('sms').href=text(`Come play Shut the box with me! ${link()}`);$('shown').textContent=S.code||'';
  $('ltext').textContent=!live?'Connecting to the table…':seats.length<2?'Waiting for someone else to join. Send them the invite link.':on?'A game is already going.':'Everyone here? Start when you\'re ready.';
  $('who').innerHTML=seats.map(s=>`<div><span>${esc(s.name)}${s.id===myId?' (you)':''}</span><button data-out="${esc(s.id)}">${s.id===myId?'Leave':'Remove'}</button></div>`).join('');
  if(dup&&!seats.some(s=>s.id===dup.id))dup=null;
  drawAlerts();
  if(dup&&!seated()){$('ltext').textContent=`${dup.name} is already at this table. Is that you?`;$('lacts').innerHTML='<button class="main" data-l="me">Yes, that\'s me</button><button data-l="notme">No, I\'ll change my name</button>';return}
  $('lacts').innerHTML=(on?`<button class="main" data-l="watch">${g.players.some(p=>p.id===myId)?'Back to the game':'Watch the game'}</button>`:'')
    +(live&&!seated()?`<button class="${on?'':'main'}" data-l="sit" ${seats.length>3?'disabled':''}>${seats.length>3?'Table is full':'Sit down'}</button>`:'')
    +`<button class="${on?'':'main'}" data-l="deal" ${live&&seated()&&seats.length>1?'':'disabled'}>${on?'Start a new game instead':'Start game'}</button>`}
let dup=null;
function setId(id){myId=id;try{localStorage.setItem('stb-id',id)}catch(e){}saveSub()}
function sit(){if(!live||seated())return;const nm=clip(S.names[0].trim()).toLowerCase();dup=seats.find(s=>s.name.trim().toLowerCase()===nm)||null;if(dup)return draw();if(seats.length>3)return;seat(myId).set({name:clip(S.names[0].trim())||'Player',at:Date.now()}).then(()=>note(''),e=>failed(e,sit))}
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',newCode=()=>[...crypto.getRandomValues(new Uint8Array(6))].map(x=>ABC[x%32]).join('');
const text=t=>'sms:?&body='+encodeURIComponent(t);
const link=()=>location.origin+'/?t='+S.code;
async function connect(code){
  db?.close();const t=db=openTable(code||newCode());live=false;raw=null;seats=[];S.code=t.code;draw();
  try{if(!code)await t.make();else if(!await t.find()){if(db!==t)return;forget(code);form('');note(`There's no table with the code ${code}. Check it, or start a new table.`);return}}
  catch(e){if(db===t){form(code||'');note("Couldn't reach the table. Check your connection and try again.")}return}
  if(db!==t)return;
  live=true;history.replaceState({in:1},'','/?t='+t.code);lastCode=t.code;try{localStorage.setItem('stb-table',t.code)}catch(e){}
  let first=true;t.sub(s=>{const had=seats.map(x=>x.id);raw=s.game;board=s.board||{};if(S.online&&live&&$('scorebox').open)showBoard();seats=Object.entries(s.seats||{}).map(([id,x])=>({id,name:clip(x?.name??'Player'),at:Number(x?.at)||0})).sort((x,y)=>x.at-y.at);
    if(seated())remember();if(!first)for(const x of seats)if(x.id!==myId&&!had.includes(x.id))tell(`${x.name} joined the table`);first=false;take()});
  sit();draw();t.start()}
const pushy='serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window,apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
let subbed=false,asking=false;
const api=(p,o={})=>fetch(T.url+p,{...o,headers:{apikey:T.key,'Content-Type':'application/json'}});
const ping=code=>api('/functions/v1/stb-notify',{method:'POST',body:JSON.stringify({code}),keepalive:true}).catch(()=>{});
const here=on=>{if(online&&subbed)api('/rest/v1/rpc/stb_here',{method:'POST',body:JSON.stringify({p_id:myId,p_on:on}),keepalive:true}).catch(()=>{})};
setInterval(()=>{if(S.online&&!document.hidden)here(true)},6000);
document.addEventListener('visibilitychange',()=>here(!document.hidden&&!!S.online));addEventListener('pagehide',()=>here(false));
async function saveSub(ask){if(!online||!pushy||Notification.permission!=='granted')return false;
  try{const reg=await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;let s=await reg.pushManager.getSubscription();
    if(!s){if(!ask)return false;const{key}=await(await api('/functions/v1/stb-notify')).json();
      const raw=atob(key.replace(/-/g,'+').replace(/_/g,'/'));s=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))})}
    const k=s.toJSON().keys,r=await api('/rest/v1/rpc/stb_sub',{method:'POST',body:JSON.stringify({p_id:myId,p_endpoint:s.endpoint,p_p256dh:k.p256dh,p_auth:k.auth})});
    if(!r.ok)throw Error(r.status);subbed=true;if(S.online)here(true);return true}catch(e){return false}}
async function askAlerts(){asking=true;drawAlerts();try{if(await Notification.requestPermission()==='granted'&&!await saveSub(true))note("Alerts couldn't be turned on. Check your connection and try again.")}catch(e){}asking=false;drawAlerts()}
function drawAlerts(){for(const b of document.querySelectorAll('.al')){b.hidden=!live;
  b.innerHTML=!pushy?apple&&!standalone()?`<span>Want an alert when it's your turn? Tap Share, then <b>Add to Home Screen</b>. Open the game from there and join table <b>${esc(S.code)}</b>.</span>`:'<span>This browser can\'t send alerts.</span>'
    :subbed?'<span>Alerts are on for your turn.</span>'
    :Notification.permission==='denied'?'<span>Alerts are blocked. Allow notifications for this game in your phone\'s settings.</span>'
    :`<span>Get an alert when it's your turn</span><button data-l="alert" ${asking?'disabled':''}>${asking?'Turning on…':'Turn on'}</button>`}}
if(pushy){navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.go)goTable(String(e.data.go))});saveSub()}
let ear=null,bye=0;
addEventListener('pointerdown',()=>{try{ear??=new (window.AudioContext||window.webkitAudioContext)();if(ear.state==='suspended')ear.resume()}catch(e){}});
function chime(){try{[659,880].forEach((f,i)=>{const o=ear.createOscillator(),g=ear.createGain(),t=ear.currentTime+i*.16;o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.22,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.45);o.connect(g).connect(ear.destination);o.start(t);o.stop(t+.5)})}catch(e){}navigator.vibrate?.(120)}
function tell(t){$('toast').textContent=t;$('toast').classList.add('on');chime();clearTimeout(bye);bye=setTimeout(()=>$('toast').classList.remove('on'),4000)}
function home(){dup=null;db?.close();clearTimeout(timer);clearTimeout(auto);busy=false;try{history.replaceState(history.state,'','/')}catch(e){}
  db=null;live=false;typing=false;$('code').value='';Object.assign(S,{online:false,phase:'home',open:(1<<S.n)-1,sel:0,hint:0,roll:null});draw();checkTables();scrollTo(0,0)}
// the phone's own Back button steps back inside the game
function deeper(){try{if(!history.state?.in)history.pushState({in:1},'')}catch(e){}}
addEventListener('popstate',()=>{const d=document.querySelector('dialog[open]');if(d){d.close();deeper();return}if(S.phase!=='home')home()});
function form(c){home();S.place='apart';S.phase='setup';$('code').value=c;deeper();draw()}
function deal(){S.players=seats.slice(0,4).map(s=>({id:s.id,name:s.name,score:null,wins:0,m:0}));Object.assign(S,{gid:rid(),first:0,round:1,played:0});newRound()}
function toLobby(){clearTimeout(timer);busy=false;Object.assign(S,{phase:'lobby',open:(1<<S.n)-1,sel:0,hint:0,roll:null,stamp:''});take()}
$('invite').onclick=async()=>{const b=$('invite'),say=t=>{b.textContent=t;setTimeout(()=>b.textContent='Share link',2500)};
  if(navigator.share)try{return await navigator.share({title:'Shut the box',text:'Come play Shut the box with me',url:link()})}catch(e){if(e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(link());say('Link copied')}catch(e){note('Send this link: '+link())}};
$('lobby').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled||b.id==='invite')return;const l=b.dataset.l;
  if(b.dataset.out===myId)forget(S.code);if(b.dataset.out)seat(b.dataset.out).delete().catch(x=>failed(x));
  else if(b.dataset.k){S[b.dataset.k]=+b.dataset.v;S.open=(1<<S.n)-1;save();draw()}
  else if(l==='me'){setId(dup.id);dup=null;remember();take();draw()}else if(l==='notme'){form(S.code);$('name0').focus()}else if(l==='sit')sit();else if(l==='alert')askAlerts();else if(l==='deal')deal();else if(l==='watch'){const g=clean(raw);if(g)enter(g)}});
const act={end(){endSeries()},board(){showBoard()},fresh(){if(S.online)return toLobby();S.players.forEach(p=>{p.wins=0;p.m=0});Object.assign(S,{first:0,round:1,played:0});newRound()},nudge(){location.href=text(`${me().name}, it's your turn in Shut the box! ${link()}`)},r1:()=>roll(1),r2:()=>roll(2),shut,next,hint(){S.sel=0;S.hint=bestMove(S.open,S.roll.reduce((x,y)=>x+y));draw()},
  again(){if(S.len>1&&!champ())S.round++;else{S.round=1;S.players.forEach(p=>p.m=0)}S.first=(S.first+1)%S.players.length;newRound()}};
let auto=0;
$('dice').onclick=()=>{if(S.phase==='play'&&S.step==='roll'&&mine()&&!busy)roll(2)};
$('acts').onclick=e=>{const b=e.target.closest('button');if(b)act[b.dataset.a]()};
$('tiles').onclick=e=>{const b=e.target.closest('button');if(b&&!b.disabled){S.sel^=1<<b.dataset.i;S.hint=0;draw();clearTimeout(auto);
  if(total(S.sel)===sum())auto=setTimeout(()=>{if(S.phase==='play'&&S.step==='pick'&&mine())shut()},900)}};
$('setup').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;const k=b.dataset.k,v=b.dataset.v;
  S[k]=k==='level'||k==='place'?v:+v;S.open=(1<<S.n)-1;save();draw();document.querySelector(`[data-k="${k}"][data-v="${v}"]`).focus()});
$('home').onclick=e=>{const b=e.target.closest('button');if(!b)return;note('');
  if(b.dataset.h){Object.assign(S,saved,{online:false});busy=false;deeper();go()}
  else if(b.dataset.t){if(S.names[0].trim())goTable(b.dataset.t);else form(b.dataset.t)}
  else{S.place=b.dataset.w;S.phase='setup';typing=false;$('code').value='';save();deeper();draw();scrollTo(0,0)}};
$('back').onclick=()=>{note('');home()};
$('hascode').onclick=()=>{typing=true;$('code').value='';draw();$('code').focus()};
$('addemoji').onclick=()=>{const o=$('emoji').hidden;$('emoji').hidden=!o;$('addemoji').setAttribute('aria-expanded',o)};
$('menu').onclick=()=>{$('ask').hidden=true;$('mend').hidden=!inIt();$('minv').hidden=!S.online;if(S.online){$('mcode').textContent=S.code;$('msms').href=$('sms').href=text(`Come play Shut the box with me! ${link()}`);drawAlerts()}$('menubox').showModal();$('menubox').scrollTop=0};
$('menubox').addEventListener('click',e=>{const b=e.target.closest('button'),m=b?.dataset.m;if(b?.dataset.l)return askAlerts();if(!m)return;
  if(m==='help'){$('helpbox').showModal();$('helpbox').scrollTop=0}else if(m==='scores')showBoard();
  else if(m==='end'){$('askt').textContent=`End the series${S.online?' for everyone':''}?${S.phase==='play'?" The game you're in the middle of won't count.":''}`;$('ask').hidden=false;b.hidden=true;$('ask').scrollIntoView({block:'nearest'})}
  else if(m==='no'){$('ask').hidden=true;$('mend').hidden=false}
  else{$('menubox').close();m==='yes'?endSeries():home()}});
$('names').oninput=e=>{if(!S.online)note('');if(!e.isComposing){const v=clip(e.target.value);if(v!==e.target.value)e.target.value=v}S.names[+e.target.id.slice(4)]=e.target.value;save()};
let field='name0';$('names').addEventListener('focusin',e=>{if(e.target.id)field=e.target.id});
$('emoji').innerHTML=[['😀','smile'],['🦊','fox'],['🐱','cat'],['🐶','dog'],['🦄','unicorn'],['👑','crown'],['🚀','rocket'],['⭐','star']].map(([x,n])=>`<button data-e="${x}" aria-label="Add ${n}">${x}</button>`).join('');
$('emoji').onclick=e=>{const x=e.target.closest('button')?.dataset.e,i=$(field)||$('name0');if(!x)return;i.value=clip(i.value+x);S.names[+i.id.slice(4)]=i.value;note('');save()};
$('code').oninput=e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'');};
$('start').onclick=()=>{note('');
  const blank=[...$('names').children].find(x=>!x.value.trim());
  if(blank){note($('names').children.length>1?'Add a name for every player first.':'Add your name first.');blank.focus();return}
  if(S.place==='apart'){const c=$('code').value;if((c||typing)&&c.length!==6)return note('Table codes have 6 letters or numbers.');
    Object.assign(S,{online:true,phase:'lobby'});connect(c);return}
  S.online=false;const c=S.place==='here'?S.mode+1:1;
  S.players=S.names.slice(0,c).map((x,i)=>({name:clip(x.trim())||`Player ${i+1}`,cpu:false,score:null,wins:0,m:0}));
  if(S.place==='cpu')S.players.push({name:'Computer',cpu:true,score:null,wins:0,m:0});S.first=0;S.round=1;S.played=0;newRound()};
const standalone=()=>navigator.standalone===true||matchMedia('(display-mode:standalone)').matches;
function goTable(c){if(!online||!/^[A-Z0-9]{6}$/.test(c)||S.online&&S.code===c)return;form(c);if(S.names[0].trim())$('start').click()}
function fromLink(){const q=new URLSearchParams(location.search),c=(q.get('t')||location.hash.slice(1)).toUpperCase();if(!online||!/^[A-Z0-9]{6}$/.test(c)||S.online&&c===S.code)return;
  if(q.get('go'))return goTable(c);
  if(tables.some(t=>t.code===c)&&S.names[0].trim()&&!standalone())return goTable(c); // back where you were after a reload
  if(standalone()&&tables.length)return; // the icon was made from an invite; now the front screen is more useful
  form(c)}
if(!online&&S.place==='apart')S.place='cpu';
S.open=(1<<S.n)-1;draw();checkTables();fromLink();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.phase==='home')checkTables()});addEventListener('hashchange',fromLink);
}
