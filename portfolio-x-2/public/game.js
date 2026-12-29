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
let S={phase:'home',place:'apart',len:1,round:1,played:0,level:'easy',n:12,names:['','','','',''],players:[],cur:0,first:0,open:4095,roll:null,sel:0,hint:0,step:'roll'};
try{Object.assign(S,JSON.parse(localStorage.getItem('stb-setup')||'{}'))}catch(e){}
if(S.place!=='cpu')S.place='apart';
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
function save(){try{localStorage.setItem('stb-setup',JSON.stringify({place:S.place,len:S.len,level:S.level,n:S.n,names:S.names}))}catch(e){}}
// ---------- drawing ----------
const pips=[,[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
const side=v=>[...Array(9).keys()].map(i=>`<i class="${pips[v].includes(i)?'p':''}"></i>`).join('');
const where={1:'',6:'rotateY(180deg)',3:'rotateY(90deg)',4:'rotateY(-90deg)',5:'rotateX(90deg)',2:'rotateX(-90deg)'},turnTo={1:[0,0],6:[0,180],3:[0,-90],4:[0,90],5:[-90,0],2:[90,0]};
const pose=(v,x=0,y=0)=>`rotateX(-16deg) rotateY(-14deg) rotateX(${turnTo[v][0]+x}deg) rotateY(${turnTo[v][1]+y}deg)`;
const cubes=a=>a.map(v=>`<div class="die" role="img" aria-label="${v}"><div class="cube" style="transform:${pose(v)}">${[1,2,3,4,5,6].map(f=>`<div style="transform:${where[f]} translateZ(33px)">${side(f)}</div>`).join('')}</div></div>`).join('');
const drawDice=a=>$('dice').innerHTML=cubes(a);
function opts(id,key,arr){$(id).innerHTML=arr.map(([v,t])=>`<button data-k="${key}" data-v="${v}" aria-pressed="${S[key]==v}">${t}</button>`).join('')}
function drawNames(){$('nl').textContent="What's your name?";$('names').innerHTML=`<input id="name0" autocomplete="off" aria-label="Your name" placeholder="Type your name" value="${esc(S.names[0])}">`}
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
// the front screen: the family's room for members, and a way in for everyone else
const playing=()=>S.phase==='play'||S.phase==='over';
// where this phone is playing right now, so that closing the game by accident reopens it there
const wasIn=(()=>{try{return localStorage.getItem('stb-in')||''}catch(e){return''}})();
const stay=v=>{try{v?localStorage.setItem('stb-in',v):localStorage.removeItem('stb-in')}catch(e){}};
let saved=null;try{saved=JSON.parse(localStorage.getItem('stb-game')||'null')}catch(e){}
if(!saved||!Array.isArray(saved.players)||!['play','over'].includes(saved.phase))saved=null;
function saveGame(){if(S.online)return;
  saved=playing()?JSON.parse(JSON.stringify(Object.fromEntries(['phase','place','level','n','len','round','played','players','cur','first','open','roll','sel','step','last'].map(k=>[k,S[k]])))):null;
  try{saved?localStorage.setItem('stb-game',JSON.stringify(saved)):localStorage.removeItem('stb-game')}catch(e){}}
let fam=[];
const desk=!/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)&&!(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const member=()=>online&&!!(hostCode||tables.length);
const names=l=>l.length<2?l[0]||'':l.slice(0,-1).join(', ')+' and '+l[l.length-1];
// a seat is mine by its number, or by my name when I'm on another device
const seatOf=g=>g.seats[myId]!=null?myId:Object.keys(g.seats).find(id=>g.seats[id].trim().toLowerCase()===clip(S.names[0].trim()).toLowerCase()&&S.names[0].trim());
function describe(g){const id=seatOf(g),other=Object.keys(g.seats).filter(k=>k!==id).map(k=>g.seats[k]),on=g.phase==='play';
  if(id)return{mine:1,hide:!other.length&&g.at>86400,empty:!other.length,turn:on&&g.cur===id,title:other.length?`You and ${names(other)}`:'Your new game',text:on?g.cur===id?"It's your turn":`Waiting for ${g.seats[g.cur]||'the next player'}`:g.phase==='over'?'Ready for the next round':other.length?'Ready when you are':'Nobody has joined yet'};
  if(on||g.phase==='over')return{hide:g.at>3600,title:`${names(other)} ${other.length>1?'are':'is'} playing`,text:'Tap to watch'};
  return{hide:g.at>86400||other.length>3,title:`${names(other)} ${other.length>1?'are':'is'} waiting to play`,text:'Tap to join'}}
function drawHome(){
  if(!$('hdice').firstChild)$('hdice').innerHTML=cubes([5,3]);
  const l=fam.map(g=>({g,...describe(g)})).filter(x=>!x.hide),btn=x=>`<button class="${x.turn?'go':''}" data-t="${x.g.code}">${esc(clip2(x.title))}<small>${esc(x.text)}</small></button>`,mineL=l.filter(x=>x.mine).sort((a,b)=>!!b.turn-!!a.turn).slice(0,6),rest=l.filter(x=>!x.mine).slice(0,6),turn=mineL.some(x=>x.turn);
  const cpuGo=saved?`<button data-h="resume">You and the computer<small>${saved.phase==='play'?'Carry on with your game':'Ready for the next round'}</small></button>`:'';
  $('cont').innerHTML=(mineL.length||cpuGo?`<p>Your games</p>${mineL.map(btn).join('')}${cpuGo}`:'')+(rest.length?`<p>In your family</p>${rest.map(btn).join('')}`:'');
  $('ways').innerHTML=(member()?`<button class="${turn?'':'go'}" data-w="new">Start a game<small>Then invite your family</small></button>`:online?'<button class="go" data-w="apart">Play with family<small>Enter your family code</small></button>':'')+'<button data-w="cpu">Play the computer<small>Just you</small></button>'+(online&&standalone()?'<button class="quiet" data-h="code">Paste an invite link</button>':'');
  const all=[...new Set(fam.flatMap(g=>Object.values(g.seats)))];$('ways').insertAdjacentHTML('beforeend',member()&&all.length>1?`<p class="who">Your family: ${esc(all.slice(0,12).join(', '))}</p>`:'')}
async function checkTables(){if(!member())return;
  try{const a=await api('/rest/v1/rpc/stb_family',{method:'POST',body:JSON.stringify({p_host:hostCode,p_id:myId})});if(!a.ok)return;const s=await a.json();
    // the code may have been changed since this device saved it
    if(hostCode&&!s.code_ok){setHost('');if(!tables.length){fam=[];if(S.phase==='home')drawHome();return}}
    fam=(Array.isArray(s.games)?s.games:[]).filter(g=>/^[A-Z0-9]{6}$/.test(g?.code)&&g.seats&&typeof g.seats==='object').map(g=>({code:g.code,at:Number(g.at)||0,phase:String(g.phase||''),cur:String(g.cur||''),seats:Object.fromEntries(Object.entries(g.seats).slice(0,4).map(([k,n])=>[k,clip(n??'Player')]))}));
    let more=false;for(const g of fam)if(g.seats[myId]!=null&&!tables.some(t=>t.code===g.code)){tables.push({code:g.code,who:Object.keys(g.seats).filter(k=>k!==myId).map(k=>g.seats[k]).join(', ')});more=true}if(more){tables=tables.slice(0,6);keepTables()}}catch(e){return}
  if(S.phase==='home')drawHome()}
// one tap to a new game: use the empty one that's already open, if there is one
function newGame(){const e=fam.find(g=>describe(g).empty&&!describe(g).hide);if(!S.names[0].trim())return form('');if(e)return goTable(e.code);Object.assign(S,{place:'apart',online:true,phase:'lobby'});deeper();connect('')}
const clip2=s=>String(s).slice(0,180);
let hostCode='';try{hostCode=localStorage.getItem('stb-host')||''}catch(e){}
const setHost=v=>{hostCode=String(v).trim().slice(0,24);try{hostCode?localStorage.setItem('stb-host',hostCode):localStorage.removeItem('stb-host')}catch(e){}};
let typing=false,needPass=false; // pasting an invite link by hand, and whether the server asked for the passcode
const mustPass=()=>needPass||!member();
function drawSetup(){const c=$('code').value.trim(),ap=S.place==='apart';
  $('sh').textContent=ap?c?"You're invited":typing?'Join a game':mustPass()?'Play with family':'Start a game':'Play the computer';
  opts('level','level',[['easy','Easy'],['tough','Tough']]);opts('size','n',[[9,'1 to 9'],[12,'1 to 12']]);
  $('lv').hidden=S.place!=='cpu';$('mlv').hidden=ap;opts('mlen','len',lens(2));
  $('hv').hidden=!ap||!!c||typing||!mustPass();$('nv').hidden=ap&&!c&&(typing||mustPass());$('sv').hidden=ap;$('cv').hidden=!ap||!typing;
  $('start').textContent=!ap?'Start game':c||typing?'Join the game':mustPass()?'Enter':'Start a game';drawNames()}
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
  $('help').hidden=$('scores').hidden=$('gear').hidden=!front;$('menu').hidden=!playing();$('back').hidden=front||playing();
  if(!playing()&&$('menubox').open)$('menubox').close();
  drawTiles();if(!set)saveGame();if(playing()||end)stay(playing()?S.online?S.code:'local':'');$('tally').innerHTML='';
  $('seats').innerHTML=set||end?'':S.players.map((p,i)=>`<div class="${S.phase==='play'&&i===S.cur?'now':''}">${esc(p.name)}<b>${S.phase==='play'&&i===S.cur?total(S.open):p.score??'–'}</b><small>${S.len>1?`${p.m} of ${need()} wins`:`${p.wins} ${p.wins===1?'win':'wins'}`}</small></div>`).join('');
  const wins=S.players.map(p=>S.len>1?p.m:p.wins),top=Math.max(0,...wins),ahead=S.players.filter((p,i)=>wins[i]===top),done=S.players.filter(p=>p.score!=null);
  $('lead').hidden=!playing();
  if(playing()){const low=done.length?Math.min(...done.map(p=>p.score)):null;
    $('lead').textContent=[top?ahead.length===1?`👑 ${ahead[0].name} leads with ${top} ${top===1?'win':'wins'}`:`👑 ${ahead.map(p=>p.name).join(' and ')} are tied for the lead`:'',S.phase==='play'&&low!=null?`Score to beat: ${low}`:''].filter(Boolean).join('. ')||'No wins yet. Lowest score takes the first one.'}
  if(!(S.phase==='over'||end))stopBoom();
  document.body.classList.toggle('playing',playing());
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
    a=[['fresh','Rematch',1],['share','Share result',0],['board','Leaderboard',0]];if(S.online)a.push(['lobby','Change game',0])}
  else if(S.phase==='over'){
    const lo=Math.min(...S.players.map(p=>p.score)),w=S.players.filter(p=>p.score===lo).map(p=>esc(p.name));
    boom(S.players.filter(p=>p.score===lo).map(p=>p.name),`${S.gid||''}${S.played}`,lo===0);
    m=(w.length>1?`${w.join(' and ')} tie`:`${w[0]} wins`)+(lo?` with ${lo}.`:' by shutting the box!');a=[['again','Play again',1]];
    if(S.len>1){const c=champ();m=c?`${esc(c.name)} wins the match${S.players.length>2?` with ${c.m} wins`:`, ${S.players.map(p=>p.m).sort((x,y)=>y-x).join(' to ')}`}! 🏆`:`Round ${S.round}: ${m} First to ${need()} takes the match.`;a=[['again',c?'New match':'Next round',1]]}
    if(inIt())a.push(['end','End series',0],['share','Share',0]);else a=[]}
  else if(busy)m=`${n} is rolling…`;
  else if(S.step==='roll'){m=cpu?`${S.last?`${n} shut ${list(S.last)}. `:''}Waiting for ${n} to roll.`:S.open===(1<<S.n)-1?`${n}, it's your turn. Tap the dice to roll.`:oneOk(S.open)?`${n}, roll again. One die or two?`:`${n}, tap the dice to roll again.`;
    if(!cpu)a=oneOk(S.open)?[['r2','Roll 2 dice',1],['r1','Roll 1 die',1]]:[['r2','Roll the dice',1]]}
  else if(S.step==='pick'){const r=S.roll.reduce((x,y)=>x+y),t=total(S.sel);
    m=cpu?`${n} rolled ${r}${S.sel?` and shuts ${list(S.sel)}`:S.online?' and is choosing tiles':''}.`:S.sel?`${t===r&&!list(S.sel).includes('+')?`${r}. Closing…`:list(S.sel)}${t===r?!list(S.sel).includes('+')?'':` = ${r}. Closing…`:t<r?` = ${t}. You need ${r-t} more.`:` = ${t}. That's ${t-r} too many.`}`:`You rolled ${r}. Pick tiles that add up to ${r}.`;
    if(!cpu)a=[['shut','Shut tiles now',1,t!==r],['hint','Hint',0]]}
  else{const s=total(S.open),r=S.roll.reduce((x,y)=>x+y),k=S.players.filter(p=>p.score==null).length;
    m=s?`${n} rolled ${r}. Nothing adds up to ${r}, so ${n} scores ${s}.`:`${n} shut the box! Score: 0.`;
    if(mine()||!S.online)a=[['next',k>1?`Next: ${esc(S.players[(S.cur+1)%S.players.length].name)}`:'See who won',1]]}
  if(S.online&&S.phase==='play'&&!mine())a=[['nudge',nudged>Date.now()?`Nudged ${n}`:`Nudge ${n}`,1,nudged>Date.now()]];if(!desk)a.push(['text',`Text ${n}`,0]);
  const had=$('acts').contains(document.activeElement);
  $('msg').innerHTML=m;$('acts').innerHTML=a.map(([id,t,main,off])=>`<button data-a="${id}" class="${main?'main':''}" ${off?'disabled':''}>${t}</button>`).join('');
  if(had)$('acts').querySelector('button:not(:disabled)')?.focus();
}
// ---------- settings, sound and vibration ----------
let prefs={sound:1,buzz:1,calm:0};try{Object.assign(prefs,JSON.parse(localStorage.getItem('stb-prefs')||'{}'))}catch(e){}
const calmNow=()=>!!prefs.calm||matchMedia('(prefers-reduced-motion:reduce)').matches;
const buzz=p=>{if(prefs.buzz&&navigator.userActivation?.hasBeenActive)navigator.vibrate?.(p)};
function drawPrefs(){$('outask').hidden=true;$('logout').hidden=false;$('outbox').hidden=!known();document.documentElement.classList.toggle('calm',!!prefs.calm);
  $('prefs').innerHTML=[['sound','Sound'],...(navigator.vibrate&&!apple?[['buzz','Vibration']]:[]),['calm','Fewer animations']].map(([k,t])=>`<button data-p="${k}" role="switch" aria-checked="${!!prefs[k]}">${t}<b>${prefs[k]?'On':'Off'}</b></button>`).join('')+(online?`<button data-p="intro">Watch the intro</button>${hostCode?`<p id="hostshow">Your family code: <b>${esc(hostCode.toUpperCase())}</b></p>`:''}`:'');drawAlerts()}
