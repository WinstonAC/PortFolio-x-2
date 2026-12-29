-- Every finished game, so that players at a table can look back at them, and host codes that decide who may start a table.
create table public.stb_history (
  n bigint generated always as identity primary key,
  code text not null references public.stb_rooms (code) on delete cascade,
  at timestamptz not null default now(),
  tiles int not null,
  scores jsonb not null
);
create index stb_history_code on public.stb_history (code, n desc);
alter table public.stb_history enable row level security;
revoke all on public.stb_history from public, anon, authenticated;

-- Edit this table in the Supabase dashboard to add, change or switch off a host code. With no rows, anyone may start a table.
create table public.stb_hosts (
  host_code text primary key check (length(host_code) between 4 and 24),
  note text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.stb_hosts enable row level security;
revoke all on public.stb_hosts from public, anon, authenticated;

create function public.stb_log_game() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.stb_history (code, tiles, scores)
    select new.code, case when new.game->>'n' = '9' then 9 else 12 end, jsonb_agg(jsonb_build_object('id', left(x->>'id', 20), 'name', left(x->>'name', 60), 'score', (x->>'score')::int))
    from (select x from jsonb_array_elements(new.game->'players') x limit 4) q where x->>'score' ~ '^[0-9]{1,2}$' having count(*) > 0;
  delete from public.stb_history where code = new.code and n <= (select n from public.stb_history where code = new.code order by n desc offset 500 limit 1);
  return null;
end $$;
revoke all on function public.stb_log_game() from public, anon, authenticated;
create trigger stb_log_game after update of game on public.stb_rooms for each row
  when (new.game->>'phase' = 'over' and old.game->>'phase' = 'play' and new.game->>'gid' = old.game->>'gid' and jsonb_typeof(new.game->'players') = 'array')
  execute function public.stb_log_game();

create function public.stb_games(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('n', n, 'at', at, 'tiles', tiles, 'scores', scores) order by n desc), '[]')
  from (select * from public.stb_history where code = p_code order by n desc limit 200) h
$$;

-- a wrong host code gives an answer instead of an error, so that the try still counts towards the limit
drop function public.stb_open(text);
create function public.stb_open(p_code text, p_host text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.stb_limit('open', 30);
  if exists (select 1 from public.stb_hosts) and not exists (select 1 from public.stb_hosts where active and lower(host_code) = lower(trim(p_host))) then
    return jsonb_build_object('refused', 'host');
  end if;
  delete from public.stb_rooms where updated_at < now() - interval '1 year' or (board = '{}' and updated_at < now() - interval '60 days');
  if (select count(*) from public.stb_rooms) >= 5000 then raise exception 'too many tables'; end if;
  insert into public.stb_rooms (code) values (p_code);
  return public.stb_get(p_code);
end $$;

revoke all on function public.stb_open(text, text), public.stb_games(text) from public, authenticated;
grant execute on function public.stb_open(text, text), public.stb_games(text) to anon;
