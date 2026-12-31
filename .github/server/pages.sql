-- Mystix site: the public page of a player: description, 3 favourite enchantments, recent activity and stats. Run after cards.sql and chat.sql. Running it again is safe.
create table if not exists public.pages (player uuid primary key references public.players(id) on delete cascade, about text, ench text[], stats text[]);   -- about null: one of 5 default descriptions, '' when they cleared it. ench empty: 3 random ones. stats empty: the most impressive ones
alter table public.pages enable row level security; revoke all on public.pages from anon, authenticated;
-- every enchantment in the game. The icons are in site/ench
alter table public.pages alter column about drop not null, alter column about drop default;
-- the description on a page: their own, or one of 5 picked at random for the player, which stays the same until they change it
create or replace function public.mx_about(p_player uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select about from public.pages where player = p_player), (select t from unnest(array[
    'Just another traveller passing through the realm.',
    'Part witch, part wizard, all chaos.',
    'My next deck is going to be the one.',
    'Here for the magic. Staying for one more run.',
    'Somewhere between a great plan and a lucky draw.']) t order by md5(p_player::text || t) limit 1)) $$;
create or replace function public.mx_enchants() returns text[] language sql immutable set search_path = '' as $$
  select array['evo','lucky','rich','free','drain','ethereal','hungry','mender','glass','doubled','wild','hero','cursed','opener','wings','inv','locked','stuck','insured','afraid'] $$;
-- someone's 3: their choice, otherwise 3 random ones that stay the same for that player
create or replace function public.mx_ench(p_player uuid) returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce((select ench from public.pages where player = p_player), (select array_agg(e) from (select e from unnest(public.mx_enchants()) e order by md5(p_player::text || e) limit 3) x)) $$;
-- the stats of the online save, the most impressive first: how far each is above a good value. None before the first finished run
create or replace function public.mx_stats(p_player uuid) returns table(k text, v numeric, score numeric) language sql stable security definer set search_path = '' as $$
  with s as (select data::json as d from public.saves where id = p_player),
  raw as (select w.k, w.good, case when w.k = 'seen' then case when json_typeof(s.d -> 'seen') = 'array' then json_array_length(s.d -> 'seen')::text end else s.d #>> w.path end as t
    from s, (values ('battles',50,'{stats,n,battles}'::text[]),('wins',40,'{stats,n,wins}'),('bosswins',10,'{stats,n,bosswins}'),('kills',1000,'{stats,n,kills}'),('dealt',500000,'{stats,n,dealt}'),('towers',100,'{stats,n,towers}'),
      ('perfect',25,'{stats,n,perfect}'),('quickwins',25,'{stats,n,quickwins}'),('streak',12,'{stats,rec,streak,v}'),('played',500,'{stats,n,played}'),('ended',8,'{stats,n,ended}'),('best',9,'{best}'),('open',36000,'{stats,n,open}'),
      ('chests',50,'{stats,n,chests}'),('seen',150,'{seen}'),('cards',80,'{stats,n,cards}'),('runes',50,'{stats,n,runes}'),('grimoires',40,'{stats,n,grimoires}'),('artifacts',20,'{stats,n,artifacts}')) w(k, good, path)),
  num as (select k, good, case when t ~ '^[0-9]{1,15}(\.[0-9]+)?$' then floor(t::numeric) else 0 end as v from raw),
  extra as (select k, good, v from num union all select 'winrate', 70, floor(100 * least(w.v, b.v) / b.v) from num w, num b where w.k = 'wins' and b.k = 'battles' and b.v >= 10)
  select k, v, v / good from extra where v > 0 and exists (select 1 from num where num.k = 'ended' and num.v > 0) $$;
