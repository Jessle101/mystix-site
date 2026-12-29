-- Mystix site and game: name colours. Run after flairs.sql. It only adds things and changes nothing that is there. Running it again is safe.
-- The game keeps the colour in the save (look.name), next to what was bought. A choice on the website is kept here, with a number that goes up by 1 each time.
-- The save remembers the last number it took over (ui.inkSeen), so the newest choice counts, wherever it was made. No clocks are compared.
create table if not exists public.inks (player uuid primary key references public.players(id) on delete cascade, ink text not null, n integer not null default 1);
alter table public.inks enable row level security; revoke all on public.inks from anon, authenticated;
-- the colours someone has: the free ones, the ones bought with Prestige Points and the ones from achievements. The ids match WARES.name in the game
create or replace function public.mx_inks_of(p_player uuid) returns text[] language sql stable security definer set search_path = '' as $$
  with s as (select (select data::json from public.saves where id = p_player) as d),
  b as (select substr(v, 6) as k from s, json_array_elements_text(case when json_typeof(s.d -> 'bought') = 'array' then s.d -> 'bought' else '[]'::json end) v where v ~ '^name\.[a-z]{2,12}$')
  select array['plain','black','white','red','darkblue','yellow']
    || array(select k from unnest(array['orange','teal','purple','lightblue','lightred','cyan','pink','green','lime','magenta','peach','lavender','brown','gray',
      'ruby','jade','azure','violet','frost','gold','flame','rainbow','stars']) with ordinality u(k, o) where k in (select b.k from b) order by o)
    || array(select k from (values (1,'steel','centurion'),(2,'candle','dungeonregular'),(3,'ghost','wholestory'),(4,'mythic','mythconfirmed'),(5,'podium','medalist'),(6,'crystal','flawless'),
      (7,'inferno','finalefury'),(8,'bronzed','laststanding'),(9,'duelist','grandduelist')) w(o, k, a) where a in (select x.id from public.mx_ach(p_player) x) order by o) $$;
-- the colour of someone's name. A new account that never chose one gets black or white, which stays the same for that account
create or replace function public.mx_ink(p_player uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare h text[] := public.mx_inks_of(p_player); d json; r public.inks;
begin
  select s.data::json into d from public.saves s where s.id = p_player;
  select * into r from public.inks where player = p_player;
  if r.ink = any(h) and (d #>> '{ui,inkSeen}') is distinct from r.n::text then return r.ink; end if;
  if (d #>> '{ui,inkNew}') is null and (d #>> '{look,name}') = any(h) then return d #>> '{look,name}'; end if;
  return case when get_byte(decode(md5(p_player::text), 'hex'), 0) % 2 = 0 then 'black' else 'white' end;
end $$;
-- your own: the colour, its number and the ones you have
create or replace function public.mx_my_ink() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('ink', public.mx_ink(p.id), 'n', coalesce((select i.n from public.inks i where i.player = p.id), 0), 'have', public.mx_inks_of(p.id)) from public.players p where p.id = auth.uid() $$;
create or replace function public.mx_set_ink(p_ink text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.players where id = me) then raise exception 'not logged in'; end if;
  if p_ink is null or not p_ink = any(public.mx_inks_of(me)) then return 'locked'; end if;
  insert into public.inks as i (player, ink) values (me, p_ink) on conflict (player) do update set ink = excluded.ink, n = i.n + 1;
  return 'ok';
end $$;
-- the colours of up to 100 names on a page, as {"name in small letters": "colour"}
create or replace function public.mx_inks(p_names text[]) returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_object_agg(p.key, public.mx_ink(p.id)), '{}'::json) from public.players p where p.key = any(array(select lower(x) from unnest(p_names[1:100]) x)) $$;
revoke execute on function public.mx_inks_of(uuid), public.mx_ink(uuid), public.mx_my_ink(), public.mx_set_ink(text), public.mx_inks(text[]) from public, anon, authenticated;
grant execute on function public.mx_my_ink(), public.mx_set_ink(text) to authenticated;
grant execute on function public.mx_inks(text[]) to anon, authenticated;
