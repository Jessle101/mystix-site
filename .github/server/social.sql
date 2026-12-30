-- Mystix site and game, Version 1.36: date of birth at sign-up, friends, friendly battles, direct messages, moderators, and the chat's new rules.
-- Run after names.sql and chat.sql. Running it again is safe. It deletes nothing, and replaces some functions of chat.sql and setup.sql.
-- All tables are closed. The functions at the end that are granted to `authenticated` are the only way in, and every rule is checked in them.
create table if not exists public.mods (player uuid primary key references public.players(id) on delete cascade, by_name text, at timestamptz not null default now());
create table if not exists public.friends (player uuid not null references public.players(id) on delete cascade, friend uuid not null references public.players(id) on delete cascade,
  fav boolean not null default false, at timestamptz not null default now(), primary key (player, friend), check (player <> friend));   -- two rows for every friendship, one for each side
create index if not exists friends_friend on public.friends (friend);
create table if not exists public.friend_asks (sender uuid not null references public.players(id) on delete cascade, target uuid not null references public.players(id) on delete cascade,
  at timestamptz not null default now(), primary key (sender, target), check (sender <> target));
create index if not exists friend_asks_target on public.friend_asks (target);
-- an invite to a friendly battle: the code of the sender's lobby. It counts for 5 minutes. A row stays after its answer, for the limit of one a minute
create table if not exists public.battles (sender uuid not null references public.players(id) on delete cascade, target uuid not null references public.players(id) on delete cascade,
  code text not null check (code ~ '^[0-9]{4}$'), at timestamptz not null default now(), done boolean not null default false, primary key (sender, target));
create index if not exists battles_target on public.battles (target);
-- who has the game open, and their private lobby if they host one. Only friends ever see it
create table if not exists public.around (player uuid primary key references public.players(id) on delete cascade, at timestamptz not null default now(), lobby jsonb);
create table if not exists public.dms (id bigint generated always as identity primary key, sender uuid not null references public.players(id) on delete cascade, target uuid not null references public.players(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300), at timestamptz not null default now(), read boolean not null default false);
create index if not exists dms_pair on public.dms (least(sender, target), greatest(sender, target), id); create index if not exists dms_sender on public.dms (sender, id); create index if not exists dms_target on public.dms (target) where not read;
create table if not exists public.dm_reports (message bigint not null, reporter uuid not null references public.players(id) on delete cascade, author uuid not null references public.players(id) on delete cascade,
  author_name text not null, body text not null, at timestamptz not null default now(), primary key (message, reporter));
create index if not exists dm_reports_author on public.dm_reports (author); create index if not exists dm_reports_reporter on public.dm_reports (reporter);
-- for the admin page: reports that were handled, the team's own chat, and the log. Nobody can change the log: it has no function for that
alter table public.chat_reports add column if not exists no bigint generated always as identity; alter table public.chat_reports add column if not exists done boolean not null default false;
alter table public.dm_reports add column if not exists no bigint generated always as identity; alter table public.dm_reports add column if not exists done boolean not null default false;
create table if not exists public.admin_chat (id bigint generated always as identity primary key, player uuid not null references public.players(id) on delete cascade, body text not null check (char_length(body) between 1 and 1000), at timestamptz not null default now());
create index if not exists admin_chat_player on public.admin_chat (player);
-- how often someone did something lately (mx_limit), and values that both pages read. captcha: the public site key of Cloudflare Turnstile. Empty means no check
create table if not exists public.limits (player uuid not null references public.players(id) on delete cascade, what text not null, at timestamptz not null default clock_timestamp());
create index if not exists limits_player on public.limits (player, what, at);
create table if not exists public.settings (key text primary key, value text not null default ''); insert into public.settings(key) values ('captcha') on conflict do nothing;
create table if not exists public.admin_log (id bigint generated always as identity primary key, at timestamptz not null default now(), what text not null, name text not null, by_name text, note text);
do $$ declare t text; begin foreach t in array array['limits','settings','admin_chat','admin_log','mods','friends','friend_asks','battles','around','dms','dm_reports'] loop
  execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon, authenticated', t); end loop; end $$;