-- achievements: the save field ui.ach holds id: the second it was unlocked. The names are in site/ach.js
-- ach_auto: show the 5 newest. Otherwise the up to 5 they picked (ach)
alter table public.pages add column if not exists ach text[] not null default '{}', add column if not exists ach_auto boolean not null default false;
-- their order in the game, easiest first: with equal times the harder one comes first. Filled in by make_ach.py
create or replace function public.mx_ach_rank(p_id text) returns integer language sql immutable set search_path = '' as $$
  select coalesce(array_position(l, p_id), 0) from (select array['newbeginnings','firstblood','bossy','retailtherapy','treasurehunter','touchofmagic','runereader','beattheclock','notascratch','evolution','goodgame','multiclass','curious','collector','prestigious','newfaces','unexpectedguest','speedlimit','knighted','monsterslayer','deeppockets','onaroll','tooclose','isthatall','lightweight','heavyweight','stargazer','centurion','bosshunter','headhunter','intothevoid','demolition','doubletrouble','setfree','heavyhitter','dragonshoard','houseloses','magnumopus','mastersdegree','cleanbill','ownworstenemy','sleepingdragons','calledbluff','secondthoughts','fourofakind','mythconfirmed','unstoppable','wholestory','scholar','dungeonregular','onewizardarmy','bossofbosses','deepdiver','extrememeasures','jackofalltrades','masterstrategist','abovedog','whosthefinalboss','enlightened','guestlist','whoswho','medalist','flawless','finalefury','laststanding','grandduelist']::text[] -- order
    as l) x $$;
-- the switch and the picks, saved together. Only unlocked ones can be picked
create or replace function public.mx_set_ach(p_auto boolean, p_ach text[]) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if p_auto is null or p_ach is null or cardinality(p_ach) > 5 or (select count(distinct e) from unnest(p_ach) e) <> cardinality(p_ach) or exists (select 1 from unnest(p_ach) e where not exists (select 1 from public.mx_ach(me) a where a.id = e)) then return 'bad'; end if;
  insert into public.pages(player, ach_auto, ach) values (me, p_auto, p_ach) on conflict (player) do update set ach_auto = excluded.ach_auto, ach = excluded.ach;
  return 'ok';
end $$;
-- find players by a part of their name: names that start with it come first
create or replace function public.mx_find(p_text text) returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('name', f.name, 'pic', coalesce((select x.pic from public.pictures x where x.player = f.id), ''))), '[]'::json)
  from (select p.id, p.name from public.players p, (select lower(btrim(normalize(coalesce(p_text, ''), NFC))) as t) q
    where char_length(q.t) between 2 and 30 and position(q.t in p.key) > 0 order by position(q.t in p.key) > 1, char_length(p.key), p.key limit 8) f $$;
-- what everyone may see. Live chat comments only for those who may read the chat: logged in and 18 or over
create or replace function public.mx_page(p_name text) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'pic', coalesce((select x.pic from public.pictures x where x.player = p.id), ''), 'flair', public.mx_flair(p.id),
    'line', case when auth.uid() is not null then public.mx_line(p.id) end, 'about', public.mx_about(p.id), 'ench', public.mx_ench(p.id),
    'reviews', coalesce((select json_agg(json_build_object('game', r.game, 'stars', r.stars, 'body', r.body, 'at', r.at) order by r.at desc) from public.reviews r where r.player = p.id), '[]'::json),
    'chat', case when public.mx_adult(auth.uid()) and not exists (select 1 from public.chat_blocks b where b.player = auth.uid() and b.blocked = p.id) then
      coalesce((select json_agg(json_build_object('body', c.body, 'at', c.at) order by c.at desc) from (select body, at from public.chat where player = p.id and at > now() - interval '7 days' order by at desc limit 10) c), '[]'::json) end,
    'stats', coalesce((select json_agg(json_build_array(t.k, t.v) order by t.score desc) from (select * from public.mx_stats(p.id) s where g.stats is null or s.k = any(g.stats) order by s.score desc limit case when g.stats is null then 6 end) t), '[]'::json),
    'ach', coalesce((select json_agg(json_build_array(a.id, a.at) order by a.at desc, public.mx_ach_rank(a.id) desc, a.id) from (select * from public.mx_ach(p.id) y where g.ach_auto or y.id = any(g.ach) order by y.at desc, public.mx_ach_rank(y.id) desc, y.id limit 5) a), '[]'::json))
  from public.players p left join public.pages g on g.player = p.id where p.key = lower(p_name) $$;
