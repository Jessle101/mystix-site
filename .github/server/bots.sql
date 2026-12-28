-- Mystix site and game: multiplayer bots under a real player's name. Everyone takes part unless they opt out on their profile. Run after cards.sql. Running it again is safe.
create table if not exists public.bot_no (player uuid primary key references public.players(id) on delete cascade);   -- the players who opted out
alter table public.bot_no enable row level security; revoke all on public.bot_no from anon, authenticated;
-- the switch on the profile: null only asks. Answers whether bots may use this account
create or replace function public.mx_bot_ok(p_ok boolean default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if p_ok then delete from public.bot_no where player = me; elsif not p_ok then insert into public.bot_no values (me) on conflict do nothing; end if;
  return not exists (select 1 from public.bot_no where player = me);
end $$;
-- the player a bot plays as: name, picture and flairs, or null when nobody fits.
-- 3 times in 4 one of the 15% who have been away longest, otherwise one of the 15% with the shortest play time (always at least 1 player)
-- never: yourself, your name, opted out, the Mystix team, banned, not confirmed, or seen in the last 2 hours (a login renews itself every hour while in use)
create or replace function public.mx_bot() returns json language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); mine text; away boolean := random() < 0.75; r json;
begin
  select key into mine from public.players where id = me;
  if mine is null then raise exception 'not logged in'; end if;
  with seen as (
    select p.id, p.name, greatest(u.created_at, u.last_sign_in_at, s.at, h.at, (select max(greatest(x.created_at, x.updated_at, x.refreshed_at at time zone 'utc')) from auth.sessions x where x.user_id = p.id)) as at
    from public.players p join auth.users u on u.id = p.id left join public.saves s on s.id = p.id left join public.here h on h.player = p.id left join public.chat_people c on c.player = p.id
    where p.id <> me and p.key <> mine and u.email_confirmed_at is not null and coalesce(u.banned_until, '-infinity') < now() and not public.mx_team(p.id)
      and not coalesce(c.banned, false) and coalesce(c.banned_until, '-infinity') < now()
      and not exists (select 1 from public.bot_no b where b.player = p.id)
  ), ok as (select * from seen where at < now() - interval '2 hours'),
  pool as (select id, name from ok order by case when away then extract(epoch from at) else public.mx_played(id) end, random() limit (select ceil(count(*) * 0.15)::int from ok))
  select json_build_object('name', q.name, 'pic', coalesce((select x.pic from public.pictures x where x.player = q.id), ''), 'flair', public.mx_flair(q.id)) into r from pool q order by random() limit 1;
  return r;
end $$;
-- several different players at once, for lobbies (v1.30): 0 to p_n of them, by the same rules as mx_bot. p_skip: names already in the lobby.
-- The 15% grows to p_n players when it is smaller than that
create or replace function public.mx_bots(p_n integer, p_skip text[] default '{}') returns json language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); mine text; away boolean := random() < 0.75; n integer := least(greatest(coalesce(p_n, 0), 0), 9); skip text[]; r json;
begin
  select key into mine from public.players where id = me;
  if mine is null then raise exception 'not logged in'; end if;
  skip := array(select lower(e) from unnest(p_skip[1:50]) e where e is not null);
  with seen as (
    select p.id, p.name, greatest(u.created_at, u.last_sign_in_at, s.at, h.at, (select max(greatest(x.created_at, x.updated_at, x.refreshed_at at time zone 'utc')) from auth.sessions x where x.user_id = p.id)) as at
    from public.players p join auth.users u on u.id = p.id left join public.saves s on s.id = p.id left join public.here h on h.player = p.id left join public.chat_people c on c.player = p.id
    where p.id <> me and p.key <> mine and not p.key = any(skip) and u.email_confirmed_at is not null and coalesce(u.banned_until, '-infinity') < now() and not public.mx_team(p.id)
      and not coalesce(c.banned, false) and coalesce(c.banned_until, '-infinity') < now()
      and not exists (select 1 from public.bot_no b where b.player = p.id)
  ), ok as (select * from seen where at < now() - interval '2 hours'),
  pool as (select id, name from ok order by case when away then extract(epoch from at) else public.mx_played(id) end, random() limit (select greatest(ceil(count(*) * 0.15)::int, n) from ok)),
  picked as (select id, name from pool order by random() limit n)
  select coalesce(json_agg(json_build_object('name', q.name, 'pic', coalesce((select x.pic from public.pictures x where x.player = q.id), ''), 'flair', public.mx_flair(q.id))), '[]'::json) into r from picked q;
  return r;
end $$;
revoke execute on function public.mx_bots(integer,text[]) from public, anon, authenticated;
grant execute on function public.mx_bots(integer,text[]) to authenticated;
revoke execute on function public.mx_bot_ok(boolean), public.mx_bot() from public, anon, authenticated;
grant execute on function public.mx_bot_ok(boolean), public.mx_bot() to authenticated;
