-- Phone alerts. Nothing here can be read from a browser. The stb-notify function sends what is waiting in stb_outbox.
create table public.stb_subs (
  endpoint text primary key check (length(endpoint) < 600 and endpoint ~ '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  id text not null, p256dh text not null check (length(p256dh) < 200), auth text not null check (length(auth) < 100),
  seen timestamptz, created_at timestamptz not null default now()
);
create index stb_subs_id on public.stb_subs (id);
create table public.stb_outbox (n bigint generated always as identity primary key, code text not null, id text not null, body text not null, at timestamptz not null default now());
create index stb_outbox_code on public.stb_outbox (code);
create table public.stb_keys (one boolean primary key default true check (one), pub text not null, priv text not null);
alter table public.stb_subs enable row level security;
alter table public.stb_outbox enable row level security;
alter table public.stb_keys enable row level security;
revoke all on public.stb_subs, public.stb_outbox, public.stb_keys from public, anon, authenticated;
grant select, insert on public.stb_keys to service_role;
grant select, delete on public.stb_subs to service_role;

create function public.stb_sub(p_id text, p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_id is null or p_id !~ '^[a-z0-9]{6,20}$' then raise exception 'bad id'; end if;
  if (select count(*) from public.stb_subs) >= 5000 or (select count(*) from public.stb_subs where id = p_id and endpoint <> p_endpoint) >= 5 then raise exception 'too many phones'; end if;
  insert into public.stb_subs (endpoint, id, p256dh, auth) values (p_endpoint, p_id, p_p256dh, p_auth)
  on conflict (endpoint) do update set id = excluded.id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

-- someone looking at the game right now doesn't need an alert
create function public.stb_here(p_id text, p_on boolean) returns void
language sql security definer set search_path = '' as $$
  update public.stb_subs set seen = case when p_on then now() end where id = p_id
$$;

create function public.stb_drain(p_code text) returns jsonb
language sql security definer set search_path = '' as $$
  with gone as (delete from public.stb_outbox where code = p_code or at < now() - interval '1 hour' returning code, id, body, at)
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'body', g.body)), '[]')
  from gone g join public.stb_subs s on s.id = g.id
  where g.code = p_code and g.at > now() - interval '5 minutes' and (s.seen is null or s.seen < now() - interval '10 seconds')
$$;

create or replace function public.stb_play(p_code text, p_game jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare old jsonb; b jsonb; p jsonb; e jsonb; lo int; s int; k text; won text; c int;
begin
  if p_game is null or jsonb_typeof(p_game) <> 'object' or length(p_game::text) > 4000 then raise exception 'bad game'; end if;
  select game, board into old, b from public.stb_rooms where code = p_code for update;
  if not found then return null; end if;
  if jsonb_typeof(p_game->'players') = 'array' then
    if p_game->>'phase' = 'over' and old->>'phase' = 'play' and old->>'gid' = p_game->>'gid' then
      select min((x->>'score')::int) into lo from (select x from jsonb_array_elements(p_game->'players') x limit 5) q where x->>'score' ~ '^[0-9]{1,2}$';
      for p in select x from jsonb_array_elements(p_game->'players') x limit 5 loop
        k := p->>'id';
        if coalesce(k ~ '^[a-z0-9]{6,20}$', false) and coalesce(p->>'score' ~ '^[0-9]{1,2}$', false)
           and (b ? k or (select count(*) from jsonb_object_keys(b)) < 40) then
          s := (p->>'score')::int; e := coalesce(b->k, '{"games":0,"wins":0,"shut":0,"best":99}');
          if s = lo then won := coalesce(won || ' and ', '') || left(p->>'name', 60); end if;
          b := b || jsonb_build_object(k, jsonb_build_object('name', left(p->>'name', 60), 'games', (e->>'games')::int + 1,
            'wins', (e->>'wins')::int + (s = lo)::int, 'shut', (e->>'shut')::int + (s = 0)::int, 'best', least((e->>'best')::int, s)));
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

-- up to 4 people at a table, and everyone else there hears when someone joins
create or replace function public.stb_seat(p_code text, p_id text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare was jsonb;
begin
  if p_id is null or p_id !~ '^[a-z0-9]{6,20}$' then raise exception 'bad seat'; end if;
  select seats into was from public.stb_rooms where code = p_code for update;
  if not found then return null; end if;
  if p_name is not null and not was ? p_id and (select count(*) from jsonb_object_keys(was)) >= 4 then return public.stb_get(p_code); end if;
  update public.stb_rooms set
    seats = case when p_name is null then seats - p_id
      else seats || jsonb_build_object(p_id, jsonb_build_object('name', left(p_name, 60), 'at', extract(epoch from clock_timestamp()))) end,
    v = v + 1, updated_at = now()
  where code = p_code;
  if p_name is not null and not was ? p_id then
    insert into public.stb_outbox (code, id, body) select p_code, k, left(p_name, 60) || ' joined your table.' from jsonb_object_keys(was) k;
  end if;
  return public.stb_get(p_code);
end $$;

revoke all on function public.stb_sub(text, text, text, text), public.stb_here(text, boolean), public.stb_drain(text) from public, anon, authenticated;
grant execute on function public.stb_sub(text, text, text, text), public.stb_here(text, boolean) to anon;
grant execute on function public.stb_drain(text) to service_role;
