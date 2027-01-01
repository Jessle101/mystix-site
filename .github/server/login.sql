-- Mystix site and game: who may start with what (Version 1.51, build 131 of the game). Run after oauth.sql, presence.sql and social.sql. Running it again is safe.
-- An account made with Google, Discord or GitHub only needs a username. A date of birth is asked for before Global Chat (mx_chat_state, mx_say) and the friends list (below).
create or replace function public.ww_finish(p_name text, p_dob date default null) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); n text := public.ww_clean(p_name);
begin
  if me is null or not exists (select 1 from auth.users u join auth.identities i on i.user_id = u.id where u.id = me and u.email <> '' and i.provider in ('google','discord','github')) then raise exception 'not logged in'; end if;
  if exists (select 1 from public.players where id = me) then return 'ok'; end if;
  if not public.ww_name_ok(n) then return 'bad'; end if;
  if p_dob is not null and public.mx_born_ok(p_dob) is not true then return 'dob'; end if;
  insert into public.players(id, name, key) values (me, n, lower(n)); if p_dob is not null then insert into public.chat_people(player, dob) values (me, p_dob); end if; return 'ok';
exception when unique_violation then return 'taken';
end $$;
revoke execute on function public.ww_finish(text, date) from public, anon, authenticated; grant execute on function public.ww_finish(text, date) to authenticated;
-- Does this account have a password, and which of Google, Discord and GitHub? Without one the profile offers to add an email and password.
create or replace function public.mx_login() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('password', coalesce(u.encrypted_password, '') <> '', 'with', coalesce((select json_agg(i.provider) from auth.identities i where i.user_id = u.id and i.provider <> 'email'), '[]'::json)) from auth.users u join public.players p on p.id = u.id where u.id = auth.uid() $$;
revoke execute on function public.mx_login() from public, anon, authenticated; grant execute on function public.mx_login() to authenticated;
-- A Google, Discord or GitHub log-in never joins an account with a password by itself (see oauth.sql). The player adds it in their profile: then Supabase has noted which account
-- it is for (flow_state.linking_target_id, needs "Allow manual linking"). Not for the same address on an account that never proved it, because then it could be someone else's log-in
-- that Supabase joins by the address. Also new here: a sign-up whose email was never verified does not stand in the way of
-- the person who really has that email. What was typed there (username, date of birth, password) is thrown away, and they choose their own username.
create or replace function public.mx_no_join() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.provider = 'email' then return new; end if;
  if coalesce(new.identity_data->>'email_verified', '') <> 'true' then raise exception 'email not verified'; end if;
  if exists (select 1 from auth.users u join auth.identities i on i.user_id = u.id where u.id = new.user_id and u.email_confirmed_at is null and i.provider = 'email') then
    delete from public.players where id = new.user_id; update auth.users set encrypted_password = '' where id = new.user_id; delete from auth.identities where user_id = new.user_id and provider = 'email'; return new;
  end if;
  if exists (select 1 from auth.flow_state f join auth.users u on u.id = f.linking_target_id where u.id = new.user_id and f.provider_type = new.provider and f.created_at > now() - interval '15 minutes'
    and (u.confirmation_sent_at is not null or lower(u.email) is distinct from lower(new.identity_data->>'email'))) then return new; end if;
  if exists (select 1 from auth.identities i where i.user_id = new.user_id and (i.provider = 'email' or lower(i.identity_data->>'email') is distinct from lower(new.identity_data->>'email'))) then raise exception 'password account'; end if;
  return new;
end $$;
revoke execute on function public.mx_no_join() from public, anon, authenticated;
-- The friends list needs a date of birth too: mx_friends answers with age = false and empty lists, mx_friend with 'age'.
do $do$ declare d text; begin
  d := pg_get_functiondef('public.mx_friends()'::regprocedure);
  if position('-- needs a date of birth' in d) = 0 then
    execute regexp_replace(d, E'(raise exception ''not logged in''; end if;\n)', E'\\1if not exists (select 1 from public.chat_people where player = me) then return json_build_object(''dm'', false, ''age'', false, ''blocked'', 0, ''list'', ''[]''::json, ''asks'', ''[]''::json, ''sent'', ''[]''::json); end if; -- needs a date of birth\n'); end if;
  d := pg_get_functiondef('public.mx_friend(text,text)'::regprocedure);
  if position('-- needs a date of birth' in d) = 0 then
    execute regexp_replace(d, E'(raise exception ''not logged in''; end if;\n)', E'\\1if p_what is distinct from ''unblock'' and not exists (select 1 from public.chat_people where player = me) then return ''age''; end if; -- needs a date of birth\n'); end if;
end $do$;
