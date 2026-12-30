-- Mystix site: the live chat and the ages, as they were on the server before Version 1.36 (copied from the database on 30 December 2026).
-- social.sql changes some of it. To go back to how the chat worked before 1.36, run the functions in this file again.
create table if not exists public.chat_people (player uuid primary key references public.players(id) on delete cascade, dob date not null, banned boolean not null default false,
  at timestamptz not null default now(), banned_until timestamptz, banned_by text, muted_until timestamptz);
create table if not exists public.chat (id bigint generated always as identity primary key, game text not null check (game = 'witches-and-wizards'), player uuid not null references public.players(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300), at timestamptz not null default now(), flair text not null default '');
create index if not exists chat_game on public.chat (game, id); create index if not exists chat_player on public.chat (player, id);
create table if not exists public.chat_blocks (player uuid not null references public.players(id) on delete cascade, blocked uuid not null references public.players(id) on delete cascade, primary key (player, blocked));
create index if not exists chat_blocks_blocked on public.chat_blocks (blocked);
create table if not exists public.chat_reports (message bigint not null, reporter uuid not null references public.players(id) on delete cascade, author uuid not null references public.players(id) on delete cascade,
  author_name text not null, body text not null, at timestamptz not null default now(), primary key (message, reporter));
create index if not exists chat_reports_author on public.chat_reports (author); create index if not exists chat_reports_reporter on public.chat_reports (reporter);
create table if not exists public.chat_words (word text primary key check (word ~ '^[a-z]+( [a-z]+)*$'));   -- the blocked words themselves are only in the database
alter table public.chat_people enable row level security; alter table public.chat enable row level security; alter table public.chat_blocks enable row level security;
alter table public.chat_reports enable row level security; alter table public.chat_words enable row level security;
revoke all on public.chat_people, public.chat, public.chat_blocks, public.chat_reports, public.chat_words from anon, authenticated;