let hiss=null;
// a knock on wood: a short burst of filtered noise over a low thump
function knock(at,pitch,vol){if(!prefs.sound||ear?.state!=='running')return;try{
  if(!hiss){hiss=ear.createBuffer(1,ear.sampleRate*.12,ear.sampleRate);const d=hiss.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length)}
  const t=ear.currentTime+at,n=ear.createBufferSource(),f=ear.createBiquadFilter(),g=ear.createGain(),o=ear.createOscillator(),h=ear.createGain();
  n.buffer=hiss;f.type='bandpass';f.frequency.value=pitch;f.Q.value=2.5;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+.055);n.connect(f).connect(g).connect(ear.destination);n.start(t);n.stop(t+.1);
  o.frequency.setValueAtTime(pitch/5,t);o.frequency.exponentialRampToValueAtTime(pitch/9,t+.07);h.gain.setValueAtTime(vol*.55,t);h.gain.exponentialRampToValueAtTime(.0001,t+.09);o.connect(h).connect(ear.destination);o.start(t);o.stop(t+.1)}catch(e){}}
const diceNoise=n=>{for(const[t,v]of[[.02,.18],[.09,.14],[.17,.16],[.68,.9],[.74,.5],[.83,.3],[1.09,.5],[1.14,.3],[1.24,.2]])for(let i=0;i<n;i++)knock(t+Math.random()*.03+i*.02,1700+Math.random()*900,v*.7)};
const tileNoise=c=>{for(let i=0;i<c;i++)knock(.1+i*.09,780+Math.random()*160,1)};
const bits1=m=>{let c=0;for(;m;m&=m-1)c++;return c};
// ---------- the dice explode and spell the winner's name ----------
let boomKey='',boomRun=0;
function stopBoom(){if(!boomKey&&$('boom').hidden)return;boomKey='';cancelAnimationFrame(boomRun);$('boom').hidden=true}
function boom(names,key,box){if(key===boomKey)return;stopBoom();boomKey=key;
  const c=$('boom');c.hidden=false;const W=c.clientWidth||340,H=c.clientHeight||190,d=Math.min(2,devicePixelRatio||1),x=c.getContext('2d',{willReadFrequently:true});c.width=W*d;c.height=H*d;
  // write the name small, then turn its ink into pieces
  const lines=box?['Shut the box!',names.length>1?'Tie!':names[0]]:names.length>2?['Tie!']:names.length>1?[names[0]+' &',names[1]]:names,room=(H-26)/lines.length;let size=Math.min(124,room*.8);const font=s=>`700 ${s}px "Libre Baskerville",Georgia,serif`;
  x.setTransform(d,0,0,d,0,0);x.font=font(size);const wide=Math.max(...lines.map(l=>x.measureText(l).width));size*=Math.min(1,(W-36)/wide);
  x.font=font(size);x.textAlign='center';x.textBaseline='middle';const write=()=>{x.fillStyle='#f2c14e';lines.forEach((l,i)=>x.fillText(l,W/2,H/2+(i-(lines.length-1)/2)*Math.min(room,size*1.25)))};write();
  const px=x.getImageData(0,0,c.width,c.height).data,gap=Math.max(2.2,size/27),bits=[];
  for(let v=0;v<H;v+=gap)for(let u=0;u<W;u+=gap){const i=(Math.floor(v*d)*c.width+Math.floor(u*d))*4;if(px[i+3]>120)bits.push({u,v,col:`rgb(${px[i]},${px[i+1]},${px[i+2]})`})}
  const s=62,at=[W/2-s*.75,W/2+s*.75],calm=calmNow();
  const rain=box?Array.from({length:90},(_,i)=>({x:Math.random()*W,y:-Math.random()*H*1.6,s:4+Math.random()*6,v:70+Math.random()*90,r:Math.random()*6,c:['#f2c14e','#fffaf0','#e8574a','#6fd3a5'][i%4]})):[];
  if(box&&!calm){$('tiles').classList.add('party');setTimeout(()=>$('tiles').classList.remove('party'),4200)}
  for(const b of bits){const k=Math.random()<.5?0:1,a=Math.random()*6.283,f=(.25+Math.random()*.75)*W*.62;b.x=at[k]+(Math.random()-.5)*s;b.y=H/2+(Math.random()-.5)*s;b.ex=b.x+Math.cos(a)*f;b.ey=b.y+Math.sin(a)*f*.62;b.w=Math.random()*.22;b.r=Math.random()*6-3;b.white=Math.random()<.8}
  const die=(cx,v,rot,g)=>{x.save();x.translate(cx,H/2);x.rotate(rot);x.scale(g,g);x.fillStyle='#fffaf0';x.beginPath();x.roundRect?x.roundRect(-s/2,-s/2,s,s,12):x.rect(-s/2,-s/2,s,s);x.fill();x.fillStyle='#1d120a';for(const p of pips[v]){x.beginPath();x.arc((p%3-1)*s*.27,(Math.floor(p/3)-1)*s*.27,s*.085,0,7);x.fill()}x.restore()};
  const out=t=>1-(1-t)**3,soft=t=>t<.5?4*t**3:1-(-2*t+2)**3/2,sq=gap*.98;
  const frame=ms=>{x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,W,H);
    if(ms<650){const t=ms/650,q=Math.sin(ms/22)*.16*t;die(at[0],6,q,1+t*.22);die(at[1],6,-q,1+t*.22);return true}
    const e=Math.min(1,(ms-650)/480),g=Math.min(1.22,Math.max(0,(ms-1050)/1150));let more=false;
    for(const b of bits){const m=soft(Math.min(1,Math.max(0,g-b.w))),o=out(e),X=b.x+(b.ex-b.x)*o,Y=b.y+(b.ey-b.y)*o;if(m<1)more=true;
      const z=sq*(1+(1-m)*1.3);x.fillStyle=m<.85&&b.white?'#fffaf0':b.col;x.save();x.translate(X+(b.u-X)*m,Y+(b.v-Y)*m);x.rotate(b.r*(1-m));x.fillRect(-z/2,-z/2,z,z);x.restore()}
    if(!more){x.clearRect(0,0,W,H);write();const t=(ms-2300)/1000;if(box&&!calm&&t<4.2){for(const p of rain){const y=p.y+p.v*t*1.6;if(y>H)continue;x.save();x.translate(p.x+Math.sin(t*3+p.r)*9,y);x.rotate(p.r+t*4);x.fillStyle=p.c;x.fillRect(-p.s/2,-p.s/3,p.s,p.s*.66);x.restore()}return true}}
    return more};
  if(calm){frame(9999);return}
  try{[523,659,784,1047].forEach((f,i)=>{if(!prefs.sound||ear?.state!=='running')return;const o=ear.createOscillator(),g=ear.createGain(),t=ear.currentTime+.62+i*.11;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.2,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.5);o.connect(g).connect(ear.destination);o.start(t);o.stop(t+.55)})}catch(e){}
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
  diceNoise(vals.length);buzz([15,40,15,480,35,300,20]);const calm=calmNow(),ms=calm?450:1300,w=$('felt').clientWidth;
  [...$('dice').children].forEach((d,i)=>{const c=d.firstChild,v=vals[i],s=i?1:-1;if(!d.animate)return;
    if(calm){d.animate([{opacity:0},{opacity:1}],{duration:ms});return}
    d.animate([{transform:`translate(${-w*.75}px,${60+s*25}px)`,easing:'cubic-bezier(.2,.6,.4,1)'},{transform:`translate(${-w*.32}px,-70px)`,offset:.28,easing:'cubic-bezier(.6,0,.8,.5)'},{transform:`translate(${w*.06}px,${18+s*12}px)`,offset:.52,easing:'cubic-bezier(.2,.6,.4,1)'},{transform:`translate(${w*.09}px,-26px)`,offset:.68,easing:'cubic-bezier(.6,0,.8,.5)'},{transform:`translate(${w*.04}px,6px)`,offset:.84},{transform:'none'}],{duration:ms});
    c.animate([{transform:pose(v,-1080-i*360,-720)},{transform:pose(v)}],{duration:ms,easing:'cubic-bezier(.15,.55,.35,1)'})});
  later(()=>{busy=false;done()},ms+60)}