-- ---------- dates of birth ----------
-- 4 to 125 years old. The game and the website ask again for 3 or younger, and for 100 or older
create or replace function public.mx_born_ok(p_dob date) returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_dob <= (current_date - interval '4 years')::date and p_dob > (current_date - interval '126 years')::date, false) $$;
-- for an account from before 1.36. It can be given once
create or replace function public.mx_age(p_dob date) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if not public.mx_born_ok(p_dob) then return 'bad'; end if;
  insert into public.chat_people(player, dob) values (me, p_dob) on conflict (player) do nothing;
  return case when public.mx_adult(me) then 'adult' else 'minor' end;
end $$;
-- a new account brings its date of birth. One without it (an old page that was still open) has to give it before any chat or message
create or replace function public.ww_new_player() returns trigger language plpgsql security definer set search_path = '' as $$
declare n text := public.ww_clean(new.raw_user_meta_data->>'username'); b text := new.raw_user_meta_data->>'dob'; d date;
begin
  if not public.ww_name_ok(n) then raise exception 'bad username'; end if;
  if b is not null then
    begin d := case when b ~ '^\d{4}-\d{2}-\d{2}$' then b::date end; exception when others then d := null; end;
    if not public.mx_born_ok(d) then raise exception 'bad date of birth'; end if;
  end if;
  insert into public.players(id, name, key) values (new.id, n, lower(n));
  if d is not null then insert into public.chat_people(player, dob) values (new.id, d); end if;
  return new;
end $$;
-- right after the code: someone else had begun a sign-up with this email, so the name and the date of birth become yours
drop function if exists public.ww_claim(text);
create or replace function public.ww_claim(p_name text, p_dob date default null) returns text language plpgsql security definer set search_path = '' as $$
declare n text := public.ww_clean(p_name);
begin
  if not public.ww_name_ok(n) then return 'bad'; end if;
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at > now() - interval '15 minutes') then return 'late'; end if;
  update public.players set name = n, key = lower(n) where id = auth.uid();
  if public.mx_born_ok(p_dob) then insert into public.chat_people as c (player, dob) values (auth.uid(), p_dob) on conflict (player) do update set dob = excluded.dob; end if;
  return 'ok';
exception when unique_violation then return 'taken';
end $$;

