-- Changes a player's name in every game they sit in, and on those leaderboards.
create function public.stb_rename(p_id text, p_name text) returns int
language plpgsql security definer set search_path = '' as $$
declare nm jsonb := to_jsonb(left(trim(p_name), 60)); c int;
begin
  perform public.stb_limit('rename', 60);
  if p_id is null or p_id !~ '^[a-z0-9]{6,20}$' or coalesce(trim(p_name), '') = '' then raise exception 'bad name'; end if;
  update public.stb_rooms set
    seats = jsonb_set(seats, array[p_id, 'name'], nm),
    board = case when board ? p_id then jsonb_set(board, array[p_id, 'name'], nm) else board end,
    game = case when jsonb_typeof(game->'players') = 'array' then
      jsonb_set(jsonb_set(game, '{players}', coalesce((select jsonb_agg(case when x->>'id' = p_id then jsonb_set(x, '{name}', nm) else x end order by o)
        from jsonb_array_elements(game->'players') with ordinality t(x, o)), '[]')), '{stamp}', to_jsonb(md5(random()::text))) else game end,
    v = v + 1
  where seats ? p_id;
  get diagnostics c = row_count;
  return c;
end $$;
revoke all on function public.stb_rename(text, text) from public, authenticated;
grant execute on function public.stb_rename(text, text) to anon;