function roll(d){if(busy||S.step!=='roll')return;S.sel=S.hint=0;S.roll=Array.from({length:d},()=>1+Math.floor(Math.random()*6));
  S.step=moves(S.open,sum()).length?'pick':'done';push();throwDice(S.roll,go)}
function shut(){clearTimeout(auto);if(!S.roll||S.step!=='pick'||total(S.sel)!==sum())return;tileNoise(bits1(S.sel));buzz(35);S.open^=S.sel;S.last=S.sel;S.sel=S.hint=0;S.step=S.open?'roll':'done';push();go()}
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
    b[k]={...e,name:p.name,games:e.games+1,wins:e.wins+(p.score===lo),shut:e.shut+(p.score===0),best:Math.min(e.best,p.score),total:(e.total||0)+p.score,counted:(e.counted||0)+1,streak:p.score===lo?(e.streak||0)+1:0,run:Math.max(e.run||0,p.score===lo?(e.streak||0)+1:0)}}
  try{localStorage.setItem('stb-board',JSON.stringify(b))}catch(e){}
  past=[{at:new Date().toISOString(),tiles:S.n,scores:S.players.map(p=>({name:p.name,score:p.score}))},...past].slice(0,200);try{localStorage.setItem('stb-past',JSON.stringify(past))}catch(e){}}
