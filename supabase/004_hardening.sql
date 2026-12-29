-- The game has no sign-in, so signed-in accounts need no access at all, and new objects start with none.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- how often one internet connection may do something, by hour. Addresses are kept only as a hash.
create table public.stb_limits (who text not null, what text not null, hour timestamptz not null, n int not null default 1, primary key (who, what, hour));
alter table public.stb_limits enable row level security;
revoke all on public.stb_limits from public, anon, authenticated;

create function public.stb_limit(p_what text, p_max int) returns void
language plpgsql security definer set search_path = '' as $$
declare h json := nullif(current_setting('request.headers', true), '')::json; c int;
begin
  delete from public.stb_limits where hour < now() - interval '1 day';
  insert into public.stb_limits as l (who, what, hour)
  values (md5(coalesce(h->>'cf-connecting-ip', h->>'x-forwarded-for', 'unknown')), p_what, date_trunc('hour', now()))
  on conflict (who, what, hour) do update set n = l.n + 1 returning n into c;
  if c > p_max then raise exception 'slow down'; end if;
end $$;
revoke all on function public.stb_limit(text, int) from public, anon, authenticated;

create or replace function public.stb_open(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.stb_limit('open', 30);
  delete from public.stb_rooms where updated_at < now() - interval '1 year' or (board = '{}' and updated_at < now() - interval '60 days');
  if (select count(*) from public.stb_rooms) >= 5000 then raise exception 'too many tables'; end if;
  insert into public.stb_rooms (code) values (p_code);
  return public.stb_get(p_code);
end $$;

-- only someone sitting at a table can sign a phone up for alerts
create or replace function public.stb_sub(p_id text, p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.stb_limit('sub', 200);
  if p_id is null or p_id !~ '^[a-z0-9]{6,20}$' then raise exception 'bad id'; end if;
  if not exists (select 1 from public.stb_rooms where seats ? p_id) then raise exception 'no seat'; end if;
  if (select count(*) from public.stb_subs) >= 5000 or (select count(*) from public.stb_subs where id = p_id and endpoint <> p_endpoint) >= 5 then raise exception 'too many phones'; end if;
  insert into public.stb_subs (endpoint, id, p256dh, auth) values (p_endpoint, p_id, p_p256dh, p_auth)
  on conflict (endpoint) do update set id = excluded.id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

revoke all on function public.stb_open(text), public.stb_sub(text, text, text, text) from public, authenticated;
grant execute on function public.stb_get(text), public.stb_open(text), public.stb_play(text, jsonb), public.stb_seat(text, text, text), public.stb_sub(text, text, text, text), public.stb_here(text, boolean) to anon;
grant execute on function public.stb_drain(text) to service_role;
