-- Mystix site and game: accounts with Google, Discord or GitHub. Run after presence.sql. Running it again is safe.
-- Supabase makes the log-in, but there is no player, so no playing, chat or reviews, until ww_finish has a username and a date of birth.
create or replace function public.ww_new_player() returns trigger language plpgsql security definer set search_path = '' as $$
declare n text := public.ww_clean(new.raw_user_meta_data->>'username'); b text := new.raw_user_meta_data->>'dob'; d date;
begin
  if coalesce(new.raw_app_meta_data->>'provider', 'email') in ('google','discord','github') then return new; end if;
  if not public.ww_name_ok(n) then raise exception 'bad username'; end if;
  if b is not null then
    begin d := case when b ~ '^\d{4}-\d{2}-\d{2}$' then b::date end; exception when others then d := null; end;
    if not public.mx_born_ok(d) then raise exception 'bad date of birth'; end if;
  end if;
  insert into public.players(id, name, key) values (new.id, n, lower(n));
  if d is not null then insert into public.chat_people(player, dob) values (new.id, d); end if;
  return new;
end $$;
create or replace function public.ww_finish(p_name text, p_dob date) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); n text := public.ww_clean(p_name);
begin
  if me is null or not exists (select 1 from auth.users u join auth.identities i on i.user_id = u.id where u.id = me and u.email <> '' and i.provider in ('google','discord','github')) then raise exception 'not logged in'; end if;
  if exists (select 1 from public.players where id = me) then return 'ok'; end if;
  if not public.ww_name_ok(n) then return 'bad'; end if;
  if public.mx_born_ok(p_dob) is not true then return 'dob'; end if;
  insert into public.players(id, name, key) values (me, n, lower(n)); insert into public.chat_people(player, dob) values (me, p_dob); return 'ok';
exception when unique_violation then return 'taken';
end $$;
revoke execute on function public.ww_finish(text, date) from public, anon, authenticated; grant execute on function public.ww_finish(text, date) to authenticated;
-- Emails are not confirmed at sign-up, so a password account may hold someone else's address. Supabase would join a Google, Discord or GitHub log-in with that address to it.
-- This stops that: such a log-in only joins an account whose every log-in has the same address, checked by the provider. The page tells the player to use their password.
create or replace function public.mx_no_join() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.provider = 'email' then return new; end if;
  if coalesce(new.identity_data->>'email_verified', '') <> 'true' then raise exception 'email not verified'; end if;
  if exists (select 1 from auth.identities i where i.user_id = new.user_id and (i.provider = 'email' or lower(i.identity_data->>'email') is distinct from lower(new.identity_data->>'email'))) then raise exception 'password account'; end if;
  return new;
end $$;
revoke execute on function public.mx_no_join() from public, anon, authenticated;
create or replace trigger mx_no_join before insert on auth.identities for each row execute function public.mx_no_join();
