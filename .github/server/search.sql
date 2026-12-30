-- The search in the top bar of the website. It answers with what the person asking may already see on the pages, and nothing else:
-- players and reviews for everyone, Global Chat only by the rules of mx_chat (logged in, 18 or over, not banned, without people you blocked).
-- Emails, dates of birth, direct messages, reports, contact messages, the log and the admin chat are never looked at here.
-- team only tells the page to show the links to the admin page. The admin page's own rules (mx_admin and the others) still decide who gets its data.
create table if not exists public.searches (who text primary key, n integer not null, since timestamptz not null);   -- how often someone searched in the last minute
alter table public.searches enable row level security; revoke all on public.searches from anon, authenticated;
create or replace function public.mx_search(p_text text) returns json language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select p.id from public.players p where p.id = auth.uid()); t text := lower(btrim(normalize(left(coalesce(p_text, ''), 200), NFC))); h json; w text; c integer; chat json := '[]';
begin
  if char_length(t) not between 2 and 40 then return json_build_object('state', 'short'); end if;
  -- at most 60 a minute for each account, or for each connection when logged out. Only a fingerprint of the connection is kept, for a few minutes
  h := nullif(current_setting('request.headers', true), '')::json;
  w := coalesce(me::text, md5('mx' || coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), '')));
  delete from public.searches where who in (select s.who from public.searches s where s.since < clock_timestamp() - interval '5 minutes' limit 50 for update skip locked);
  insert into public.searches as s (who, n, since) values (w, 1, clock_timestamp()) on conflict (who) do update
    set n = case when s.since < clock_timestamp() - interval '1 minute' then 1 else least(s.n + 1, 1000) end, since = case when s.since < clock_timestamp() - interval '1 minute' then clock_timestamp() else s.since end returning n into c;
  if c > 60 then return json_build_object('state', 'slow'); end if;
  if me is not null and public.mx_chat_state(me) ->> 'state' = 'ok' then
    select coalesce(json_agg(json_build_object('name', x.name, 'body', x.body, 'at', x.at) order by x.id desc), '[]') into chat from (
      select k.id, a.name, k.at, substr(k.body, greatest(1, position(t in lower(k.body)) - 40), 140) as body from public.chat k join public.players a on a.id = k.player
      where k.game = 'witches-and-wizards' and position(t in lower(k.body)) > 0 and not exists (select 1 from public.chat_blocks b where b.player = me and b.blocked = k.player)
      order by k.id desc limit 4) x;
  end if;
  return json_build_object('state', 'ok', 'team', public.mx_team(me), 'chat', chat,
    'players', (select coalesce(json_agg(json_build_object('name', f.name, 'pic', coalesce((select x.pic from public.pictures x where x.player = f.id), '')) order by f.o), '[]') from
      (select p.id, p.name, row_number() over (order by position(t in p.key) > 1, char_length(p.key), p.key) as o from public.players p where position(t in p.key) > 0 order by o limit 6) f),
    'reviews', (select coalesce(json_agg(json_build_object('name', r.name, 'stars', r.stars, 'body', r.body) order by r.at desc), '[]') from
      (select a.name, v.stars, v.at, substr(v.body, greatest(1, position(t in lower(v.body)) - 40), 140) as body from public.reviews v join public.players a on a.id = v.player
        where position(t in lower(v.body)) > 0 order by v.at desc limit 4) r));
end $$;
revoke execute on function public.mx_search(text) from public, anon, authenticated;
grant execute on function public.mx_search(text) to anon, authenticated;