let past=[];try{past=JSON.parse(localStorage.getItem('stb-past')||'[]')}catch(e){}if(!Array.isArray(past))past=[];
// finished games, by day or by table. What comes from a shared table is untrusted
function gamesList(all,view){const day=d=>{const n=new Date(),k=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime(),off=Math.round((k(n)-k(d))/864e5);return off===0?'Today':off===1?'Yesterday':d.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:d.getFullYear()===n.getFullYear()?undefined:'numeric'})};
  const l=all.flatMap(t=>(Array.isArray(t.games)?t.games:[]).map(g=>({t:t.title,d:new Date(g?.at),tiles:g?.tiles===9?9:12,s:(Array.isArray(g?.scores)?g.scores:[]).slice(0,4).map(p=>({name:clip(p?.name),score:Math.min(78,Math.max(0,Math.floor(Number(p?.score))||0))})).sort((a,b)=>a.score-b.score)}))).filter(g=>g.s.length&&!isNaN(g.d)).sort((a,b)=>b.d-a.d);
  if(!l.length)return'<p>No finished games to show yet. Games are listed here from December 29, 2026.</p>';
  const groups=new Map();for(const g of l){const k=view==='date'?day(g.d):g.t;groups.has(k)?groups.get(k).push(g):groups.set(k,[g])}
  return[...groups].map(([k,v])=>`<h3 class="day">${esc(k)}<small>${v.length} ${v.length===1?'game':'games'}</small></h3>${v.map(g=>`<div class="gm">${g.s.map(p=>`<div class="${p.score===g.s[0].score?'won':''}"><span>${esc(p.name)}${p.score===0?' shut the box!':p.score===g.s[0].score?' won':''}</span><span>${p.score}</span></div>`).join('')}<small>${view==='date'?esc(g.t):esc(day(g.d))}, ${g.d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}${g.tiles===9?', 9 tiles':''}</small></div>`).join('')}`).join('')}
let view='rank';
function ranks(b,empty){const int=v=>Math.max(0,Math.floor(Number(v))||0),l=Object.values(b||{}).filter(x=>x&&typeof x==='object').map(x=>({name:clip(x.name),...Object.fromEntries(['games','wins','shut','best','series','total','counted','streak','run'].map(k=>[k,int(x[k])]))})).sort((x,y)=>y.wins-x.wins||x.best-y.best||x.games-y.games).slice(0,20);
  return l.length?`<ol class="rank">${l.map((x,i)=>{const more=[x.series&&`${x.series} series won`,x.run>1&&`best streak ${x.run}`,x.shut&&`shut the box ${x.shut===1?'once':x.shut+' times'}`].filter(Boolean).join(', ');
    return`<li><strong>${i+1}</strong><div>${esc(x.name)}${x.streak>1?` 🔥 ${x.streak} in a row`:''}<span>Won ${Math.round(100*x.wins/Math.max(1,x.games))}% of ${x.games} ${x.games===1?'game':'games'}. Best ${x.best}${x.counted?`, average ${Math.round(x.total/x.counted)}`:''}.</span>${more?`<span>${more[0].toUpperCase()+more.slice(1)}.</span>`:''}</div><strong>${x.wins}<span>${x.wins===1?'win':'wins'}</span></strong></li>`}).join('')}</ol>`:`<p>${empty}</p>`}
// one rivalry for each table, the one being played first
async function showBoard(){const all=online?[...tables].sort((x,y)=>(y.code===S.code&&S.online)-(x.code===S.code&&S.online)):[],got={};
  const title=t=>t.who?`You and ${clip2(t.who)}`:'Your game';
  $('views').innerHTML=[['rank','Standings'],['date','By date'],['table','By group']].map(([v,t])=>`<button data-view="${v}" aria-pressed="${view===v}">${t}</button>`).join('');
  if(view!=='rank'){const v=view,list=all.map(t=>({title:title(t),games:null}));if(!$('scorebox').open)$('scorebox').showModal();
    const show=()=>{if(view===v)$('ranks').innerHTML=(bad?"<p>Some games couldn't be loaded. Check your connection.</p>":'')+(list.some(t=>!t.games)?'<p>Loading…</p>':gamesList([...list,{title:'Against the computer',games:past}],v))};let bad=false;show();
    await Promise.all(all.map(async(t,i)=>{const o=openTable(t.code);try{list[i].games=await o.games()||[]}catch(e){list[i].games=[];bad=true}o.close()}));return show()}
  const show=()=>{if(view==='rank')$('ranks').innerHTML=all.map(t=>{const g=got[t.code],inside=S.online&&t.code===S.code&&playing();
    return`<h3>${t.who?`You and ${esc(clip2(t.who))}`:'Your game'}</h3>${g?g.gone?"<p>This game isn't there any more.</p>":g.fail?"<p>Couldn't load these scores. Check your connection.</p>":ranks(g.board,'No finished games yet.'):'<p>Loading…</p>'}${g?.board&&!inside?`<div class="riv"><button data-c="${t.code}">Challenge again</button>${desk?'':`<a href="${esc(text(`Rematch? Come play Shut the box! ${location.origin}/?t=${t.code}`))}">Text them</a>`}</div>`:''}`}).join('')
    +`<h3>Against the computer</h3>${ranks(local(),'No finished games yet.')}`};
  show();if(!$('scorebox').open)$('scorebox').showModal();
  await Promise.all(all.map(async({code})=>{if(S.online&&live&&code===S.code){got[code]={board};return show()}
    const t=openTable(code);let s=null;t.sub(x=>s=x);try{got[code]=await t.find()?{board:s.board||{}}:{gone:1}}catch(e){got[code]={fail:1}}t.close();show()}))}
let calling=false;
function challenge(c){$('scorebox').close();if(S.online&&S.code===c){toLobby();calling=true;callAll()}else{goTable(c);calling=true}}
function callAll(){if(calling&&seated()){calling=false;db.nudge().then(()=>tell('Challenge sent'),()=>{})}}
$('views').onclick=e=>{const v=e.target.closest('[data-view]')?.dataset.view;if(v){view=v;showBoard();$('views').querySelector('[aria-pressed=true]')?.focus()}};
$('ranks').onclick=e=>{const c=e.target.closest('[data-c]')?.dataset.c;if(c)challenge(c)};
// a picture of the result to send to people
async function shareResult(){const W=1080,H=790+S.players.length*140,c=document.createElement('canvas'),x=c.getContext('2d');c.width=W;c.height=H;const end=S.phase==='ended',F='"Libre Baskerville",Georgia,serif';
  const l=[...S.players].sort((a,b)=>end?b.wins-a.wins:a.score-b.score),top=l.filter(p=>end?p.wins===l[0].wins:p.score===l[0].score).map(p=>p.name),box=!end&&l[0].score===0;
  const fit=(t,s,w,f=F)=>{do x.font=`700 ${s}px ${f}`;while(x.measureText(t).width>w&&(s-=2)>20)},rr=(a,b,w,h,r)=>{x.beginPath();x.roundRect?x.roundRect(a,b,w,h,r):x.rect(a,b,w,h);x.fill()};
  x.fillStyle='#6b4120';x.fillRect(0,0,W,H);x.fillStyle='#d9ac45';rr(36,36,W-72,H-72,44);x.fillStyle='#176044';rr(44,44,W-88,H-88,38);x.fillStyle='#2f1a09';rr(44,44,W-88,250,38);x.fillRect(44,200,W-88,94);
  x.textAlign='center';x.textBaseline='middle';const w=(W-140)/12;for(let i=0;i<12;i++){x.fillStyle='#eec585';rr(70+i*w+5,74,w-10,196,12);x.fillStyle='#1d120a';x.font=`700 38px ${F}`;x.fillText(i+1,70+i*w+w/2,172)}
  x.fillStyle='#f2c14e';fit('Shut the box',92,W-200);x.fillText('Shut the box',W/2,400);
  x.fillStyle='#fbf3dc';const head=top.length>1?`${top.join(' and ')} tie!`:`${top[0]} ${box?'shut the box!':end?'wins the series!':'wins!'}`;fit(head,64,W-180);x.fillText(head,W/2,520);
  l.forEach((p,i)=>{const y=620+i*140;x.fillStyle=i?'#0c3d2c':'#fbf3dc';rr(100,y,W-200,116,22);x.fillStyle=i?'#fbf3dc':'#1d120a';x.textAlign='left';fit(p.name,50,W-560,'Nunito,sans-serif');x.fillText(p.name,144,y+60);x.textAlign='right';const v=end?`${p.wins} ${p.wins===1?'win':'wins'}`:`${p.score}`;fit(v,52,260,'Nunito,sans-serif');x.fillText(v,W-144,y+60)});
  x.textAlign='center';x.fillStyle='#f2c14e';fit(`Play at ${location.host}`,38,W-200,'Nunito,sans-serif');x.fillText(`Play at ${location.host}`,W/2,H-110);
  const blob=await new Promise(r=>c.toBlob(r,'image/png')),file=new File([blob],'shut-the-box-result.png',{type:'image/png'}),say=`${head} Play Shut the box: ${location.origin}`;
  if(navigator.canShare?.({files:[file]}))try{return await navigator.share({files:[file],text:say})}catch(e){if(e.name==='AbortError')return}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000);tell('Scorecard saved')}
