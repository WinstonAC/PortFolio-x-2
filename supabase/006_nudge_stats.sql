-- Nudges inside the game, richer statistics, alerts for other tables while you play one, and turning alerts off.
alter table public.stb_rooms add column nudge jsonb;
alter table public.stb_subs add column seen_code text;

create or replace function public.stb_get(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('v', v, 'game', game, 'seats', seats, 'board', board, 'nudge', nudge) from public.stb_rooms where code = p_code
$$;

drop function public.stb_here(text, boolean);
create function public.stb_here(p_id text, p_on boolean, p_code text default null) returns void
language sql security definer set search_path = '' as $$
  update public.stb_subs set seen = case when p_on then now() end, seen_code = left(p_code, 6) where id = p_id
$$;

create or replace function public.stb_drain(p_code text) returns jsonb
language sql security definer set search_path = '' as $$
  with gone as (delete from public.stb_outbox where code = p_code or at < now() - interval '1 hour' returning code, id, body, at)
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'body', g.body)), '[]')
  from gone g join public.stb_subs s on s.id = g.id
  where g.code = p_code and g.at > now() - interval '5 minutes'
    and not (coalesce(s.seen > now() - interval '10 seconds', false) and coalesce(s.seen_code, p_code) = p_code)
$$;

create function public.stb_unsub(p_endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from public.stb_subs where endpoint = p_endpoint $$;

-- whoever's turn it is, or everyone else when no game is going. At most one every 8 seconds at a table
create function public.stb_nudge(p_code text, p_from text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.stb_rooms; who text; ids text[]; turn boolean;
begin
  select * into r from public.stb_rooms where code = p_code for update;
  if not found then return null; end if;
  who := left(r.seats->p_from->>'name', 60);
  if who is null then raise exception 'no seat'; end if;
  if (r.nudge->>'at')::numeric > extract(epoch from now()) - 8 then return public.stb_get(p_code); end if;
  turn := coalesce(r.game->>'phase' = 'play' and r.game->>'cur' ~ '^[0-4]$', false);
  if turn then ids := array[r.game->'players'->((r.game->>'cur')::int)->>'id'];
  else select array_agg(k) into ids from jsonb_object_keys(r.seats) k; end if;
  ids := array_remove(array_remove(ids, p_from), null);
  if coalesce(cardinality(ids), 0) = 0 then return public.stb_get(p_code); end if;
  insert into public.stb_outbox (code, id, body) select p_code, i, who || case when turn then ' is waiting. It''s your turn!' else ' wants to play. Come join!' end
    from unnest(ids) i where i ~ '^[a-z0-9]{6,20}$';
  update public.stb_rooms set nudge = jsonb_build_object('at', extract(epoch from now()), 'from', who, 'to', to_jsonb(ids), 'turn', turn), v = v + 1, updated_at = now() where code = p_code;
  return public.stb_get(p_code);
end $$;

create or replace function public.stb_play(p_code text, p_game jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare old jsonb; b jsonb; p jsonb; e jsonb; lo int; s int; k text; won text; c int;
begin
  if p_game is null or jsonb_typeof(p_game) <> 'object' or length(p_game::text) > 4000 then raise exception 'bad game'; end if;
  select game, board into old, b from public.stb_rooms where code = p_code for update;
  if not found then return null; end if;
  -- a series that has ended stays ended, even if a slow phone still sends a roll
  if old->>'phase' = 'ended' and old->>'gid' = p_game->>'gid' then return public.stb_get(p_code); end if;
  if p_game->>'phase' = 'ended' and old->>'gid' = p_game->>'gid' and jsonb_typeof(old->'players') = 'array' then
    select max((x->>'wins')::int) into lo from (select x from jsonb_array_elements(old->'players') x limit 5) q where x->>'wins' ~ '^[0-9]{1,4}$';
    if lo > 0 then
      for p in select x from jsonb_array_elements(old->'players') x limit 5 loop
        k := p->>'id';
        if b ? k and p->>'wins' = lo::text then
          won := coalesce(won || ' and ', '') || left(p->>'name', 60);
          b := jsonb_set(b, array[k, 'series'], to_jsonb(coalesce((b->k->>'series')::int, 0) + 1));
        end if;
      end loop;
    end if;
    insert into public.stb_outbox (code, id, body)
      select p_code, x->>'id', case when won is null then 'The series is over.' when won like '% and %' then won || ' tied the series.' else won || ' won the series.' end
      from (select x from jsonb_array_elements(old->'players') x limit 5) q where x->>'id' ~ '^[a-z0-9]{6,20}$';
  elsif jsonb_typeof(p_game->'players') = 'array' then
    if p_game->>'phase' = 'over' and old->>'phase' = 'play' and old->>'gid' = p_game->>'gid' then
      select min((x->>'score')::int) into lo from (select x from jsonb_array_elements(p_game->'players') x limit 5) q where x->>'score' ~ '^[0-9]{1,2}$';
      for p in select x from jsonb_array_elements(p_game->'players') x limit 5 loop
        k := p->>'id';
        if coalesce(k ~ '^[a-z0-9]{6,20}$', false) and coalesce(p->>'score' ~ '^[0-9]{1,2}$', false)
           and (b ? k or (select count(*) from jsonb_object_keys(b)) < 40) then
          s := (p->>'score')::int; e := coalesce(b->k, '{"games":0,"wins":0,"shut":0,"best":99}');
          if s = lo then won := coalesce(won || ' and ', '') || left(p->>'name', 60); end if;
          b := b || jsonb_build_object(k, e || jsonb_build_object('name', left(p->>'name', 60), 'games', (e->>'games')::int + 1,
            'wins', (e->>'wins')::int + (s = lo)::int, 'shut', (e->>'shut')::int + (s = 0)::int, 'best', least((e->>'best')::int, s),
            'total', coalesce((e->>'total')::int, 0) + s, 'counted', coalesce((e->>'counted')::int, 0) + 1,
            'streak', case when s = lo then coalesce((e->>'streak')::int, 0) + 1 else 0 end,
            'run', greatest(coalesce((e->>'run')::int, 0), case when s = lo then coalesce((e->>'streak')::int, 0) + 1 else 0 end)));
        end if;
      end loop;
      insert into public.stb_outbox (code, id, body)
        select p_code, x->>'id', won || case when won like '% and %' then ' tied' else ' won' end || ' with ' || lo || '.'
        from (select x from jsonb_array_elements(p_game->'players') x limit 5) q where x->>'id' ~ '^[a-z0-9]{6,20}$' and won is not null;
    elsif p_game->>'phase' = 'play' and p_game->>'cur' ~ '^[0-4]$'
      and (old->>'phase' is distinct from 'play' or old->>'gid' is distinct from p_game->>'gid' or old->>'cur' is distinct from p_game->>'cur') then
      c := (p_game->>'cur')::int;
      if p_game->'players'->c->>'id' ~ '^[a-z0-9]{6,20}$' then
        insert into public.stb_outbox (code, id, body) values (p_code, p_game->'players'->c->>'id', 'It''s your turn. Tap to roll the dice.');
      end if;
    end if;
  end if;
  update public.stb_rooms set game = p_game, board = b, v = v + 1, updated_at = now() where code = p_code;
  return public.stb_get(p_code);
end $$;

revoke all on function public.stb_here(text, boolean, text), public.stb_unsub(text), public.stb_nudge(text, text) from public, authenticated;
grant execute on function public.stb_here(text, boolean, text), public.stb_unsub(text), public.stb_nudge(text, text) to anon;
