-- Each table keeps its own leaderboard. The database adds a round itself, once, when a game goes from play to over.
alter table public.stb_rooms add column board jsonb not null default '{}';

create or replace function public.stb_get(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('v', v, 'game', game, 'seats', seats, 'board', board) from public.stb_rooms where code = p_code
$$;

create or replace function public.stb_open(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.stb_rooms where updated_at < now() - interval '1 year' or (board = '{}' and updated_at < now() - interval '60 days');
  if (select count(*) from public.stb_rooms) >= 5000 then raise exception 'too many tables'; end if;
  insert into public.stb_rooms (code) values (p_code);
  return public.stb_get(p_code);
end $$;

create or replace function public.stb_play(p_code text, p_game jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare old jsonb; b jsonb; p jsonb; e jsonb; lo int; s int; k text;
begin
  if p_game is null or jsonb_typeof(p_game) <> 'object' or length(p_game::text) > 4000 then raise exception 'bad game'; end if;
  select game, board into old, b from public.stb_rooms where code = p_code for update;
  if not found then return null; end if;
  if p_game->>'phase' = 'over' and old->>'phase' = 'play' and old->>'gid' = p_game->>'gid' and jsonb_typeof(p_game->'players') = 'array' then
    select min((x->>'score')::int) into lo from (select x from jsonb_array_elements(p_game->'players') x limit 5) q where x->>'score' ~ '^[0-9]{1,2}$';
    for p in select x from jsonb_array_elements(p_game->'players') x limit 5 loop
      k := p->>'id';
      if coalesce(k ~ '^[a-z0-9]{6,20}$', false) and coalesce(p->>'score' ~ '^[0-9]{1,2}$', false)
         and (b ? k or (select count(*) from jsonb_object_keys(b)) < 40) then
        s := (p->>'score')::int; e := coalesce(b->k, '{"games":0,"wins":0,"shut":0,"best":99}');
        b := b || jsonb_build_object(k, jsonb_build_object('name', left(p->>'name', 60), 'games', (e->>'games')::int + 1,
          'wins', (e->>'wins')::int + (s = lo)::int, 'shut', (e->>'shut')::int + (s = 0)::int, 'best', least((e->>'best')::int, s)));
      end if;
    end loop;
  end if;
  update public.stb_rooms set game = p_game, board = b, v = v + 1, updated_at = now() where code = p_code;
  return public.stb_get(p_code);
end $$;

-- names may hold emoji, which can take several characters each
create or replace function public.stb_seat(p_code text, p_id text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_id is null or p_id !~ '^[a-z0-9]{6,20}$' then raise exception 'bad seat'; end if;
  update public.stb_rooms set
    seats = case when p_name is null then seats - p_id
      else seats || jsonb_build_object(p_id, jsonb_build_object('name', left(p_name, 60), 'at', extract(epoch from clock_timestamp()))) end,
    v = v + 1, updated_at = now()
  where code = p_code and (p_name is null or seats ? p_id or (select count(*) from jsonb_object_keys(seats)) < 5);
  return public.stb_get(p_code);
end $$;
