-- Mystix site: VIP, a flair for 2 weeks. Run after pages.sql. Running it again is safe.
-- All four at once: 20 hours in the game, 25 achievements, a Final Boss beaten as Underdog on Apprentice or higher, and a review (any stars).
-- To get it again: 20 more hours and another Underdog win, and only once it has run out. What a player does while they are VIP counts for the next time.
-- Achievements and review stay done.
-- The apps open for good once the goals were done once. Players who had already unlocked them with the old goals keep them.
-- This replaces mx_downloads of reviews.sql: after running that file again, run this one again too.
-- Underdog wins: save field ui.dogs (a count, from v1.30). Older saves only know "at least once", which counts as 1.
create or replace function public.mx_dogs(p_player uuid) returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select greatest(case when d #>> '{ui,dogs}' ~ '^[0-9]{1,6}$' then (d #>> '{ui,dogs}')::integer else 0 end,
    case when exists (select 1 from unnest(array['apprentice','master','extreme']) m where coalesce(d #>> array['clears','underdog:' || m], d #>> array['ui','fb','underdog:' || m], '0') not in ('0', 'false')) then 1 else 0 end)
    from (select data::json as d from public.saves where id = p_player) s), 0) $$;
-- where a player stands, and gives VIP when everything is done
create or replace function public.mx_vip_check(p_player uuid) returns json language plpgsql security definer set search_path = '' as $$
declare v public.vip; pl integer := public.mx_played(p_player); w integer := public.mx_dogs(p_player); a integer; rev boolean;
begin
  select count(*) into a from public.mx_ach(p_player) x where public.mx_ach_rank(x.id) > 0;
  rev := exists (select 1 from public.reviews r where r.player = p_player and r.game = 'witches-and-wizards');
  select * into v from public.vip where player = p_player for update;
  if v.player is not null and (pl < v.played or w < v.wins) then   -- progress was reset: count from there
    update public.vip set played = least(played, pl), wins = least(wins, w) where player = p_player returning * into v;
  end if;
  if (v.until is null or v.until <= now()) and a >= 25 and rev and pl - coalesce(v.played, 0) >= 72000 and w > coalesce(v.wins, 0) then
    insert into public.vip as x (player, until, played, wins) values (p_player, now() + interval '14 days', pl, w)
      on conflict (player) do update set until = now() + interval '14 days', times = x.times + 1, played = excluded.played, wins = excluded.wins
      where excluded.wins > x.wins and x.until <= now() returning * into v;
    if v.player is null then select * into v from public.vip where player = p_player; end if;
  end if;
  return json_build_object('played', greatest(pl - coalesce(v.played, 0), 0), 'ach', a, 'win', w > coalesce(v.wins, 0), 'review', rev, 'times', coalesce(v.times, 0), 'until', case when v.until > now() then v.until end);
end $$;
-- the VIP page
create or replace function public.mx_vip() returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); n text;
begin
  select name into n from public.players where id = me;
  if n is null then raise exception 'not logged in'; end if;
  return (public.mx_vip_check(me)::jsonb || jsonb_build_object('name', n, 'team', public.mx_team(me)))::json;
end $$;
-- also looked at with every online save and review. Those must never fail because of this
create or replace function public.mx_vip_look() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin perform public.mx_vip_check((to_jsonb(new) ->> tg_argv[0])::uuid); exception when others then null; end;
  return null;
end $$;
drop trigger if exists mx_vip_look on public.saves;
create trigger mx_vip_look after insert or update of data on public.saves for each row execute function public.mx_vip_look('id');
drop trigger if exists mx_vip_look on public.reviews;
create trigger mx_vip_look after insert or update on public.reviews for each row execute function public.mx_vip_look('player');
-- who had unlocked the apps with the old goals (24 hours, 200 discoveries, 4 stars). Filled in once, when this file first runs
do $$ begin
  if to_regclass('public.apps_open') is null then
    create table public.apps_open (player uuid primary key references public.players(id) on delete cascade);
    insert into public.apps_open select r.player from public.reviews r where r.game = 'witches-and-wizards' and r.stars >= 4 and public.mx_played(r.player) >= 86400 and public.mx_found(r.player) >= 200;
  end if;
end $$;
alter table public.apps_open enable row level security; revoke all on public.apps_open from anon, authenticated;
-- the lock of the apps. found and stars are only there for builds before v1.30
create or replace function public.mx_downloads(p_game text) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('name', t.name, 'played', t.played, 'need', 72000, 'ach', t.ach, 'need_ach', 25, 'win', t.wins > 0, 'review', t.stars is not null, 'found', t.found, 'need_found', 200, 'stars', t.stars, 'need_stars', 1, 'team', t.team, 'open', t.open,
    'files', case when t.open then coalesce((select json_object_agg(d.system, d.url) from public.downloads d where d.game = p_game), '{}'::json) else '{}'::json end)
  from (select p.name, public.mx_played(p.id) as played, public.mx_found(p.id) as found, public.mx_dogs(p.id) as wins, r.stars, public.mx_team(p.id) as team,
      (select count(*)::integer from public.mx_ach(p.id) x where public.mx_ach_rank(x.id) > 0) as ach,
      public.mx_team(p.id) or exists (select 1 from public.vip v where v.player = p.id) or exists (select 1 from public.apps_open o where o.player = p.id) as open
    from public.players p left join public.reviews r on r.player = p.id and r.game = p_game where p.id = auth.uid()) t $$;
revoke execute on function public.mx_downloads(text) from public, anon, authenticated;
grant execute on function public.mx_downloads(text) to authenticated;
revoke execute on function public.mx_dogs(uuid), public.mx_vip_check(uuid), public.mx_vip(), public.mx_vip_look() from public, anon, authenticated;
grant execute on function public.mx_vip() to authenticated;
select count(public.mx_vip_check(id)) from public.players;   -- whoever has done everything already