-- your own settings, with every stat you have so far
create or replace function public.mx_my_page() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('about', public.mx_about(p.id), 'ench', public.mx_ench(p.id), 'stats', g.stats, 'have', coalesce((select json_agg(json_build_array(s.k, s.v) order by s.score desc) from public.mx_stats(p.id) s), '[]'::json),
    'auto', coalesce(g.ach_auto, false), 'ach', coalesce(g.ach, '{}'), 'got', coalesce((select json_agg(json_build_array(a.id, a.at) order by a.at desc, public.mx_ach_rank(a.id) desc, a.id) from public.mx_ach(p.id) a), '[]'::json))
  from public.players p left join public.pages g on g.player = p.id where p.id = auth.uid() $$;
-- save them. p_stats null: pick the most impressive ones for me
create or replace function public.mx_set_page(p_about text, p_ench text[], p_stats text[]) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); b text := btrim(regexp_replace(normalize(coalesce(p_about, ''), NFC), '\s+', ' ', 'g'));
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if char_length(b) > 300 then return 'bad'; end if;
  if public.mx_rude(b) then return 'rude'; end if;
  if p_ench is null or cardinality(p_ench) <> 3 or not p_ench <@ public.mx_enchants() or (select count(distinct e) from unnest(p_ench) e) <> 3 then return 'three'; end if;
  if cardinality(p_stats) > 20 or exists (select 1 from unnest(p_stats) e where e is null or e !~ '^[a-z]{1,12}$') then return 'bad'; end if;
  insert into public.pages(player, about, ench, stats) values (me, b, p_ench, p_stats) on conflict (player) do update set about = excluded.about, ench = excluded.ench, stats = excluded.stats;
  return 'ok';
end $$;
-- counts the achievements of a save for the leaderboard. A save must never fail because of this
create or replace function public.mx_count_ach() returns trigger language plpgsql security definer set search_path = '' as $$
declare c integer;
begin
  begin
    select count(*) into c from public.mx_ach(new.id) a where public.mx_ach_rank(a.id) > 0;
    if c > 0 then insert into public.ach_count(player, n) values (new.id, c) on conflict (player) do update set n = excluded.n, since = clock_timestamp() where public.ach_count.n <> excluded.n;
    else delete from public.ach_count where player = new.id; end if;
  exception when others then null; end;
  return null;
end $$;
drop trigger if exists mx_count_ach on public.saves;
create trigger mx_count_ach after insert or update of data on public.saves for each row execute function public.mx_count_ach();
insert into public.ach_count(player, n) select s.id, x.c from public.saves s, lateral (select count(*)::int as c from public.mx_ach(s.id) a where public.mx_ach_rank(a.id) > 0) x where x.c > 0 on conflict (player) do nothing;
-- the leaderboard, 100 at a time, A to Z within a shared place. same: someone else shares this place
create or replace function public.mx_leaders(p_skip integer default 0) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('total', (select count(*) from public.ach_count), 'list', coalesce((select json_agg(json_build_object('place', x.place, 'same', x.same, 'n', x.n, 'name', x.name,
      'pic', coalesce((select q.pic from public.pictures q where q.player = x.id), ''), 'flair', public.mx_flair(x.id)) order by x.place, x.key, x.id)
    from (select p.id, p.name, p.key, c.n, rank() over (order by c.n desc) as place, count(*) over (partition by c.n) > 1 as same from public.ach_count c join public.players p on p.id = c.player
      order by c.n desc, p.key, p.id offset greatest(coalesce(p_skip, 0), 0) limit 100) x), '[]'::json)) $$;
revoke execute on function public.mx_enchants(), public.mx_about(uuid), public.mx_ench(uuid), public.mx_stats(uuid), public.mx_ach_rank(text), public.mx_ach(uuid), public.mx_set_ach(boolean,text[]), public.mx_find(text), public.mx_count_ach(), public.mx_leaders(integer), public.mx_page(text), public.mx_my_page(), public.mx_set_page(text,text[],text[]) from public, anon, authenticated;
grant execute on function public.mx_page(text), public.mx_find(text), public.mx_leaders(integer) to anon, authenticated;
grant execute on function public.mx_my_page(), public.mx_set_ach(boolean,text[]), public.mx_set_page(text,text[],text[]) to authenticated;