-- mx_team(uuid), which says who is on the Mystix team, is only in the database. Don't bring back an older copy of it.
create or replace function public.mx_adult(p_player uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select dob <= (current_date - interval '18 years')::date from public.chat_people where player = p_player $$;
create or replace function public.mx_played(p_player uuid) returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select case when t.v ~ '^[0-9]{1,9}(\.[0-9]+)?$' then floor(t.v::numeric)::integer end
    from (select s.data::json #>> '{stats,n,open}' as v from public.saves s where s.id = p_player) t), 0) $$;
create or replace function public.mx_rude(p_text text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_words w,
    (select translate(l, '4@831!|0$57', 'aabeiiiosst') as t from (select lower(normalize(p_text, NFKC)) as l) y
      union all select translate(l, '4@8310$57', 'aabeiosst') from (select lower(normalize(p_text, NFKC)) as l) y
      union all select lower(normalize(p_text, NFKC))) x
    where x.t ~ ('(^|[^a-z])(' || replace(regexp_replace(w.word, '([a-z])', '\1+', 'g'), ' ', '[^a-z]+') || '(s|es|d|ed|r|er|ers|ing|in|head|heads)?|'
      || regexp_replace(replace(w.word, ' ', ''), '([a-z])(?=[a-z])', '\1[^a-z]+', 'g') || ')($|[^a-z])')) $$;
create or replace function public.mx_age(p_dob date) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if p_dob is null or p_dob < date '1900-01-01' or p_dob > current_date then return 'bad'; end if;
  insert into public.chat_people(player, dob) values (me, p_dob) on conflict (player) do nothing;
  return case when public.mx_adult(me) then 'adult' else 'minor' end;
end $$;
drop function if exists public.mx_chat(text, bigint, bigint);   -- the one from social.sql
create or replace function public.mx_chat(p_game text, p_after bigint) returns json language sql stable security definer set search_path = '' as $$
  select case when public.mx_adult(p.id) is null then json_build_object('state', 'age') when not public.mx_adult(p.id) then json_build_object('state', 'minor') else
    json_build_object('state', 'ok', 'admin', public.mx_team(p.id), 'blocked', (select count(*) from public.chat_blocks where player = p.id),
      'list', coalesce((select json_agg(json_build_object('id', x.id, 'name', x.name, 'body', x.body, 'at', x.at, 'mine', x.mine, 'flair', x.flair, 'ban', x.ban, 'mute', x.mute) order by x.id)
        from (select c.id, a.name, c.body, c.at, btrim(public.mx_top(c.player) || ' ' || c.flair) as flair, c.player = p.id as mine,
          -- only the Mystix team sees this: team, none, always, or when a temporary ban ends
          case when not public.mx_team(p.id) then null when public.mx_team(c.player) then 'team' else (select case when h.banned then 'always' when h.banned_until > now() then to_json(h.banned_until) #>> '{}' end from public.chat_people h where h.player = c.player) end as ban,
          case when public.mx_team(p.id) then (select h.muted_until from public.chat_people h where h.player = c.player and h.muted_until > now()) end as mute
          from public.chat c join public.players a on a.id = c.player
          where c.game = p_game and c.id > coalesce(p_after, 0) and c.at > now() - interval '28 days' and not exists (select 1 from public.chat_blocks b where b.player = p.id and b.blocked = c.player)
          order by c.id desc limit 50) x), '[]'::json)) end
  from public.players p where p.id = auth.uid() $$;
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
  delete from public.chat where at < now() - interval '28 days';
  insert into public.chat(game, player, body, at, flair) values (p_game, me, b, clock_timestamp(), public.mx_worn(me));
  return 'ok';
end $$;
create or replace function public.mx_flag(p_id bigint, p_what text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m public.chat;
begin
  if public.mx_adult(me) is not true then raise exception 'not allowed'; end if;
  if p_what = 'unblock' then delete from public.chat_blocks where player = me; return 'ok'; end if;
  select * into m from public.chat where id = p_id;
  if m.id is null or m.player = me then return 'gone'; end if;
  if p_what = 'report' then
    insert into public.chat_reports(message, reporter, author, author_name, body) select m.id, me, m.player, p.name, m.body from public.players p where p.id = m.player on conflict do nothing;
  elsif p_what = 'block' then insert into public.chat_blocks(player, blocked) values (me, m.player) on conflict do nothing;
  else return 'bad'; end if;
  return 'ok';
end $$;
create or replace function public.mx_mute(p_id bigint, p_minutes integer) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); who uuid;
begin
  if me is null or not public.mx_team(me) then raise exception 'not allowed'; end if;
  if p_minutes is null or p_minutes not in (0, 5, 15, 60) then return 'bad'; end if;
  select player into who from public.chat where id = p_id;
  if who is null then return 'gone'; end if;
  if public.mx_team(who) then return 'team'; end if;
  update public.chat_people set muted_until = case when p_minutes > 0 then now() + make_interval(mins => p_minutes) end where player = who;
  return case when found then 'ok' else 'gone' end;
end $$;
create or replace function public.mx_ban(p_id bigint, p_hours integer) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); who uuid;
begin
  if me is null or not public.mx_team(me) then raise exception 'not allowed'; end if;
  if p_hours is null or p_hours not in (-1, 0, 1, 24, 168) then return 'bad'; end if;
  select player into who from public.chat where id = p_id;
  if who is null then return 'gone'; end if;
  if public.mx_team(who) then return 'team'; end if;
  update public.chat_people set banned = p_hours = -1, banned_until = case when p_hours > 0 then now() + make_interval(hours => p_hours) end,
    banned_by = case when p_hours <> 0 then (select name from public.players where id = me) end where player = who;
  return case when found then 'ok' else 'gone' end;
end $$;
revoke execute on function public.mx_adult(uuid), public.mx_played(uuid), public.mx_rude(text), public.mx_age(date), public.mx_chat(text,bigint), public.mx_say(text,text), public.mx_flag(bigint,text), public.mx_mute(bigint,integer), public.mx_ban(bigint,integer) from public, anon, authenticated;
grant execute on function public.mx_age(date), public.mx_chat(text,bigint), public.mx_say(text,text), public.mx_flag(bigint,text), public.mx_mute(bigint,integer), public.mx_ban(bigint,integer) to authenticated;