-- ---------- who may do what ----------
create or replace function public.mx_mod(p_player uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.mx_team(p_player) or exists (select 1 from public.mods m where m.player = p_player) $$;
-- direct messages: 18 or over, and not banned for good. A mute or a temporary ban does not matter here
create or replace function public.mx_dm_ok(p_player uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.mx_adult(p_player), false) and not coalesce((select c.banned from public.chat_people c where c.player = p_player), false) $$;
create or replace function public.mx_dm_pair(p_a uuid, p_b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.mx_dm_ok(p_a) and public.mx_dm_ok(p_b) and exists (select 1 from public.friends f where f.player = p_a and f.friend = p_b)
    and not exists (select 1 from public.chat_blocks b where (b.player = p_a and b.blocked = p_b) or (b.player = p_b and b.blocked = p_a)) $$;
-- the global chat for one player: age (no date of birth yet), minor, banned or ok
create or replace function public.mx_chat_state(p_player uuid) returns json language sql stable security definer set search_path = '' as $$
  select case when c.dob is null then json_build_object('state', 'age') when not public.mx_adult(p.id) then json_build_object('state', 'minor')
    when c.banned then json_build_object('state', 'banned') when c.banned_until > now() then json_build_object('state', 'banned', 'until', c.banned_until)
    else json_build_object('state', 'ok', 'mute', case when c.muted_until > now() then c.muted_until end) end
  from public.players p left join public.chat_people c on c.player = p.id where p.id = p_player $$;

-- at most p_max times in p_secs seconds. Answers false when it is too often
create or replace function public.mx_limit(p_what text, p_max integer, p_secs integer) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  perform pg_advisory_xact_lock(hashtext('mx_limit' || me::text || p_what)); delete from public.limits where player = me and what = p_what and at < clock_timestamp() - p_secs * interval '1 second';
  if (select count(*) from public.limits where player = me and what = p_what) >= p_max then return false; end if;
  insert into public.limits(player, what) values (me, p_what); return true;
end $$;
create or replace function public.mx_captcha() returns text language sql stable security definer set search_path = '' as $$ select coalesce((select value from public.settings where key = 'captcha'), '') $$;
create or replace function public.mx_flag(p_id bigint, p_what text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m public.chat;
begin
  if public.mx_adult(me) is not true then raise exception 'not allowed'; end if;
  if p_what = 'unblock' then delete from public.chat_blocks where player = me; return 'ok'; end if;
  select * into m from public.chat where id = p_id;
  if m.id is null or m.player = me then return 'gone'; end if;
  if p_what = 'report' then
    if not public.mx_limit('report', 10, 600) then return 'wait'; end if;
    insert into public.chat_reports(message, reporter, author, author_name, body) select m.id, me, m.player, p.name, m.body from public.players p where p.id = m.player on conflict do nothing;
  elsif p_what = 'block' then insert into public.chat_blocks(player, blocked) values (me, m.player) on conflict do nothing;
  else return 'bad'; end if;
  return 'ok';
end $$;

-- ---------- the global chat: the same one in the game and on the website ----------
drop function if exists public.mx_chat(text, bigint);
create or replace function public.mx_chat(p_game text, p_after bigint, p_before bigint default null) returns json language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); s json := public.mx_chat_state(me); boss boolean; team boolean; l json;
begin
  if s is null or s ->> 'state' <> 'ok' then return s; end if;
  team := public.mx_team(me); boss := public.mx_mod(me);
  select coalesce(json_agg(json_build_object('id', x.id, 'name', x.name, 'ink', x.ink, 'body', x.body, 'at', x.at, 'mine', x.mine, 'flair', x.flair, 'ban', x.ban, 'mute', x.mute, 'mod', x.mod) order by x.id), '[]'::json) into l
    from (select c.id, a.name, public.mx_ink(a.id) as ink, c.body, c.at, btrim(public.mx_top(c.player) || ' ' || c.flair) as flair, c.player = me as mine,
      -- only moderators see this: team (nothing can be done), always, or when a temporary ban ends
      case when not boss then null when public.mx_team(c.player) or (not team and public.mx_mod(c.player)) then 'team' else (select case when h.banned then 'always' when h.banned_until > now() then to_json(h.banned_until) #>> '{}' end from public.chat_people h where h.player = c.player) end as ban,
      case when boss then (select h.muted_until from public.chat_people h where h.player = c.player and h.muted_until > now()) end as mute,
      case when team then exists (select 1 from public.mods m where m.player = c.player) end as mod
      from public.chat c join public.players a on a.id = c.player
      where c.game = p_game and c.id > coalesce(p_after, 0) and (p_before is null or c.id < p_before) and not exists (select 1 from public.chat_blocks b where b.player = me and b.blocked = c.player)
      order by c.id desc limit 50) x;
  return json_build_object('state', 'ok', 'mute', s -> 'mute', 'admin', boss, 'team', team, 'blocked', (select count(*) from public.chat_blocks where player = me), 'list', l);
end $$;
-- the newest 1000 messages are kept, however old they are
create or replace function public.mx_say(p_game text, p_body text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); b text := btrim(regexp_replace(normalize(coalesce(p_body, ''), NFC), '\s+', ' ', 'g')); u timestamptz;
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if public.mx_adult(me) is not true then return 'age'; end if;
  if (select banned from public.chat_people where player = me) then return 'banned'; end if;
  select banned_until into u from public.chat_people where player = me;
  if u > now() then return 'until ' || (to_json(u) #>> '{}'); end if;
  select muted_until into u from public.chat_people where player = me;
  if u > now() then return 'muted ' || (to_json(u) #>> '{}'); end if;
  if char_length(b) not between 1 and 300 then return 'bad'; end if;
  if public.mx_played(me) < 900 and not public.mx_team(me) then return 'early'; end if;
  if public.mx_rude(b) then return 'rude'; end if;
  perform pg_advisory_xact_lock(hashtext('mx_chat'));   -- one at a time, so that nobody's screen skips a message
  if exists (select 1 from public.chat where player = me and at > clock_timestamp() - interval '3 seconds') then return 'slow'; end if;
  if not public.mx_limit('say', 15, 60) then return 'slow'; end if;
  insert into public.chat(game, player, body, at, flair) values (p_game, me, b, clock_timestamp(), public.mx_worn(me));
  delete from public.chat where game = p_game and id <= (select c.id from public.chat c where c.game = p_game order by c.id desc offset 1000 limit 1);
  return 'ok';
end $$;
-- moderators: mute or ban the writer of a message for any time in seconds. 0 lifts it, and -1 is a ban for good
create or replace function public.mx_hush(p_id bigint, p_what text, p_secs bigint) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); who uuid; till timestamptz;
begin
  if me is null or not public.mx_mod(me) then raise exception 'not allowed'; end if;
  if p_secs is null or p_what is null or p_what not in ('mute', 'ban') or p_secs < -1 or p_secs > 315360000 or (p_secs = -1 and p_what = 'mute') then return 'bad'; end if;
  select player into who from public.chat where id = p_id;
  if who is null then return 'gone'; end if;
  if public.mx_team(who) or (public.mx_mod(who) and not public.mx_team(me)) then return 'team'; end if;
  if p_secs > 0 then till := now() + p_secs * interval '1 second'; end if;
  if p_what = 'mute' then update public.chat_people set muted_until = till where player = who;
  else update public.chat_people set banned = p_secs = -1, banned_until = till, banned_by = case when p_secs <> 0 then (select name from public.players where id = me) end where player = who; end if;
  if not found then return 'gone'; end if;
  insert into public.admin_log(what, name, by_name, note) values (case when p_secs = 0 then 'un' else '' end || p_what, (select name from public.players where id = who), (select name from public.players where id = me), nullif(p_secs, 0)::text);
  return 'ok';
end $$;
-- the older ones, which could only use a few fixed times
drop function if exists public.mx_mute(bigint, integer); drop function if exists public.mx_ban(bigint, integer);
-- only the Mystix team makes someone a moderator, or takes it away
create or replace function public.mx_set_mod(p_name text, p_on boolean) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); who uuid;
begin
  if me is null or not public.mx_team(me) then raise exception 'not allowed'; end if;
  select id into who from public.players where key = lower(p_name); if who is null then return 'gone'; end if;
  if p_on then insert into public.mods(player, by_name) values (who, (select name from public.players where id = me)) on conflict do nothing; else delete from public.mods where player = who; end if;
  if found then insert into public.admin_log(what, name, by_name) values (case when p_on then 'mod' else 'unmod' end, (select name from public.players where id = who), (select name from public.players where id = me)); end if;
  return 'ok';
end $$;

-- ---------- friends ----------
create or replace function public.mx_friends() returns json language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); mine boolean := public.mx_dm_ok(me);
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  return json_build_object('dm', mine, 'age', exists (select 1 from public.chat_people where player = me), 'blocked', (select count(*) from public.chat_blocks where player = me),
    'list', coalesce((select json_agg(json_build_object('name', p.name, 'ink', public.mx_ink(p.id), 'pic', coalesce((select x.pic from public.pictures x where x.player = p.id), ''), 'flair', public.mx_flair(p.id), 'fav', f.fav, 'at', f.at,
        'medals', coalesce((select m.n from public.medals m where m.player = p.id), 0), 'ach', coalesce((select a.n from public.ach_count a where a.player = p.id), 0),
        'on', public.mx_state(p.id) <> '', 'st', public.mx_state(p.id), 'dm', mine and public.mx_dm_pair(me, p.id),
        'unread', case when mine and public.mx_dm_pair(me, p.id) then (select count(*) from public.dms d where d.sender = p.id and d.target = me and not d.read) else 0 end) order by p.key)
      from public.friends f join public.players p on p.id = f.friend where f.player = me), '[]'::json),
    'asks', coalesce((select json_agg(json_build_object('name', p.name, 'ink', public.mx_ink(p.id)) order by a.at) from public.friend_asks a join public.players p on p.id = a.sender where a.target = me), '[]'::json),
    'sent', coalesce((select json_agg(json_build_object('name', p.name, 'ink', public.mx_ink(p.id)) order by a.at) from public.friend_asks a join public.players p on p.id = a.target where a.sender = me), '[]'::json));
end $$;
-- ask, cancel, accept, decline, remove, fav, unfav, block, and unblock (everyone). A player who blocked you is never given away: asking them looks the same
create or replace function public.mx_friend(p_name text, p_what text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); who uuid;
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if p_what = 'unblock' then delete from public.chat_blocks where player = me; return 'ok'; end if;
  select id into who from public.players where key = lower(btrim(normalize(coalesce(p_name, ''), NFC)));
  if who is null then return 'nobody'; end if;
  if who = me then return 'self'; end if;
  if p_what in ('ask', 'accept') then
    perform pg_advisory_xact_lock(hashtext('mx_friend' || least(me, who)::text || greatest(me, who)::text));
    if exists (select 1 from public.friends where player = me and friend = who) then return 'already'; end if;
    if (select count(*) from public.friends where player = me) >= 200 then return 'full'; end if;
    if exists (select 1 from public.friend_asks where sender = who and target = me) then
      if (select count(*) from public.friends where player = who) >= 200 then return 'full'; end if;
      delete from public.friend_asks where (sender = who and target = me) or (sender = me and target = who); delete from public.chat_blocks where player = me and blocked = who;
      insert into public.friends(player, friend) values (me, who), (who, me) on conflict do nothing; return 'friends';
    end if;
    if p_what = 'accept' then return 'gone'; end if;
    if exists (select 1 from public.chat_blocks where player = me and blocked = who) then return 'blocked'; end if;
    if (select count(*) from public.friend_asks where sender = me) >= 50 then return 'many'; end if;
    if not public.mx_limit('ask', 20, 600) then return 'wait'; end if;
    if not exists (select 1 from public.chat_blocks where player = who and blocked = me) then insert into public.friend_asks(sender, target) values (me, who) on conflict do nothing; end if;
  elsif p_what = 'cancel' then delete from public.friend_asks where sender = me and target = who;
  elsif p_what = 'decline' then delete from public.friend_asks where sender = who and target = me;
  elsif p_what in ('fav', 'unfav') then update public.friends set fav = p_what = 'fav' where player = me and friend = who; if not found then return 'gone'; end if;
  elsif p_what in ('remove', 'block') then
    delete from public.friends where (player = me and friend = who) or (player = who and friend = me);
    delete from public.battles where (sender = me and target = who) or (sender = who and target = me);
    if p_what = 'block' then delete from public.friend_asks where (sender = me and target = who) or (sender = who and target = me); insert into public.chat_blocks(player, blocked) values (me, who) on conflict do nothing; end if;
  else return 'bad'; end if;
  return 'ok';
end $$;
-- a friendly battle: one invite a minute for each player, whoever it goes to. Answers 'slow <seconds>' when it is too early
create or replace function public.mx_battle(p_name text, p_code text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); who uuid; t timestamptz;
begin
  if me is null then raise exception 'not logged in'; end if;
  if p_code is null or p_code !~ '^[0-9]{4}$' then return 'bad'; end if;
  select f.friend into who from public.friends f join public.players p on p.id = f.friend where f.player = me and p.key = lower(p_name); if who is null then return 'gone'; end if;
  perform pg_advisory_xact_lock(hashtext('mx_battle' || me::text));
  select max(at) into t from public.battles where sender = me;
  if t > clock_timestamp() - interval '1 minute' then return 'slow ' || ceil(extract(epoch from t + interval '1 minute' - clock_timestamp()))::int; end if;
  insert into public.battles as b (sender, target, code, at) values (me, who, p_code, clock_timestamp()) on conflict (sender, target) do update set code = excluded.code, at = excluded.at, done = false;
  return 'ok';
end $$;
create or replace function public.mx_battle_done(p_name text) returns void language sql security definer set search_path = '' as $$
  update public.battles set done = true where target = auth.uid() and sender = (select id from public.players where key = lower(p_name)) $$;
-- every open game calls this about four times a minute: it says you are here, and answers with everything that is new. p_lobby is the private lobby you host.
-- The website calls it with p_here false
create or replace function public.mx_ping(p_lobby jsonb default null, p_here boolean default true) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); l jsonb := null; ok boolean;
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if jsonb_typeof(p_lobby) = 'object' and p_lobby ->> 'c' ~ '^[0-9]{4}$' and octet_length(p_lobby::text) < 400 then l := p_lobby; end if;
  if p_here then insert into public.around as a (player, at, lobby) values (me, now(), l) on conflict (player) do update set at = excluded.at, lobby = excluded.lobby; end if;
  ok := public.mx_dm_ok(me);
  return json_build_object('chat', public.mx_chat_state(me), 'dm', ok, 'asks', (select count(*) from public.friend_asks where target = me),
    'unread', case when ok then (select count(*) from public.dms d where d.target = me and not d.read and public.mx_dm_pair(me, d.sender)) else 0 end,
    'battles', coalesce((select json_agg(json_build_object('name', p.name, 'ink', public.mx_ink(p.id), 'code', b.code) order by b.at) from public.battles b join public.players p on p.id = b.sender
      join public.friends f on f.player = me and f.friend = b.sender where b.target = me and not b.done and b.at > now() - interval '5 minutes'), '[]'::json),
    'lobbies', coalesce((select json_agg(json_build_object('name', p.name, 'ink', public.mx_ink(p.id), 'l', o.lobby) order by p.key) from public.around o join public.friends f on f.player = me and f.friend = o.player
      join public.players p on p.id = o.player where o.lobby is not null and o.at > now() - interval '50 seconds' and not exists (select 1 from public.hidden h where h.player = o.player)), '[]'::json));
end $$;

-- ---------- direct messages: between friends, both 18 or over ----------
create or replace function public.mx_dms(p_name text, p_after bigint default 0, p_before bigint default null) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); who uuid; l json;
begin
  if me is null then raise exception 'not logged in'; end if;
  select id into who from public.players where key = lower(p_name);
  if who is null or not public.mx_dm_pair(me, who) then return json_build_object('state', 'no'); end if;
  select coalesce(json_agg(json_build_object('id', x.id, 'body', x.body, 'at', x.at, 'mine', x.sender = me) order by x.id), '[]'::json) into l
    from (select d.* from public.dms d where least(d.sender, d.target) = least(me, who) and greatest(d.sender, d.target) = greatest(me, who) and d.id > coalesce(p_after, 0) and (p_before is null or d.id < p_before) order by d.id desc limit 50) x;
  update public.dms set read = true where target = me and sender = who and not read;
  return json_build_object('state', 'ok', 'list', l);
