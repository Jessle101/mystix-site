-- Mystix site: flairs, the coloured tags beside a name in the live chat. Run after reviews.sql and before chat.sql. Running it again is safe.
-- dev: the Mystix team. new: the first 14 days. winner: a final boss beaten. p1 p2 p3: 3 round 9 wins at that prestige (save field ui.finals).
-- stargazer to grandduelist: 15 achievements give a flair with the achievement's own id.
-- collector: every troop, spell and building in the Library. wild: the Wild enchantment found in the Library.
create table if not exists public.flairs (player uuid primary key references public.players(id) on delete cascade, flair text not null);
-- every card Collector needs: E.POOL in the game. When the game gets new cards, add them here
create table if not exists public.flair_cards (id text primary key);
insert into public.flair_cards(id) select unnest(array['archerqueen','archers','arrows','axeman','babydragon','balloon','bandit','barbarianbarrel','barbarianhut','barbarianking','barbarians','bats','battlehealer','battleram','berserker','bomber','bombtower','bossbandit','bowler','cannon','cannoncart','clone','darkmirror','darkprince','dartgoblin','earthquake','electrodragon','electrogiant','electrospirit','electrowizard','elitebarbarians','elixircollector','elixirgolem','fireball','firecracker','firespirit','fisherman','flyingmachine','freeze','furnace','giant','giantskeleton','giantsnowball','goblinbarrel','goblincage','goblincurse','goblindemolisher','goblindrill','goblingang','goblingiant','goblinhut','goblinmachine','goblins','goblinstein','goldenknight','goldmine','golem','graveyard','guards','healspirit','hogrider','hunter','icegolem','icespirit','icewizard','infernodragon','infernotower','knight','lavahound','lightning','littleprince','lumberjack','magicarcher','megaknight','megaminion','mightyminer','miner','miniongiant','minionhorde','minions','minipekka','mirror','monk','mortar','motherwitch','musketeer','nightwitch','pekka','phoenix','poison','prince','princess','rage','ramrider','rascals','rocket','ronin','royaldelivery','royalghost','royalgiant','royalhogs','royalrecruits','runegiant','shapeshifter','skeledragons','skeletonarmy','skeletonbarrel','skeletonking','skeletons','sparky','speargoblins','spiritempress','suspiciousbush','tesla','thelog','threemusketeers','tombstone','tornado','valkyrie','vines','void','wallbreakers','witch','wizard','xbow','zap','zappies']) on conflict do nothing;
alter table public.flairs enable row level security; alter table public.flair_cards enable row level security;
revoke all on public.flairs, public.flair_cards from anon, authenticated;

