-- One row per family table. Browsers can't touch it directly, only through the functions below,
-- and only for a code they already know.
create table public.stb_rooms (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  v bigint not null default 1,
  game jsonb,
  seats jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.stb_rooms enable row level security;
revoke all on public.stb_rooms from public, anon, authenticated;

create function public.stb_get(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('v', v, 'game', game, 'seats', seats) from public.stb_rooms where code = p_code
$$;

create function public.stb_open(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.stb_rooms where updated_at < now() - interval '60 days';
  if (select count(*) from public.stb_rooms) >= 5000 then raise exception 'too many tables'; end if;
  insert into public.stb_rooms (code) values (p_code);
  return public.stb_get(p_code);
end $$;

create function public.stb_play(p_code text, p_game jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_game is null or jsonb_typeof(p_game) <> 'object' or length(p_game::text) > 4000 then raise exception 'bad game'; end if;
  update public.stb_rooms set game = p_game, v = v + 1, updated_at = now() where code = p_code;
  return public.stb_get(p_code);
end $$;

-- a null name gives up the seat
create function public.stb_seat(p_code text, p_id text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_id is null or p_id !~ '^[a-z0-9]{6,20}$' then raise exception 'bad seat'; end if;
  update public.stb_rooms set
    seats = case when p_name is null then seats - p_id
      else seats || jsonb_build_object(p_id, jsonb_build_object('name', left(p_name, 14), 'at', extract(epoch from clock_timestamp()))) end,
    v = v + 1, updated_at = now()
  where code = p_code and (p_name is null or seats ? p_id or (select count(*) from jsonb_object_keys(seats)) < 5);
  return public.stb_get(p_code);
end $$;

revoke all on function public.stb_get(text), public.stb_open(text), public.stb_play(text, jsonb), public.stb_seat(text, text, text) from public;
grant execute on function public.stb_get(text), public.stb_open(text), public.stb_play(text, jsonb), public.stb_seat(text, text, text) to anon;