end $$;
create or replace function public.mx_dm(p_name text, p_body text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); who uuid; b text := btrim(regexp_replace(normalize(coalesce(p_body, ''), NFC), '\s+', ' ', 'g'));
begin
  if me is null then raise exception 'not logged in'; end if;
  select id into who from public.players where key = lower(p_name);
  if who is null or not public.mx_dm_pair(me, who) then return 'no'; end if;
  if char_length(b) not between 1 and 300 then return 'bad'; end if;
  if public.mx_rude(b) then return 'rude'; end if;
  perform pg_advisory_xact_lock(hashtext('mx_dm' || least(me, who)::text || greatest(me, who)::text));
  if exists (select 1 from public.dms where sender = me and at > clock_timestamp() - interval '1 second') then return 'slow'; end if;
  if not public.mx_limit('dm', 30, 60) then return 'slow'; end if;
  insert into public.dms(sender, target, body, at) values (me, who, b, clock_timestamp());
  return 'ok';
end $$;
create or replace function public.mx_dm_report(p_id bigint) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not logged in'; end if;
  if not public.mx_limit('report', 10, 600) then return 'wait'; end if;
  insert into public.dm_reports(message, reporter, author, author_name, body) select d.id, me, d.sender, p.name, d.body from public.dms d join public.players p on p.id = d.sender where d.id = p_id and d.target = me on conflict do nothing;
  return case when exists (select 1 from public.dm_reports where message = p_id and reporter = me) then 'ok' else 'gone' end;