const showName=()=>{$('myname').value=S.names[0];$('savename').disabled=true;$('namenote').hidden=true};
$('myname').oninput=e=>{if(!e.isComposing){const v=clip(e.target.value);if(v!==e.target.value)e.target.value=v}const v=e.target.value.trim();$('savename').disabled=!v||v===S.names[0].trim();$('namenote').hidden=true};
// a new name goes everywhere: this device, every family game and leaderboard, and games against the computer
$('nameform').onsubmit=async e=>{e.preventDefault();const was=S.names[0].trim(),v=clip($('myname').value.trim()),say=t=>{$('namenote').textContent=t;$('namenote').hidden=false};if(!v||v===was)return;
  $('savename').disabled=true;if(online&&tables.length){say('Saving…');try{const a=await api('/rest/v1/rpc/stb_rename',{method:'POST',body:JSON.stringify({p_id:myId,p_name:v})});if(!a.ok)throw Error(a.status)}catch(x){$('savename').disabled=false;return say("That didn't save. Check your connection and try again.")}}
  S.names[0]=v;save();for(const g of[S.online?null:S,saved])for(const p of g?.players||[])if(!p.cpu)p.name=v;
  const b=local(),o='n:'+was.toLowerCase(),n='n:'+v.toLowerCase();if(was&&b[o]&&(o===n||!b[n])){const x=b[o];delete b[o];b[n]={...x,name:v};try{localStorage.setItem('stb-board',JSON.stringify(b))}catch(x){}}
  if(saved)try{localStorage.setItem('stb-game',JSON.stringify(saved))}catch(x){}
  say(`Saved. You're ${v} now.`);if(!S.online&&!busy)draw();if(S.phase==='home')checkTables()};
// forget this person on this device. Family games stay online, and come back with the family code or an invite
$('logout').onclick=()=>{const cpu=Object.keys(local()).length?' Your scores against the computer are only on this device, so they\'ll be deleted.':'';
  $('outtext').textContent=(hostCode?`To come back, enter your family code (${hostCode.toUpperCase()}) and the same name, ${S.names[0].trim()||'which you haven\'t chosen yet'}.`:tables.length?"This device doesn't have your family code. To get back in, you'll need the code or an invite link.":'This device will forget your name and settings.')+cpu;
  $('outask').hidden=false;$('logout').hidden=true;$('outask').scrollIntoView({block:'nearest'})};
$('outno').onclick=()=>{$('outask').hidden=true;$('logout').hidden=false};
$('outyes').onclick=async()=>{$('outyes').disabled=true;if(pushy&&subbed)await Promise.race([dropAlerts(),new Promise(r=>setTimeout(r,3000))]);
  try{Object.keys(localStorage).filter(k=>k.startsWith('stb-')).forEach(k=>localStorage.removeItem(k))}catch(e){}location.replace('/')};
$('gear').onclick=()=>{showName();drawPrefs();$('setbox').showModal()};
$('prefs').onclick=e=>{const k=e.target.closest('button')?.dataset.p;if(!k)return;if(k==='intro'){document.querySelectorAll('dialog[open]').forEach(d=>d.close());return intro(true)}prefs[k]=prefs[k]?0:1;try{localStorage.setItem('stb-prefs',JSON.stringify(prefs))}catch(e){}drawPrefs();if(k==='sound')tileNoise(2);if(k==='buzz')buzz(60)};
$('setbox').addEventListener('click',e=>{const l=e.target.closest('button')?.dataset.l;if(l==='alert')askAlerts();if(l==='alertoff')dropAlerts()});
$('help').onclick=()=>$('helpbox').showModal();$('scores').onclick=showBoard;
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target.closest('[data-close]'))d.close()}));
// ---------- different houses: one shared table ----------
// the server's copy of the table, read about once a second while the page is showing
function openTable(code){
  const call=async(fn,body)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),8000);
    try{const r=await fetch(`${T.url}/rest/v1/rpc/${fn}`,{method:'POST',signal:c.signal,headers:{apikey:T.key,'Content-Type':'application/json'},body:JSON.stringify({p_code:code,...body})});
      if(!r.ok)throw Error(r.status);const s=await r.json();if(s?.refused)throw Error(s.refused);return s}finally{clearTimeout(t)}};
  let v=0,now=null,stop=false,miss=0,tick=0;const subs=[];
  const got=s=>{if(stop||!s||s.v<=v)return;v=s.v;now=s;subs.forEach(f=>f(s))};
  const poll=async()=>{clearTimeout(tick);if(stop)return;
    if(!document.hidden)try{const s=await call('stb_get');if(stop)return;got(s);if(miss>2)note('');miss=0}catch(e){if(++miss===3&&!stop)note('Connection lost. Still trying to reconnect.')}
    clearTimeout(tick);if(!stop)tick=setTimeout(poll,1000)};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!stop)poll()});
  const write=async(fn,body)=>{const s=await call(fn,body);if(!s)throw Error('gone');got(s);if(fn!=='stb_open')ping(code)};
  const sub=f=>{subs.push(f);if(now)f(now)};
  return{code,find:async()=>{const s=await call('stb_get');got(s);return!!s},make:()=>write('stb_open',{p_host:hostCode,p_id:myId}),games:()=>call('stb_games'),start:poll,close(){stop=true;clearTimeout(tick)},
    play:d=>write('stb_play',{p_game:d}),seat:(id,name)=>write('stb_seat',{p_id:id,p_name:name}),nudge:()=>write('stb_nudge',{p_from:myId}),sub}}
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
function enter(g){const dropped=S.phase==='play'&&S.gid===g.gid&&S.cur===g.cur?S.open&~g.open:0;if(dropped>0)tileNoise(bits1(dropped));const fresh=g.roll&&g.step!=='roll'&&!(S.phase==='play'&&S.gid===g.gid&&String(S.roll)===String(g.roll)&&S.open===g.open);
  clearTimeout(timer);busy=false;const was=S.phase==='play'&&mine();Object.assign(S,g,{sel:0,hint:0});if(S.phase==='play'&&!was&&mine())tell("It's your turn!");fresh?throwDice(g.roll,draw):draw()}
function drawLobby(){const g=clean(raw),on=g&&g.phase!=='ended';$('lsum').textContent=`Game options: ${lens(seats.length).find(x=>x[0]===S.len)[1].toLowerCase()}, ${S.n} tiles`;opts('llen','len',lens(seats.length));opts('lsize','n',[[9,'1 to 9'],[12,'1 to 12']]);
  $('inv').hidden=!live;$('sms').href=text(`Come play Shut the box with me! ${link()}`);
  $('ltext').textContent=!live?'Connecting…':seats.length<2?'Now invite someone. They just open the link and add a name.':on?'A game is already going.':'Everyone here? Start when you\'re ready.';
  $('who').innerHTML=seats.map(s=>`<div><span>${esc(s.name)}${s.id===myId?' (you)':''}</span><button data-out="${esc(s.id)}">${s.id===myId?'Leave':'Remove'}</button></div>`).join('');
  if(dup&&!seats.some(s=>s.id===dup.id))dup=null;
  drawAlerts();
  if(dup&&!seated()){$('ltext').textContent=`${dup.name} is already in this game. Is that you?`;$('lacts').innerHTML='<button class="main" data-l="me">Yes, that\'s me</button><button data-l="notme">No, I\'ll change my name</button>';return}
  $('lacts').innerHTML=(on?`<button class="main" data-l="watch">${g.players.some(p=>p.id===myId)?'Back to the game':'Watch the game'}</button>`:'')
    +(live&&!seated()?`<button class="${on?'':'main'}" data-l="sit" ${seats.length>3?'disabled':''}>${seats.length>3?'Game is full':'Join in'}</button>`:'')
    +`<button class="${on?'':'main'}" data-l="deal" ${live&&seated()&&seats.length>1?'':'disabled'}>${on?'Start a new game instead':'Start game'}</button>`
    +(live&&seated()&&seats.length>1&&!on?`<button data-l="poke" ${nudged>Date.now()?'disabled':''}>${nudged>Date.now()?'Nudge sent':'Nudge everyone to come play'}</button>`:'')}
