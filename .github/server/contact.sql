-- Mystix site: messages from the Contact page. Read them in Supabase's table editor, table "messages". Running it again is safe.
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  topic text not null check (topic in ('Report a bug','Suggest an idea','Account query','General question','Other')),
  name text not null check (char_length(name) between 1 and 80),
  email text not null check (char_length(email) between 5 and 254),
  body text not null check (char_length(body) between 1 and 4000),
  player uuid references public.players(id) on delete set null,   -- who was logged in, if anyone
  done boolean not null default false                             -- for the owners: tick it once answered
);
create index if not exists messages_at on public.messages(at);
create index if not exists messages_player on public.messages(player);
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;

-- send a message. At most 5 an hour from one email address and 100 an hour in total, against spam
create or replace function public.mx_contact(p_topic text, p_name text, p_email text, p_body text) returns text language plpgsql security definer set search_path = '' as $$
declare n text := btrim(coalesce(p_name, '')); e text := lower(btrim(coalesce(p_email, ''))); b text := btrim(coalesce(p_body, ''), E' \t\r\n');
begin
  if p_topic is null or p_topic not in ('Report a bug','Suggest an idea','Account query','General question','Other') or char_length(n) not between 1 and 80
    or char_length(b) not between 1 and 4000 or char_length(e) > 254 or e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then return 'bad'; end if;
  perform pg_advisory_xact_lock(hashtext('mx_contact'));
  if (select count(*) >= 100 or count(*) filter (where email = e) >= 5 from public.messages where at > now() - interval '1 hour') then return 'busy'; end if;
  insert into public.messages(topic, name, email, body, player) values (p_topic, n, e, b, (select id from public.players where id = auth.uid()));
  return 'ok';
end $$;
revoke execute on function public.mx_contact(text,text,text,text) from public, anon, authenticated;
grant execute on function public.mx_contact(text,text,text,text) to anon, authenticated;