end $$;

-- ---------- the admin page of the website: only for the Mystix team, and only to look at. No dates of birth, no private messages ----------
create or replace function public.mx_admin(p_text text default '', p_skip integer default 0) returns json language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); t text := lower(btrim(coalesce(p_text, ''))); l json; n bigint;
begin
  if me is null or not public.mx_team(me) then raise exception 'not allowed'; end if;
  select count(*) into n from public.players p join auth.users u on u.id = p.id where t = '' or position(t in p.key) > 0 or position(t in lower(u.email)) > 0;
  select coalesce(json_agg(x order by x.joined desc, x.name), '[]'::json) into l from (select p.name, u.email, u.created_at as joined, case when exists (select 1 from public.hidden h where h.player = p.id) then u.last_sign_in_at else greatest(u.last_sign_in_at, s.at, o.at) end as seen, public.mx_played(p.id) as played,
      case when public.mx_team(p.id) then 'team' when exists (select 1 from public.mods m where m.player = p.id) then 'mod' else '' end as role,
      case when c.banned then 'always' when c.banned_until > now() then to_json(c.banned_until) #>> '{}' end as ban, case when c.muted_until > now() then c.muted_until end as mute
    from public.players p join auth.users u on u.id = p.id left join public.saves s on s.id = p.id left join public.around o on o.player = p.id left join public.chat_people c on c.player = p.id
    where t = '' or position(t in p.key) > 0 or position(t in lower(u.email)) > 0 order by u.created_at desc, p.name offset greatest(coalesce(p_skip, 0), 0) limit 50) x;
  return json_build_object('found', n, 'list', l, 'totals', json_build_array(
    json_build_array('Players', (select count(*) from public.players)), json_build_array('New in 7 days', (select count(*) from public.players p join auth.users u on u.id = p.id where u.created_at > now() - interval '7 days')),
    json_build_array('In the game now', (select count(*) from public.around o where o.at > now() - interval '50 seconds' and not exists (select 1 from public.hidden h where h.player = o.player))), json_build_array('Played in 24 hours', (select count(*) from public.saves where at > now() - interval '1 day')),
    json_build_array('Played in 7 days', (select count(*) from public.saves where at > now() - interval '7 days')), json_build_array('Hours played', (select coalesce(sum(public.mx_played(id)), 0) / 3600 from public.players)),
    json_build_array('Friendships', (select count(*) / 2 from public.friends)), json_build_array('Global Chat messages', (select count(*) from public.chat)),
    json_build_array('Reports to handle', (select count(*) from public.chat_reports where not done) + (select count(*) from public.dm_reports where not done)), json_build_array('Muted or banned', (select count(*) from public.chat_people where banned or banned_until > now() or muted_until > now())),
    json_build_array('Reviews', (select count(*) from public.reviews)), json_build_array('Contact messages to answer', (select count(*) from public.messages where not done))));