let nudged=0;
function poked(who,turn){tell(turn?`${who} is waiting. It's your turn!`:`${who} wants to play!`);buzz([80,60,80,60,160]);knock(.0,900,.8);knock(.16,900,.8);const t=$('tiles');t.classList.remove('lit');void t.offsetWidth;t.classList.add('lit');setTimeout(()=>t.classList.remove('lit'),2600)}
function nudge(){nudged=Date.now()+8000;draw();setTimeout(()=>{if(S.online)draw()},8100);return db.nudge().catch(()=>{nudged=0;note("That nudge didn't get through. Try again.");draw()})}
let dup=null;
function setId(id){myId=id;try{localStorage.setItem('stb-id',id)}catch(e){}saveSub()}
function sit(){if(!live||seated())return;const nm=clip(S.names[0].trim()).toLowerCase();dup=seats.find(s=>s.name.trim().toLowerCase()===nm)||null;if(dup)return draw();if(seats.length>3)return;seat(myId).set({name:clip(S.names[0].trim())||'Player',at:Date.now()}).then(()=>note(''),e=>failed(e,sit))}
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',newCode=()=>[...crypto.getRandomValues(new Uint8Array(6))].map(x=>ABC[x%32]).join('');
const text=t=>'sms:?&body='+encodeURIComponent(t);
const link=()=>location.origin+'/?t='+S.code;
async function connect(code){
  db?.close();const t=db=openTable(code||newCode());live=false;raw=null;seats=[];S.code=t.code;draw();
  try{if(!code)await t.make();else if(!await t.find()){if(db!==t)return;forget(code);form('');note("That game isn't there any more. Ask for a new invite, or start your own game.");return}}
  catch(e){if(db===t){form(code||'');if(e.message==='host'){const tried=hostCode;setHost('');needPass=true;draw();$('host').value=tried;note(tried?"That code isn't right any more. Ask Billy for the new one.":'Enter your family code first. You only do this once.');return}note("Couldn't connect. Check your connection and try again.")}return}
  if(db!==t)return;
  live=true;history.replaceState({in:1},'','/?t='+t.code);lastCode=t.code;try{localStorage.setItem('stb-table',t.code)}catch(e){}
  let first=true,heard=0;t.sub(s=>{const nd=s.nudge,at=Number(nd?.at)||0;if(at>heard){if(!first&&Array.isArray(nd.to)&&nd.to.includes(myId))poked(clip(nd.from),!!nd.turn);heard=at}
    const had=seats.map(x=>x.id);raw=s.game;board=s.board||{};seats=Object.entries(s.seats||{}).map(([id,x])=>({id,name:clip(x?.name??'Player'),at:Number(x?.at)||0})).sort((x,y)=>x.at-y.at);
    if(seated())remember();if(!first)for(const x of seats)if(x.id!==myId&&!had.includes(x.id))tell(`${x.name} joined the game`);first=false;take();callAll()});
  sit();draw();t.start()}
const pushy='serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window,apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
let subbed=false,asking=false;
const api=(p,o={})=>fetch(T.url+p,{...o,headers:{apikey:T.key,'Content-Type':'application/json'}});
const ping=code=>api('/functions/v1/stb-notify',{method:'POST',body:JSON.stringify({code}),keepalive:true}).catch(()=>{});
const here=on=>{if(online&&subbed)api('/rest/v1/rpc/stb_here',{method:'POST',body:JSON.stringify({p_id:myId,p_on:on,p_code:S.online?S.code:null}),keepalive:true}).catch(()=>{})};
setInterval(()=>{if(S.online&&!document.hidden)here(true)},6000);
document.addEventListener('visibilitychange',()=>here(!document.hidden&&!!S.online));addEventListener('pagehide',()=>here(false));
async function saveSub(ask){if(!online||!pushy||Notification.permission!=='granted')return false;
  try{const reg=await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;let s=await reg.pushManager.getSubscription();
    if(!s){if(!ask)return false;const{key}=await(await api('/functions/v1/stb-notify')).json();
      const raw=atob(key.replace(/-/g,'+').replace(/_/g,'/'));s=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))})}
    const k=s.toJSON().keys,r=await api('/rest/v1/rpc/stb_sub',{method:'POST',body:JSON.stringify({p_id:myId,p_endpoint:s.endpoint,p_p256dh:k.p256dh,p_auth:k.auth})});
    if(!r.ok)throw Error(r.status);subbed=true;if(S.online)here(true);return true}catch(e){return false}}
async function askAlerts(){asking=true;drawAlerts();try{if(await Notification.requestPermission()==='granted'&&!await saveSub(true))note("Alerts couldn't be turned on. Check your connection and try again.")}catch(e){}asking=false;drawAlerts()}
async function dropAlerts(){try{const s=await(await navigator.serviceWorker.ready).pushManager.getSubscription();if(s){await api('/rest/v1/rpc/stb_unsub',{method:'POST',body:JSON.stringify({p_endpoint:s.endpoint})});await s.unsubscribe()}subbed=false}catch(e){note("Alerts couldn't be turned off. Try again.")}drawAlerts()}
function drawAlerts(){for(const b of document.querySelectorAll('.al')){b.hidden=b.id==='salerts'?!online||!tables.length:!live;
  b.innerHTML=!pushy?apple&&!standalone()?`<span>Want an alert when it's your turn? Tap Share, then <b>Add to Home Screen</b>. Then open the game from there.</span>`:'<span>This browser can\'t send alerts.</span>'
    :subbed?'<span>Alerts are on for your turn.</span>'+(b.id==='salerts'?'<button data-l="alertoff">Turn off</button>':'')
    :Notification.permission==='denied'?'<span>Alerts are blocked. Allow notifications for this game in your phone\'s settings.</span>'
    :`<span>Get an alert when it's your turn</span><button data-l="alert" ${asking?'disabled':''}>${asking?'Turning on…':'Turn on'}</button>`}}
if(pushy){navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.go)goTable(String(e.data.go))});saveSub()}
let ear=null,bye=0;
addEventListener('pointerdown',()=>{try{ear??=new (window.AudioContext||window.webkitAudioContext)();if(ear.state==='suspended')ear.resume()}catch(e){}});
function chime(){if(prefs.sound)try{[659,880].forEach((f,i)=>{const o=ear.createOscillator(),g=ear.createGain(),t=ear.currentTime+i*.16;o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.22,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.45);o.connect(g).connect(ear.destination);o.start(t);o.stop(t+.5)})}catch(e){}buzz(120)}
function tell(t){try{$('toast').hidePopover?.();$('toast').showPopover?.()}catch(e){}$('toast').textContent=t;$('toast').classList.add('on');chime();clearTimeout(bye);bye=setTimeout(()=>$('toast').classList.remove('on'),4000)}
function home(){dup=null;db?.close();clearTimeout(timer);clearTimeout(auto);busy=false;try{history.replaceState(history.state,'','/')}catch(e){}
  stay('');db=null;live=false;typing=false;calling=false;$('code').value='';Object.assign(S,{online:false,phase:'home',open:(1<<S.n)-1,sel:0,hint:0,roll:null});draw();checkTables();scrollTo(0,0)}
// the phone's own Back button steps back inside the game
function deeper(){try{if(!history.state?.in)history.pushState({in:1},'')}catch(e){}}
addEventListener('popstate',()=>{const d=document.querySelector('dialog[open]');if(d){d.close();deeper();return}if(S.phase!=='home')home()});
function form(c){home();S.place='apart';S.phase='setup';$('code').value=c;deeper();draw()}
function deal(){S.players=seats.slice(0,4).map(s=>({id:s.id,name:s.name,score:null,wins:0,m:0}));Object.assign(S,{gid:rid(),first:0,round:1,played:0});newRound()}
function toLobby(){clearTimeout(timer);busy=false;Object.assign(S,{phase:'lobby',open:(1<<S.n)-1,sel:0,hint:0,roll:null,stamp:''});take()}
$('sms').hidden=$('msms').hidden=desk;$('mcopy').hidden=!desk;if(desk){$('invite').textContent='Copy invite';$('invite').className='main'}
const copyInvite=async e=>{const b=e.currentTarget,was=b.textContent,say=t=>{b.textContent=t;setTimeout(()=>b.textContent=was,2500)};
  if(navigator.share&&!desk)try{return await navigator.share({title:'Shut the box',text:'Come play Shut the box with me',url:link()})}catch(e){if(e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(link());say('Link copied')}catch(e){note('Send this link: '+link())}};
$('invite').onclick=$('mcopy').onclick=copyInvite;
$('lobby').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled||b.id==='invite')return;const l=b.dataset.l;
  if(b.dataset.out===myId)seat(myId).delete().catch(()=>{}).then(home);else if(b.dataset.out)seat(b.dataset.out).delete().catch(x=>failed(x));
  else if(b.dataset.k){S[b.dataset.k]=+b.dataset.v;S.open=(1<<S.n)-1;save();draw()}
  else if(l==='me'){setId(dup.id);dup=null;remember();take();draw()}else if(l==='notme'){form(S.code);$('name0').focus()}else if(l==='sit')sit();else if(l==='poke')nudge();else if(l==='alert')askAlerts();else if(l==='deal')deal();else if(l==='watch'){const g=clean(raw);if(g)enter(g)}});
