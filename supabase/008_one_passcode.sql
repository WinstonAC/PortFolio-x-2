-- One passcode, asked at most once. Anyone who already has a seat at a table was invited, so they may start tables too.
create function public.stb_pass(p_host text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.stb_limit('open', 30);
  return not exists (select 1 from public.stb_hosts) or exists (select 1 from public.stb_hosts where active and lower(host_code) = lower(trim(p_host)));
end $$;

drop function public.stb_open(text, text);
create function public.stb_open(p_code text, p_host text default null, p_id text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.stb_limit('open', 30);
  if exists (select 1 from public.stb_hosts)
    and not exists (select 1 from public.stb_hosts where active and lower(host_code) = lower(trim(p_host)))
    and not (coalesce(p_id ~ '^[a-z0-9]{6,20}$', false) and exists (select 1 from public.stb_rooms where seats ? p_id)) then
    return jsonb_build_object('refused', 'host');
  end if;
  delete from public.stb_rooms where updated_at < now() - interval '1 year' or (board = '{}' and updated_at < now() - interval '60 days');
  if (select count(*) from public.stb_rooms) >= 5000 then raise exception 'too many tables'; end if;
  insert into public.stb_rooms (code) values (p_code);
  return public.stb_get(p_code);
end $$;

revoke all on function public.stb_pass(text), public.stb_open(text, text, text) from public, authenticated;
grant execute on function public.stb_pass(text), public.stb_open(text, text, text) to anon;
