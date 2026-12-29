-- One code per family. It opens a room that shows every game in the family. The code itself lives only in stb_hosts, never here.
alter table public.stb_hosts add column id bigint generated always as identity unique;
alter table public.stb_rooms add column family bigint references public.stb_hosts (id) on delete set null;
create index stb_rooms_family on public.stb_rooms (family);
create index stb_rooms_seats on public.stb_rooms using gin (seats);

-- the games someone may see: their family's, by code or because they were invited into it, and any other they sit in
create function public.stb_family(p_host text, p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare f bigint; fams bigint[]; me text := case when p_id ~ '^[a-z0-9]{6,20}$' then p_id else '' end; games jsonb;
begin
  if coalesce(trim(p_host), '') <> '' then
    select id into f from public.stb_hosts where active and lower(host_code) = lower(trim(p_host));
    if f is null then perform public.stb_limit('open', 30); end if;
  end if;
  select array_agg(distinct family) into fams from public.stb_rooms where seats ? me and family is not null;
  if f is not null then fams := array_append(fams, f); end if;
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'at', extract(epoch from now() - updated_at)::int, 'phase', game->>'phase',
      'cur', case when game->>'cur' ~ '^[0-4]$' then game->'players'->((game->>'cur')::int)->>'id' end,
      'seats', (select jsonb_object_agg(key, value->>'name') from jsonb_each(seats)))), '[]') into games
  from (select * from public.stb_rooms where (family = any(fams) or seats ? me) and seats <> '{}' and updated_at > now() - interval '60 days' order by updated_at desc limit 30) r;
  return jsonb_build_object('code_ok', f is not null, 'member', coalesce(cardinality(fams), 0) > 0, 'games', games);
end $$;

create or replace function public.stb_open(p_code text, p_host text default null, p_id text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare f bigint; ok boolean := false;
begin
  perform public.stb_limit('open', 30);
  select id into f from public.stb_hosts where active and lower(host_code) = lower(trim(p_host));
  ok := f is not null;
  if not ok and p_id ~ '^[a-z0-9]{6,20}$' then
    select true, family into ok, f from public.stb_rooms where seats ? p_id order by (family is null), updated_at desc limit 1;
  end if;
  if not coalesce(ok, false) and exists (select 1 from public.stb_hosts) then return jsonb_build_object('refused', 'host'); end if;
  delete from public.stb_rooms where updated_at < now() - interval '1 year' or (board = '{}' and updated_at < now() - interval '60 days');
  if (select count(*) from public.stb_rooms) >= 5000 then raise exception 'too many tables'; end if;
  insert into public.stb_rooms (code, family) values (p_code, f);
  return public.stb_get(p_code);
end $$;

revoke all on function public.stb_family(text, text), public.stb_open(text, text, text) from public, authenticated;
grant execute on function public.stb_family(text, text), public.stb_open(text, text, text) to anon;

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
    insert into public.stb_outbox (code, id, body) select p_code, k, left(p_name, 60) || ' joined your game.' from jsonb_object_keys(was) k;
  end if;
  return public.stb_get(p_code);
end $$;