const act={end(){endSeries()},board(){showBoard()},fresh(){if(S.online)return seats.length>1&&seated()?deal():toLobby();S.players.forEach(p=>{p.wins=0;p.m=0});Object.assign(S,{first:0,round:1,played:0});newRound()},share(){shareResult().catch(()=>note("The scorecard couldn't be made. Try again."))},lobby(){toLobby()},nudge(){nudge()},text(){location.href=text(`${me().name}, it's your turn in Shut the box! ${link()}`)},r1:()=>roll(1),r2:()=>roll(2),shut,next,hint(){S.sel=0;S.hint=bestMove(S.open,S.roll.reduce((x,y)=>x+y));draw()},
  again(){if(S.len>1&&!champ())S.round++;else{S.round=1;S.players.forEach(p=>p.m=0)}S.first=(S.first+1)%S.players.length;newRound()}};
let auto=0;
$('dice').onclick=()=>{if(S.phase==='play'&&S.step==='roll'&&mine()&&!busy)roll(2)};
$('acts').onclick=e=>{const b=e.target.closest('button');if(b)act[b.dataset.a]()};
$('tiles').onclick=e=>{const b=e.target.closest('button');if(b&&!b.disabled){S.sel^=1<<b.dataset.i;knock(0,1250,.35);buzz(12);S.hint=0;draw();clearTimeout(auto);
  if(total(S.sel)===sum())auto=setTimeout(()=>{if(S.phase==='play'&&S.step==='pick'&&mine())shut()},900)}};
$('setup').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;const k=b.dataset.k,v=b.dataset.v;
  S[k]=k==='level'||k==='place'?v:+v;S.open=(1<<S.n)-1;save();draw();document.querySelector(`[data-k="${k}"][data-v="${v}"]`).focus()});
$('home').onclick=e=>{const b=e.target.closest('button');if(!b)return;note('');
  if(b.dataset.h==='code'){S.place='apart';S.phase='setup';typing=true;$('code').value='';deeper();draw();$('paste').focus()}
  else if(b.dataset.h){Object.assign(S,saved,{online:false});busy=false;deeper();go()}
  else if(b.dataset.t){if(S.names[0].trim())goTable(b.dataset.t);else form(b.dataset.t)}
  else if(b.dataset.w==='new')newGame();
  else{S.place=b.dataset.w;S.phase='setup';typing=false;$('code').value='';save();deeper();draw();scrollTo(0,0)}};
$('back').onclick=()=>{note('');home()};
const fromPaste=t=>(/[?&]t=([A-Z0-9]{6})\b/i.exec(t)||/#([A-Z0-9]{6})$/i.exec(t)||/^([A-Z0-9]{6})$/i.exec(t)||[])[1]?.toUpperCase()||'';
$('paste').oninput=e=>{const c=fromPaste(e.target.value.trim());if(c){typing=false;e.target.value='';form(c)}};
$('addemoji').onclick=()=>{const o=$('emoji').hidden;$('emoji').hidden=!o;$('addemoji').setAttribute('aria-expanded',o)};
$('menu').onclick=()=>{$('ask').hidden=true;$('mend').hidden=!inIt();$('minv').hidden=!S.online;$('minvite').hidden=S.online||!online;if(S.online){$('msms').href=$('sms').href=text(`Come play Shut the box with me! ${link()}`);drawAlerts()}$('menubox').showModal();$('menubox').scrollTop=0};
$('menubox').addEventListener('click',e=>{const b=e.target.closest('button'),m=b?.dataset.m;if(b?.id==='mcopy')return;if(b?.dataset.l)return askAlerts();if(!m)return;
  if(m==='invite'){$('menubox').close();home();if(member())newGame();else form('');return}
  if(m==='help'){$('helpbox').showModal();$('helpbox').scrollTop=0}else if(m==='scores')showBoard();else if(m==='settings'){showName();drawPrefs();$('setbox').showModal()}
  else if(m==='end'){$('askt').textContent=`End the series${S.online?' for everyone':''}?${S.phase==='play'?" The game you're in the middle of won't count.":''}`;$('ask').hidden=false;b.hidden=true;$('ask').scrollIntoView({block:'nearest'})}
  else if(m==='no'){$('ask').hidden=true;$('mend').hidden=false}
  else{$('menubox').close();m==='yes'?endSeries():home()}});
$('names').oninput=e=>{if(!S.online)note('');if(!e.isComposing){const v=clip(e.target.value);if(v!==e.target.value)e.target.value=v}S.names[+e.target.id.slice(4)]=e.target.value;save()};
let field='name0';$('names').addEventListener('focusin',e=>{if(e.target.id)field=e.target.id});
$('emoji').innerHTML=[['😀','smile'],['🦊','fox'],['🐱','cat'],['🐶','dog'],['🦄','unicorn'],['👑','crown'],['🚀','rocket'],['⭐','star']].map(([x,n])=>`<button data-e="${x}" aria-label="Add ${n}">${x}</button>`).join('');
$('emoji').onclick=e=>{const x=e.target.closest('button')?.dataset.e,i=$(field)||$('name0');if(!x)return;i.value=clip(i.value+x);S.names[+i.id.slice(4)]=i.value;note('');save()};
async function tryCode(v,say){try{const a=await api('/rest/v1/rpc/stb_pass',{method:'POST',body:JSON.stringify({p_host:v})});if(!a.ok)throw Error(a.status);
    if(!await a.json()){say("That code isn't right. Check it, or ask Billy for a code.");return false}}catch(x){say("Couldn't check the code. Try again in a moment.");return false}
  setHost(v);needPass=false;return true}
$('start').onclick=async()=>{note('');const c=$('code').value,ap=S.place==='apart';
  if(ap&&typing&&!c)return note('Paste the invite link you were sent.');
  if(ap&&!c&&mustPass()){const v=$('host').value.trim();if(!v){note('Enter your family code, or ask Billy for one.');$('host').focus();return}if(await tryCode(v,note)){$('host').value='';home()}return}
  const blank=$('name0');if(!blank.value.trim()){note('Add your name first.');blank.focus();return}
  if(ap){Object.assign(S,{online:true,phase:'lobby'});connect(c);return}
  S.online=false;
  S.players=[{name:clip(S.names[0].trim()),cpu:false,score:null,wins:0,m:0},{name:'Computer',cpu:true,score:null,wins:0,m:0}];S.first=0;S.round=1;S.played=0;newRound()};
const standalone=()=>navigator.standalone===true||matchMedia('(display-mode:standalone)').matches;
function goTable(c){if(!online||!/^[A-Z0-9]{6}$/.test(c)||S.online&&S.code===c)return;form(c);if(S.names[0].trim())$('start').click()}
function fromLink(first){const q=new URLSearchParams(location.search),t=(q.get('t')||location.hash.slice(1)).toUpperCase(),c=online&&/^[A-Z0-9]{6}$/.test(t)?t:'';if(S.online&&c===S.code)return;
  if(c&&q.get('go'))return goTable(c);
  if(c&&!(standalone()&&tables.length)){if(tables.some(t=>t.code===c)&&S.names[0].trim())return goTable(c);if(first===true)return intro(true,c);return form(c)}
  // the icon may carry an old invite, so what matters is where this phone was playing
  if(first!==true||!wasIn)return;if(wasIn==='local'){if(saved){Object.assign(S,saved,{online:false});deeper();go()}}else goTable(wasIn)}
// on a computer: Space rolls, and the number keys pick tiles
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]')||!$('intro').hidden||S.phase!=='play'||!mine()||busy||/INPUT|TEXTAREA/.test(document.activeElement?.tagName))return;
  if(e.key===' '&&S.step==='roll'){e.preventDefault();return roll(2)}
  const i='1234567890-='.indexOf(e.key);if(i>=0&&S.step==='pick'){const b=$('tiles').children[i];if(b&&!b.disabled)b.click()}});