-- the achievements in someone's save, with the time each was earned
create or replace function public.mx_ach(p_player uuid) returns table(id text, at bigint) language sql stable security definer set search_path = '' as $$
  select e.key, least(e.value::numeric, 9999999999)::bigint from (select data::json #> '{ui,ach}' as j from public.saves where id = p_player) s,
    json_each_text(case when json_typeof(s.j) = 'object' then s.j else '{}'::json end) e where e.key ~ '^[a-z0-9]{2,24}$' and e.value ~ '^[0-9]{1,15}(\.[0-9]+)?$' $$;
-- the 15 achievements that unlock a profile picture (site/pics/<id>.png)
create or replace function public.mx_pics() returns text[] language sql immutable set search_path = '' as $$ select array['lightweight','knighted','monsterslayer','heavyweight','bosshunter','dragonshoard','houseloses','magnumopus','mastersdegree','onewizardarmy','medalist','flawless','finalefury','laststanding','grandduelist'] $$;
-- the flairs someone has right now, the best known first
-- VIP: until when, how often, and the play time and Underdog wins it was last given at. Rules in vip.sql
create table if not exists public.vip (player uuid primary key references public.players(id) on delete cascade, until timestamptz not null, times integer not null default 1, played integer not null, wins integer not null);
alter table public.vip enable row level security; revoke all on public.vip from anon, authenticated;
create or replace function public.mx_flairs(p_player uuid) returns text[] language plpgsql stable security definer set search_path = '' as $$
declare d json; seen text[] := '{}'; r text[] := '{}'; n text;
begin
  select s.data::json into d from public.saves s where s.id = p_player;
  if json_typeof(d -> 'seen') = 'array' then select coalesce(array_agg(v), '{}') into seen from json_array_elements_text(d -> 'seen') v; end if;
  if public.mx_team(p_player) then r := r || 'dev'::text; end if;
  if exists (select 1 from public.vip v where v.player = p_player and v.until > now()) then r := r || 'vip'::text; end if;
  if exists (select 1 from auth.users u where u.id = p_player and u.created_at > now() - interval '14 days') then r := r || 'new'::text; end if;
  if exists (select 1 from unnest(array['hydra','puppetking','shades','kengreat']) b where (d #>> array['ui','fallen',b]) ~ '^[1-9]') then r := r || 'winner'::text; end if;
  foreach n in array array['1','2','3'] loop
    if (d #>> array['ui','finals',n]) ~ '^([3-9]|[1-9][0-9]+)$' then r := r || ('p' || n); end if;
  end loop;
  if not exists (select id from public.flair_cards except select unnest(seen)) then r := r || 'collector'::text; end if;
  if 'n:wild' = any(seen) then r := r || 'wild'::text; end if;
  r := r || array(select f from unnest(array['stargazer','intothevoid','unstoppable','bossofbosses','extrememeasures','jackofalltrades','masterstrategist','abovedog','whosthefinalboss','enlightened','medalist','flawless','finalefury','laststanding','grandduelist']) with ordinality u(f, o) where f in (select a.id from public.mx_ach(p_player) a) order by o);
  return r;
end $$;
-- what shows beside their name: their choice while they still have it, otherwise VIP if they never chose, new, then none. The team always shows dev, with their other choice after it ('dev winner').
-- No flair can't be chosen while new is the only one
create or replace function public.mx_worn(p_player uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare h text[] := public.mx_flairs(p_player); f text; a text;
begin
  select flair into f from public.flairs where player = p_player;
  -- dev and vip show by themselves for as long as the player has them, with the one they picked after them
  a := btrim(case when 'dev' = any(h) then 'dev ' else '' end || case when 'vip' = any(h) then 'vip' else '' end);
  if f = any(h) and f not in ('dev','vip') then return btrim(a || ' ' || f); end if;
  if a <> '' or f = '' and h <> '{new}' then return a; end if;
  return case when 'new' = any(h) then 'new' else '' end;
end $$;
-- the leaderboard: how many of the 50 achievements each player has. A trigger in pages.sql fills it in with every online save
create table if not exists public.ach_count (player uuid primary key references public.players(id) on delete cascade, n integer not null check (n > 0), since timestamptz not null default clock_timestamp());
create index if not exists ach_count_n on public.ach_count(n desc);
alter table public.ach_count enable row level security; revoke all on public.ach_count from anon, authenticated;
-- top1, top2 or top3: one player each. With the same number, whoever reached it first is ahead
create or replace function public.mx_top(p_player uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select case when x.k < 3 then 'top' || (x.k + 1) end from (select (select count(*) from (select 1 from public.ach_count o where o.n > c.n or (o.n = c.n and (o.since, o.player) < (c.since, c.player)) limit 3) y) as k from public.ach_count c where c.player = p_player) x), '') $$;
-- everything beside a name: the leaderboard flair first, then what they wear
create or replace function public.mx_flair(p_player uuid) returns text language sql stable security definer set search_path = '' as $$
  select btrim(public.mx_top(p_player) || ' ' || public.mx_worn(p_player)) $$;
create or replace function public.mx_my_flairs() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('have', public.mx_flairs(id), 'wear', public.mx_worn(id), 'top', public.mx_top(id), 'pics', array(select a.id from public.mx_ach(id) a where a.id = any(public.mx_pics())), 'pick', (select f.flair from public.flairs f where f.player = players.id)) from public.players where id = auth.uid() $$;
create or replace function public.mx_wear(p_flair text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); h text[];
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  h := public.mx_flairs(me);
  if p_flair is null or not (p_flair = any(h) or p_flair = '' and h <> '{new}') then return 'locked'; end if;
  insert into public.flairs(player, flair) values (me, p_flair) on conflict (player) do update set flair = excluded.flair;
  return 'ok';
end $$;
revoke execute on function public.mx_pics(), public.mx_ach(uuid), public.mx_flairs(uuid), public.mx_flair(uuid), public.mx_worn(uuid), public.mx_top(uuid), public.mx_my_flairs(), public.mx_wear(text) from public, anon, authenticated;
grant execute on function public.mx_my_flairs(), public.mx_wear(text) to authenticated;