end $$;

-- new accounts and new reports write themselves into the log
create or replace function public.mx_logs() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'players' then insert into public.admin_log(what, name) values ('new', new.name);
  elsif tg_table_name = 'messages' then insert into public.admin_log(what, name, by_name, note) values ('contact', new.name, null, new.topic);
  else insert into public.admin_log(what, name, by_name, note) values ('report', new.author_name, (select name from public.players where id = new.reporter), case tg_table_name when 'dm_reports' then 'Direct message' else 'Global Chat' end); end if;
  return null;
end $$;
do $$ declare t text; begin foreach t in array array['players','messages','chat_reports','dm_reports'] loop execute format('drop trigger if exists mx_logs on public.%I', t); execute format('create trigger mx_logs after insert on public.%I for each row execute function public.mx_logs()', t); end loop; end $$;
create or replace function public.mx_admin_log(p_before bigint default null) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.mx_team(auth.uid()) then raise exception 'not allowed'; end if;
  return (select coalesce(json_agg(x order by x.id desc), '[]'::json) from (select * from public.admin_log l where p_before is null or l.id < p_before order by l.id desc limit 50) x);
end $$;
-- every report in one list: Global Chat, direct messages (only the message that was reported) and the contact form. The ones to handle first
create or replace function public.mx_admin_reports(p_done boolean default false) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.mx_team(auth.uid()) then raise exception 'not allowed'; end if;
  return (select coalesce(json_agg(x order by x.at desc), '[]'::json) from (select * from (
      select 'chat' as kind, r.no, r.at, r.done, (select p.name from public.players p where p.id = r.reporter) as by_name, null::text as email, r.author_name as about, null::text as topic, r.body from public.chat_reports r
      union all select 'dm', r.no, r.at, r.done, (select p.name from public.players p where p.id = r.reporter), null, r.author_name, null, r.body from public.dm_reports r
      union all select 'contact', m.id, m.at, m.done, coalesce((select p.name from public.players p where p.id = m.player), m.name), m.email, null, m.topic, m.body from public.messages m) a
    where a.done = p_done order by a.at desc limit 100) x);
