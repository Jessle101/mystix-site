-- Mystix site and game: medals for Standard, Boss Mode and Endless. Run after cards.sql. Running it again is safe.
-- The medal numbers are in mx_rank_settle. One transaction at a time changes medals, so two results can never mix.
create table if not exists public.medals (player uuid primary key references public.players(id) on delete cascade, n integer not null default 0 check (n >= 0),
  std_w integer not null default 0, std_l integer not null default 0, boss_w integer not null default 0, boss_l integer not null default 0, endless_w integer not null default 0, endless_l integer not null default 0);
-- state: open, done, or void (the reports disagree, or nobody to play against). first: when the first report came in
create table if not exists public.rank_match (code text primary key, mode text not null check (mode in ('std','boss','endless')), at timestamptz not null default clock_timestamp(), first timestamptz, state text not null default 'open');
-- said: the final places this player reported, as player ids, best first. Empty: a draw. Null: nothing reported yet. change, won: what the match did to them
create table if not exists public.rank_entry (code text not null references public.rank_match(code) on delete cascade, player uuid not null references public.players(id) on delete cascade,
  said uuid[], change integer not null default 0, won boolean, primary key (code, player));
create index if not exists rank_entry_player on public.rank_entry(player);
-- which pairs a match counted for: at most 5 a day for the same two players
create table if not exists public.rank_pair (code text not null references public.rank_match(code) on delete cascade, a uuid not null, b uuid not null, at timestamptz not null default clock_timestamp(), primary key (code, a, b));
create index if not exists rank_pair_ab on public.rank_pair(a, b, at);
alter table public.medals enable row level security; alter table public.rank_match enable row level security; alter table public.rank_entry enable row level security; alter table public.rank_pair enable row level security;
revoke all on public.medals, public.rank_match, public.rank_entry, public.rank_pair from anon, authenticated;

-- adds to someone's wins or losses in a mode. p_by: 1, or -1 to take it back
create or replace function public.mx_rank_tally(p_player uuid, p_mode text, p_won boolean, p_by integer) returns void language sql security definer set search_path = '' as $$
  update public.medals set std_w = std_w + case when p_mode = 'std' and p_won then p_by else 0 end, std_l = std_l + case when p_mode = 'std' and not p_won then p_by else 0 end,
    boss_w = boss_w + case when p_mode = 'boss' and p_won then p_by else 0 end, boss_l = boss_l + case when p_mode = 'boss' and not p_won then p_by else 0 end,
    endless_w = endless_w + case when p_mode = 'endless' and p_won then p_by else 0 end, endless_l = endless_l + case when p_mode = 'endless' and not p_won then p_by else 0 end where player = p_player $$;
-- decides an open match if it can be decided now. Call it only while holding the lock
create or replace function public.mx_rank_settle(p_code text) returns void language plpgsql security definer set search_path = '' as $$
declare m public.rank_match; said uuid[]; who uuid[]; e record; o record; k numeric; s numeric; total numeric; games integer; c integer; w boolean;
begin
  select * into m from public.rank_match where code = p_code;
  if m.state is distinct from 'open' or m.first is null then return; end if;
  if (select count(*) from public.rank_entry where code = p_code) < 2 or (select count(distinct r.said) from public.rank_entry r where r.code = p_code and r.said is not null) > 1 then
    update public.rank_match set state = 'void' where code = p_code; return; end if;
  -- someone hasn't reported: wait 10 minutes for them
  if exists (select 1 from public.rank_entry r where r.code = p_code and r.said is null) and m.first > clock_timestamp() - interval '10 minutes' then return; end if;
  select r.said into said from public.rank_entry r where r.code = p_code and r.said is not null limit 1;
  -- who took part: everyone in the order, or everyone who entered when it was a draw
  who := case when cardinality(said) = 0 then array(select r.player from public.rank_entry r where r.code = p_code) else said end;
  if cardinality(who) < 2 or exists (select 1 from public.rank_entry r where r.code = p_code and r.said is not null and not r.player = any(who)) then
    update public.rank_match set state = 'void' where code = p_code; return; end if;
  insert into public.medals(player) select unnest(who) on conflict do nothing;
  k := case m.mode when 'std' then 30 when 'boss' then 40 else 60 end;
  insert into public.rank_pair(code, a, b) select p_code, x, y from unnest(who) x, unnest(who) y where x < y
    and (select count(*) from public.rank_pair p where p.a = x and p.b = y and p.at > clock_timestamp() - interval '1 day') < 5;
  -- everyone's change comes from the medals before the match
  for e in select d.player as id, d.n from public.medals d where d.player = any(who) loop
    total := 0; games := 0;
    for o in select d.player as id, d.n from public.medals d join public.rank_pair p on p.code = p_code and ((p.a = e.id and p.b = d.player) or (p.b = e.id and p.a = d.player)) loop
      s := case when cardinality(said) = 0 then 0.5 when array_position(said, e.id) < array_position(said, o.id) then 1 else 0 end;
      total := total + s - 1 / (1 + power(10::numeric, least(greatest((o.n - e.n) / 400.0, -10), 10))); games := games + 1;
    end loop;
    if games = 0 then continue; end if;   -- only repeat matches: nothing changes
    c := round(k * total / games); w := case when cardinality(said) > 0 then said[1] = e.id end;
    if w then c := greatest(c, 5); end if;
    update public.rank_entry set change = greatest(c, -e.n), won = w where code = p_code and player = e.id;
  end loop;
  update public.medals d set n = d.n + r.change from public.rank_entry r where r.code = p_code and r.player = d.player;
  perform public.mx_rank_tally(r.player, m.mode, r.won, 1) from public.rank_entry r where r.code = p_code and r.won is not null;
  update public.rank_match set state = 'done' where code = p_code;