// ---------- the landing screen: a sped-up game that multiplies ----------
// To use a real clip, add clip.mp4 to this folder and set CLIP to '/clip.mp4'. It then plays in every frame
const CLIP='';
let wallRun=0;
function wall(){const c=$('wall'),x=c.getContext('2d'),calm=calmNow(),d=Math.min(2,devicePixelRatio||1),CW=300,CH=240;let W,H;
  const size=()=>{W=innerWidth;H=innerHeight;c.width=W*d;c.height=H*d};size();
  const film=CLIP?Object.assign(document.createElement('video'),{src:CLIP,muted:true,loop:true,playsInline:true}):null;film?.play().catch(()=>{});
  // several small games, each playing itself quickly
  const sims=Array.from({length:film?0:6},(_,i)=>{const cv=document.createElement('canvas');cv.width=CW*1.5;cv.height=CH*1.5;return{cv,x:cv.getContext('2d'),open:4095,fold:Array(12).fill(0),dice:[1+i%6,1+(i*2+3)%6],t:-i*330,step:0,shut:0}});
  const rnd=()=>1+Math.floor(Math.random()*6);
  function tick(s,dt){s.t+=dt;if(s.t<0)return;
    if(s.step===0){s.dice=[rnd(),rnd()];s.step=1;s.t=0}
    else if(s.step===1&&s.t>430){const n=s.dice[0]+s.dice[1];s.step=2;s.t=0;s.shut=moves(s.open,n).length?bestMove(s.open,n):0}
    else if(s.step===2&&s.t>200){if(s.shut){s.open&=~s.shut;s.step=s.open?0:3}else s.step=3;s.t=0}
    else if(s.step===3&&s.t>900){s.open=4095;s.step=0;s.t=-250}
    s.fold.forEach((f,i)=>{const to=s.open>>i&1?0:1;s.fold[i]+=(to-f)*Math.min(1,dt/75)})}
  function paint(s){const g=s.x;g.setTransform(1.5,0,0,1.5,0,0);g.fillStyle='#d9ac45';g.fillRect(0,0,CW,CH);g.fillStyle='#6b4120';g.fillRect(3,3,CW-6,CH-6);g.fillStyle='#2f1a09';g.fillRect(12,12,CW-24,82);g.fillStyle='#1a6a4b';g.fillRect(12,94,CW-24,CH-106);
    const w=(CW-32)/12;g.textAlign='center';g.textBaseline='middle';g.font='700 15px "Libre Baskerville",Georgia,serif';
    for(let i=0;i<12;i++){const f=s.fold[i],hh=70-50*f,y=90-hh,lift=s.step===2&&s.shut>>i&1;g.fillStyle=f>.5?'#5a3517':lift?'#f2c14e':'#eec585';g.fillRect(16+i*w+1.5,y-(lift?5:0),w-3,hh);g.fillStyle=f>.5?'#b98a52':'#1d120a';g.save();g.translate(16+i*w+w/2,y+hh/2-(lift?5:0));g.scale(1,1-f*.55);g.fillText(i+1,0,0);g.restore()}
    const p=s.step===1&&s.t>=0?Math.min(1,s.t/360):1,e=1-(1-p)**3;for(let k=0;k<2;k++){const v=p<1?1+(Math.floor(s.t/55)+k*3)%6:s.dice[k];g.save();g.translate(-40+(k?218:150)*e,158-Math.abs(Math.sin(p*Math.PI*2))*34*(1-p));g.rotate((1-e)*9+(k?.14:-.1));g.fillStyle='#fffaf0';g.beginPath();g.roundRect?g.roundRect(-23,-23,46,46,9):g.rect(-23,-23,46,46);g.fill();g.fillStyle='#1d120a';for(const q of pips[v]){g.beginPath();g.arc((q%3-1)*12.5,(Math.floor(q/3)-1)*12.5,4,0,7);g.fill()}g.restore()}}
  const ease=t=>t<.5?4*t**3:1-(-2*t+2)**3/2;let last=0,clock=0;
  function frame(now){const dt=Math.min(60,now-last||16);last=now;if(c.width!==Math.round(innerWidth*d)||c.height!==Math.round(innerHeight*d))size();clock=(clock+dt)%15000;sims.forEach(s=>{tick(s,dt);paint(s)});
    // one board in the middle, then the camera pulls back over more and more of them, and returns
    const one=Math.min(W*.86,460),many=Math.max(W/5.2,74),k=clock<3200?0:clock<6700?ease((clock-3200)/3500):clock<11500?1:clock<14200?1-ease((clock-11500)/2700):0,cw=one*(many/one)**(calm?1:k),ch=cw*CH/CW,gap=cw*.07,cx=W/2,cy=H*(.27+.13*(calm?1:k));
    x.setTransform(d,0,0,d,0,0);x.fillStyle='#061a13';x.fillRect(0,0,W,H);const nx=Math.ceil(W/2/(cw+gap))+1,ny=Math.ceil(Math.max(cy,H-cy)/(ch+gap))+1;
    for(let r=-ny;r<=ny;r++)for(let q=-nx;q<=nx;q++){const far=Math.max(Math.abs(q),Math.abs(r)),show=far===0?1:Math.min(1,Math.max(0,(calm?1:k)*5-far*.45));if(show<=0)continue;const X=cx+q*(cw+gap)-cw/2,Y=cy+r*(ch+gap)-ch/2;if(X>W||Y>H||X+cw<0||Y+ch<0)continue;x.globalAlpha=show;
      if(film){if(film.readyState>1){const a=film.videoWidth/film.videoHeight,b=cw/ch,sw=a>b?film.videoHeight*b:film.videoWidth,sh=a>b?film.videoHeight:film.videoWidth/b;x.drawImage(film,(film.videoWidth-sw)/2,(film.videoHeight-sh)/2,sw,sh,X,Y,cw,ch)}}else x.drawImage(sims[(((q*2+r*3)%6)+6)%6].cv,X,Y,cw,ch)}
    x.globalAlpha=1;if(!calm)wallRun=requestAnimationFrame(frame)}
  wallRun=requestAnimationFrame(frame)}
// opened by strangers, from an invite (code) and from the /?welcome link, which also works for people who already play
let invited='';
const known=()=>!!(S.names[0].trim()||tables.length||saved||hostCode),trusted=()=>!!(tables.length||hostCode);
function intro(on,code=''){invited=code;$('join').hidden=!code;$('mygames').hidden=!!code||!known();$('codeform').hidden=$('asking').hidden=!!code||trusted();$('solo').hidden=!!code;$('solo').textContent=trusted()?'Play the computer':'Play the computer, no code needed';$('doornote').hidden=true;
  $('doortext').textContent=code?"You're invited to a family game of dice. Roll, shut the tiles, lowest score wins.":'The classic dice game, with your family, on your own phones.';
  $('intro').hidden=!on;document.body.style.overflow=on?'hidden':'';cancelAnimationFrame(wallRun);if(on)wall()}
const ask='mailto:info@williamacampbell.com?subject='+encodeURIComponent('Shut the box: may I have a code?');$('askcode').href=$('askhost').href=ask;
$('join').onclick=()=>{const c=invited;intro(false);form(c)};
$('mygames').onclick=()=>{intro(false);if(S.phase==='home'){try{history.replaceState(history.state,'','/')}catch(e){}fromLink(true)}};
$('solo').onclick=()=>{intro(false);S.place='cpu';S.phase='setup';deeper();draw()};
$('codeform').onsubmit=async e=>{e.preventDefault();const v=$('anycode').value.trim().toUpperCase();if(!v)return $('anycode').focus();
  const say=t=>{$('doornote').textContent=t;$('doornote').hidden=false},c=fromPaste($('anycode').value.trim());
  // people sometimes paste an invite here, so that works too
  if(c&&(v.length>6||await (async()=>{const t=openTable(c);try{return await t.find()}catch(x){return false}finally{t.close()}})())){intro(false);form(c);return}
  if(!await tryCode(v,say))return;
  intro(false);try{history.replaceState(history.state,'','/')}catch(x){}draw();checkTables()};
if(!online&&S.place==='apart')S.place='cpu';
S.open=(1<<S.n)-1;draw();drawPrefs();checkTables();if(online&&new URLSearchParams(location.search).has('welcome'))intro(true);else{fromLink(true);if(online&&S.phase==='home'&&$('intro').hidden&&!known()&&!standalone())intro(true)}setInterval(()=>{if(S.phase==='home'&&!document.hidden)checkTables()},6000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.phase==='home')checkTables()});addEventListener('hashchange',()=>fromLink());
}