end $$;
create or replace function public.mx_admin_done(p_kind text, p_no bigint, p_done boolean) returns text language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.mx_team(auth.uid()) then raise exception 'not allowed'; end if;
  if p_kind = 'chat' then update public.chat_reports set done = p_done where no = p_no; elsif p_kind = 'dm' then update public.dm_reports set done = p_done where no = p_no;
  elsif p_kind = 'contact' then update public.messages set done = p_done where id = p_no; else return 'bad'; end if;
  return case when found then 'ok' else 'gone' end;
end $$;
-- the team's own chat
create or replace function public.mx_admin_chat(p_after bigint default 0) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.mx_team(auth.uid()) then raise exception 'not allowed'; end if;
  return (select coalesce(json_agg(x order by x.id), '[]'::json) from (select c.id, p.name, c.body, c.at, c.player = auth.uid() as mine from public.admin_chat c join public.players p on p.id = c.player where c.id > coalesce(p_after, 0) order by c.id desc limit 200) x);
end $$;
create or replace function public.mx_admin_say(p_body text) returns text language plpgsql security definer set search_path = '' as $$
declare b text := btrim(coalesce(p_body, ''));
begin
  if auth.uid() is null or not public.mx_team(auth.uid()) then raise exception 'not allowed'; end if;
  if char_length(b) not between 1 and 1000 then return 'bad'; end if;
  perform pg_advisory_xact_lock(hashtext('mx_admin_chat')); insert into public.admin_chat(player, body) values (auth.uid(), b); return 'ok';