end $$;
-- settles what has waited long enough, and forgets matches after a week
create or replace function public.mx_rank_sweep() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.mx_rank_settle(code) from (select code from public.rank_match where state = 'open' and first < clock_timestamp() - interval '10 minutes' order by first limit 20) x;
  delete from public.rank_match where at < clock_timestamp() - interval '7 days';
end $$;
-- enter a match when it starts. The code must be new for every match and hard to guess. After the first report nobody can enter
create or replace function public.mx_rank_join(p_code text, p_mode text) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m public.rank_match;
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if p_code is null or char_length(p_code) not between 6 and 40 or p_mode is null or p_mode not in ('std','boss','endless') then return json_build_object('state', 'bad'); end if;
  perform pg_advisory_xact_lock(hashtext('mx_rank')); perform public.mx_rank_sweep();
  insert into public.rank_match(code, mode) values (p_code, p_mode) on conflict do nothing;
  select * into m from public.rank_match where code = p_code;
  if not exists (select 1 from public.rank_entry where code = p_code and player = me) then
    if m.mode <> p_mode or m.state <> 'open' or m.first is not null or (select count(*) from public.rank_entry where code = p_code) >= 10 then return json_build_object('state', 'bad'); end if;
    insert into public.rank_entry(code, player) values (p_code, me);
  end if;
  return json_build_object('state', 'ok', 'medals', coalesce((select n from public.medals where player = me), 0));
end $$;
-- report the final places, or ask again how it went: only the first report of a player counts.
-- Someone silent whose late report disagrees within 2 hours undoes the result, so nobody can claim a win while the match is still being played
create or replace function public.mx_rank_report(p_code text, p_order text[]) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m public.rank_match; mine public.rank_entry; o uuid[];
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  perform pg_advisory_xact_lock(hashtext('mx_rank'));
  select * into m from public.rank_match where code = p_code; select * into mine from public.rank_entry where code = p_code and player = me;
  if mine.player is null then return json_build_object('state', 'bad'); end if;
  if mine.said is null then
    if p_order is null or cardinality(p_order) > 16 then return json_build_object('state', 'bad'); end if;
    -- bots and people who never entered are left out
    o := array(select p.id from unnest(p_order) with ordinality u(name, i) join public.players p on p.key = lower(u.name) join public.rank_entry r on r.code = p_code and r.player = p.id group by p.id order by min(u.i));
    if cardinality(p_order) > 0 and not me = any(o) then return json_build_object('state', 'bad'); end if;
    update public.rank_entry set said = o where code = p_code and player = me;
    if m.state = 'open' then update public.rank_match set first = coalesce(first, clock_timestamp()) where code = p_code;
    elsif m.state = 'done' and m.first > clock_timestamp() - interval '2 hours' and exists (select 1 from public.rank_entry r where r.code = p_code and r.player <> me and r.said is not null and r.said <> o) then
      update public.medals d set n = greatest(0, d.n - r.change) from public.rank_entry r where r.code = p_code and r.player = d.player;
      perform public.mx_rank_tally(r.player, m.mode, r.won, -1) from public.rank_entry r where r.code = p_code and r.won is not null;
      update public.rank_entry set change = 0, won = null where code = p_code; delete from public.rank_pair where code = p_code;
      update public.rank_match set state = 'void' where code = p_code;
    end if;
  end if;
  perform public.mx_rank_settle(p_code);
  return (select json_build_object('state', case x.state when 'open' then 'wait' else x.state end, 'medals', coalesce((select n from public.medals where player = me), 0), 'change', r.change)
    from public.rank_match x join public.rank_entry r on r.code = x.code and r.player = me where x.code = p_code);
end $$;
-- someone's medals, and [wins, losses] in each mode. No player: null
create or replace function public.mx_rank_of(p_name text) returns json language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.rank_match where state = 'open' and first < clock_timestamp() - interval '10 minutes') then
    perform pg_advisory_xact_lock(hashtext('mx_rank')); perform public.mx_rank_sweep(); end if;
  return (select json_build_object('medals', coalesce(d.n, 0), 'std', json_build_array(coalesce(d.std_w, 0), coalesce(d.std_l, 0)), 'boss', json_build_array(coalesce(d.boss_w, 0), coalesce(d.boss_l, 0)), 'endless', json_build_array(coalesce(d.endless_w, 0), coalesce(d.endless_l, 0)))
    from public.players p left join public.medals d on d.player = p.id where p.key = lower(p_name));
end $$;
revoke execute on function public.mx_rank_tally(uuid,text,boolean,integer), public.mx_rank_settle(text), public.mx_rank_sweep(), public.mx_rank_join(text,text), public.mx_rank_report(text,text[]), public.mx_rank_of(text) from public, anon, authenticated;
grant execute on function public.mx_rank_join(text,text), public.mx_rank_report(text,text[]), public.mx_rank_of(text) to authenticated;
