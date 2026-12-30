-- Mystix site and game: who is online, and one game log-in and one website log-in for each account. Run after social.sql and accounts/setup.sql of the game. Running it again is safe.
-- seats: the log-in (session_id in the token) that holds each account's place, one for the game and one for the website. at = last heard from, active = last touched by the player.
-- lent: the game inside mystix.games uses the website's log-in, so taking its place must not log the website out.
create table if not exists public.seats (player uuid not null references public.players(id) on delete cascade, kind text not null check (kind in ('site','game')), key uuid not null, lent boolean not null default false,
  at timestamptz not null default now(), active timestamptz not null default now(), primary key (player, kind));
alter table public.seats add column if not exists what text;   -- what the game is showing
create table if not exists public.hidden (player uuid primary key references public.players(id) on delete cascade);
alter table public.hidden add column if not exists at timestamptz not null default now();   -- always appear invisible
alter table public.seats enable row level security; alter table public.hidden enable row level security;
revoke all on public.seats, public.hidden from anon, authenticated;

-- on = an active session, idle = an active session but nothing touched for an hour, '' = no active session. A hidden player always gives ''
create or replace function public.mx_state(p_player uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.hidden h where h.player = p_player) then '' else coalesce((select case when max(s.active) > now() - interval '1 hour' then 'on' when max(s.active) > now() - interval '1 day' then 'idle' else '' end
    from public.seats s where s.player = p_player and s.at > now() - interval '150 seconds' and exists (select 1 from auth.sessions a where a.id = s.key) having count(*) > 0), '') end $$;
-- for the circles on profile pictures: logged-in players only, up to 100 names
create or replace function public.mx_states(p_names text[]) returns json language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null then coalesce((select json_object_agg(n, coalesce((select public.mx_state(p.id) from public.players p where p.key = lower(n)), '')) from (select distinct x as n from unnest(p_names[1:100]) x where x is not null) q), '{}'::json) end $$;
-- always appear invisible: on, off, or null to only look
create or replace function public.mx_hide(p_on boolean default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if p_on then insert into public.hidden(player) values (me) on conflict do nothing; elsif not p_on then delete from public.hidden where player = me; end if;
  return exists (select 1 from public.hidden where player = me);
end $$;
-- the line under the name on a public profile. A hidden player reads like one who left when they hid. Minutes only, never the times themselves
create or replace function public.mx_ago(p_n bigint, p_unit text) returns text language sql immutable set search_path = '' as $$ select p_n || ' ' || p_unit || case when p_n = 1 then '' else 's' end $$;
create or replace function public.mx_line(p_player uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare t timestamptz; doing text; m bigint; d bigint;
begin
  select h.at into t from public.hidden h where h.player = p_player;
  if t is null then
    select max(s.active), string_agg(case when s.kind = 'site' then 'Browsing Site' else coalesce(s.what, 'Singleplayer') end, ' and ' order by s.kind) into t, doing
      from public.seats s where s.player = p_player and s.at > now() - interval '150 seconds' and exists (select 1 from auth.sessions a where a.id = s.key);
    if t > now() - interval '1 hour' then return 'Online: ' || doing; end if;
    if t > now() - interval '1 day' then m := floor(extract(epoch from now() - t) / 60); return 'Idle For: ' || public.mx_ago(m / 60, 'Hour') || case when m % 60 > 0 then ', ' || public.mx_ago(m % 60, 'Minute') else '' end; end if;
    select coalesce((select max(s.active) from public.seats s where s.player = p_player), greatest(u.last_sign_in_at, u.created_at, (select v.at from public.saves v where v.id = p_player), (select o.at from public.around o where o.player = p_player))) into t from auth.users u where u.id = p_player;
  end if;
  m := greatest(1, floor(extract(epoch from now() - t) / 60)); d := m / 1440;
  return 'Last Online: ' || case when m < 60 then public.mx_ago(m, 'Minute') when d < 1 then public.mx_ago(m / 60, 'Hour') when d < 30 then public.mx_ago(d, 'Day') when d < 365 then public.mx_ago(least(d / 30, 11), 'Month')
    else public.mx_ago(d / 365, 'Year') || case when d % 365 >= 30 then ' & ' || public.mx_ago(least(d % 365 / 30, 11), 'Month') else '' end end || ' Ago';
end $$;
-- every open page and game calls this about twice a minute. p_new = a fresh log-in, which takes the place and ends the older log-in of the same kind. Answers 'out' to a log-in that lost its place, or that nobody touched for a day, on the website or in the game
drop function if exists public.mx_sit(text, boolean, integer, boolean);
create or replace function public.mx_sit(p_kind text, p_new boolean default false, p_idle integer default 0, p_lent boolean default false, p_what text default null) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); k uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid; s public.seats; t timestamptz := now() - make_interval(secs => least(greatest(coalesce(p_idle, 0), 0), 604800));
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if p_kind is null or p_kind not in ('site','game') then raise exception 'bad kind'; end if;
  if k is null or not exists (select 1 from auth.sessions a where a.id = k and a.user_id = me) then return json_build_object('state', 'out', 'why', (select 'idle' from public.seats x where x.player = me and x.kind = p_kind and x.key = k and x.active < now() - interval '1 day')); end if;
  perform pg_advisory_xact_lock(hashtext('seat' || me::text));
  select * into s from public.seats where player = me and kind = p_kind;
  if s.key <> k and exists (select 1 from auth.sessions a where a.id = s.key) then
    if p_new is not true then return json_build_object('state', 'out'); end if;
    if not s.lent then delete from auth.sessions where id = s.key and user_id = me; end if;
  end if;
  insert into public.seats as x (player, kind, key, lent, at, active, what) values (me, p_kind, k, coalesce(p_lent, false), now(), t, case when p_what in ('Singleplayer','Multiplayer-Casual','Multiplayer-Ranked') then p_what end)
    on conflict (player, kind) do update set key = excluded.key, lent = excluded.lent, at = excluded.at, active = case when x.key = excluded.key then greatest(x.active, excluded.active) else excluded.active end, what = excluded.what;
  if (select max(x.active) from public.seats x where x.player = me) < now() - interval '1 day' then
    delete from auth.sessions where user_id = me and id in (select x.key from public.seats x where x.player = me and x.at > now() - interval '150 seconds');
    return json_build_object('state', 'out', 'why', 'idle');
  end if;
  return json_build_object('state', 'ok', 'show', public.mx_state(me));
end $$;
-- may this log-in still save? Not when a newer game log-in holds the place
create or replace function public.mx_seated() returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.seats s where s.player = auth.uid() and s.kind = 'game' and s.key::text is distinct from auth.jwt() ->> 'session_id' and exists (select 1 from auth.sessions a where a.id = s.key)) $$;
revoke execute on function public.mx_state(uuid), public.mx_states(text[]), public.mx_hide(boolean), public.mx_sit(text, boolean, integer, boolean, text), public.mx_seated(), public.mx_line(uuid), public.mx_ago(bigint, text) from public, anon, authenticated;
grant execute on function public.mx_states(text[]), public.mx_hide(boolean), public.mx_sit(text, boolean, integer, boolean, text) to authenticated;
