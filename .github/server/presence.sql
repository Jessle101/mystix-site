-- Mystix site and game: who is online, and one game log-in and one website log-in for each account. Run after social.sql and accounts/setup.sql of the game. Running it again is safe.
-- seats: the log-in (session_id in the token) that holds each account's place, one for the game and one for the website. at = last heard from, active = last touched by the player.
-- lent: the game inside mystix.games uses the website's log-in, so taking its place must not log the website out.
create table if not exists public.seats (player uuid not null references public.players(id) on delete cascade, kind text not null check (kind in ('site','game')), key uuid not null, lent boolean not null default false,
  at timestamptz not null default now(), active timestamptz not null default now(), primary key (player, kind));
create table if not exists public.hidden (player uuid primary key references public.players(id) on delete cascade);   -- always appear invisible
alter table public.seats enable row level security; alter table public.hidden enable row level security;
revoke all on public.seats, public.hidden from anon, authenticated;

-- on = an active session, idle = an active session but nothing touched for an hour, '' = no active session. A hidden player always gives ''
create or replace function public.mx_state(p_player uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.hidden h where h.player = p_player) then '' else coalesce((select case when max(s.active) > now() - interval '1 hour' then 'on' else 'idle' end
    from public.seats s where s.player = p_player and s.at > now() - interval '150 seconds' and exists (select 1 from auth.sessions a where a.id = s.key) having count(*) > 0), '') end $$;
-- for the circles on profile pictures: logged-in players only, up to 100 names
create or replace function public.mx_states(p_names text[]) returns json language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null then coalesce((select json_object_agg(n, coalesce((select public.mx_state(p.id) from public.players p where p.key = lower(n)), '')) from (select distinct x as n from unnest(p_names[1:100]) x where x is not null) q), '{}'::json) end $$;
-- always appear invisible: on, off, or null to only look
create or replace function public.mx_hide(p_on boolean default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if p_on then insert into public.hidden values (me) on conflict do nothing; elsif not p_on then delete from public.hidden where player = me; end if;
  return exists (select 1 from public.hidden where player = me);
end $$;
-- every open page and game calls this about twice a minute. p_new = a fresh log-in, which takes the place and ends the older log-in of the same kind. Answers 'out' to a log-in that lost its place
create or replace function public.mx_sit(p_kind text, p_new boolean default false, p_idle integer default 0, p_lent boolean default false) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); k uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid; s public.seats; t timestamptz := now() - make_interval(secs => least(greatest(coalesce(p_idle, 0), 0), 604800));
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if p_kind is null or p_kind not in ('site','game') then raise exception 'bad kind'; end if;
  if k is null or not exists (select 1 from auth.sessions a where a.id = k and a.user_id = me) then return json_build_object('state', 'out'); end if;
  perform pg_advisory_xact_lock(hashtext('seat' || me::text));
  select * into s from public.seats where player = me and kind = p_kind;
  if s.key <> k and exists (select 1 from auth.sessions a where a.id = s.key) then
    if p_new is not true then return json_build_object('state', 'out'); end if;
    if not s.lent then delete from auth.sessions where id = s.key and user_id = me; end if;
  end if;
  insert into public.seats as x (player, kind, key, lent, at, active) values (me, p_kind, k, coalesce(p_lent, false), now(), t)
    on conflict (player, kind) do update set key = excluded.key, lent = excluded.lent, at = excluded.at, active = case when x.key = excluded.key then greatest(x.active, excluded.active) else excluded.active end;
  return json_build_object('state', 'ok', 'show', public.mx_state(me));
end $$;
-- may this log-in still save? Not when a newer game log-in holds the place
create or replace function public.mx_seated() returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.seats s where s.player = auth.uid() and s.kind = 'game' and s.key::text is distinct from auth.jwt() ->> 'session_id' and exists (select 1 from auth.sessions a where a.id = s.key)) $$;
revoke execute on function public.mx_state(uuid), public.mx_states(text[]), public.mx_hide(boolean), public.mx_sit(text, boolean, integer, boolean), public.mx_seated() from public, anon, authenticated;
grant execute on function public.mx_states(text[]), public.mx_hide(boolean), public.mx_sit(text, boolean, integer, boolean) to authenticated;