end $$;

revoke execute on function public.mx_limit(text,integer,integer), public.mx_captcha(), public.mx_flag(bigint,text), public.mx_logs(), public.mx_admin_log(bigint), public.mx_admin_reports(boolean), public.mx_admin_done(text,bigint,boolean), public.mx_admin_chat(bigint), public.mx_admin_say(text), public.mx_admin(text,integer), public.mx_born_ok(date), public.mx_age(date), public.ww_new_player(), public.ww_claim(text,date), public.mx_mod(uuid), public.mx_dm_ok(uuid), public.mx_dm_pair(uuid,uuid), public.mx_chat_state(uuid), public.mx_chat(text,bigint,bigint), public.mx_say(text,text),
  public.mx_hush(bigint,text,bigint), public.mx_set_mod(text,boolean), public.mx_friends(), public.mx_friend(text,text), public.mx_battle(text,text), public.mx_battle_done(text), public.mx_ping(jsonb,boolean), public.mx_dms(text,bigint,bigint), public.mx_dm(text,text), public.mx_dm_report(bigint) from public, anon, authenticated;
grant execute on function public.mx_captcha() to anon, authenticated;
grant execute on function public.mx_flag(bigint,text), public.mx_admin_log(bigint), public.mx_admin_reports(boolean), public.mx_admin_done(text,bigint,boolean), public.mx_admin_chat(bigint), public.mx_admin_say(text), public.mx_admin(text,integer), public.mx_age(date), public.ww_claim(text,date), public.mx_chat(text,bigint,bigint), public.mx_say(text,text), public.mx_hush(bigint,text,bigint), public.mx_set_mod(text,boolean), public.mx_friends(), public.mx_friend(text,text),
  public.mx_battle(text,text), public.mx_battle_done(text), public.mx_ping(jsonb,boolean), public.mx_dms(text,bigint,bigint), public.mx_dm(text,text), public.mx_dm_report(bigint) to authenticated;
