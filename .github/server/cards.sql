-- Mystix site and game: what anyone may see of a player: name, picture and flairs, nothing else. Run after flairs.sql. Running it again is safe.
-- here: the last match room each player really joined. Two hours later it no longer counts
create table if not exists public.here (player uuid primary key references public.players(id) on delete cascade, room text not null, at timestamptz not null default now());
alter table public.here enable row level security; revoke all on public.here from anon, authenticated;
create or replace function public.mx_here(p_room text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if p_room is null or char_length(p_room) not between 1 and 80 then return 'bad'; end if;
  insert into public.here(player, room, at) values (me, p_room, now()) on conflict (player) do update set room = excluded.room, at = excluded.at;
  return 'ok';
end $$;
-- one player by name. With a room it answers only when that player really joined it, so nobody can pass as someone else in a match. No player: null
create or replace function public.mx_player(p_name text, p_room text default null) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'pic', coalesce((select x.pic from public.pictures x where x.player = p.id), ''), 'flair', public.mx_flair(p.id))
  from public.players p where p.key = lower(p_name)
    and (p_room is null or exists (select 1 from public.here h where h.player = p.id and h.room = p_room and h.at > now() - interval '2 hours')) $$;
revoke execute on function public.mx_here(text), public.mx_player(text,text) from public, anon, authenticated;
grant execute on function public.mx_here(text) to authenticated;
grant execute on function public.mx_player(text,text) to anon, authenticated;
