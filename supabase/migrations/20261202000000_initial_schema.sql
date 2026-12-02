create extension if not exists pgcrypto;

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  status text not null default 'pending'
    check (status in ('pending', 'selected', 'not_selected')),
  created_at timestamptz not null default now()
);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  slot smallint not null check (slot between 1 and 4),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  contact text not null check (char_length(btrim(contact)) between 1 and 160),
  instagram text not null default '',
  website text not null default '',
  unique (team_id, slot)
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create index if not exists teams_status_created_at_idx on public.teams(status, created_at);
create index if not exists team_members_team_id_idx on public.team_members(team_id);

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.admin_users enable row level security;

create or replace function public.is_vcc_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

create or replace function public.register_team(p_name text, p_members jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_team_id uuid;
  v_member jsonb;
  v_name text;
  v_contact text;
  v_instagram text;
  v_website text;
  v_slot integer := 0;
begin
  if p_name is null or char_length(btrim(p_name)) not between 1 and 80 then
    raise exception 'Team name must be between 1 and 80 characters';
  end if;
  if jsonb_typeof(p_members) is distinct from 'array' then
    raise exception 'Members must be submitted as an array';
  end if;
  if jsonb_array_length(p_members) <> 4 then
    raise exception 'A team must submit exactly four members';
  end if;

  for v_member in select value from jsonb_array_elements(p_members)
  loop
    v_slot := v_slot + 1;
    v_name := btrim(coalesce(v_member ->> 'name', ''));
    v_contact := btrim(coalesce(v_member ->> 'contact', ''));
    v_instagram := btrim(coalesce(v_member ->> 'insta', ''));
    v_website := btrim(coalesce(v_member ->> 'site', ''));

    if jsonb_typeof(v_member) is distinct from 'object'
       or char_length(v_name) not between 1 and 80
       or char_length(v_contact) not between 1 and 160 then
      raise exception 'Each member needs a name and contact, within the allowed length';
    end if;
    if char_length(v_instagram) > 80
       or (v_instagram <> '' and v_instagram !~ '^@?[A-Za-z0-9._]{1,30}$') then
      raise exception 'Instagram handle is invalid';
    end if;
    if char_length(v_website) > 300
       or (v_website <> '' and v_website !~ '^https://[^[:space:]]+$') then
      raise exception 'Website must be a valid https:// URL';
    end if;
  end loop;

  insert into public.teams (name) values (btrim(p_name)) returning id into v_team_id;

  v_slot := 0;
  for v_member in select value from jsonb_array_elements(p_members)
  loop
    v_slot := v_slot + 1;
    insert into public.team_members (team_id, slot, name, contact, instagram, website)
    values (
      v_team_id,
      v_slot,
      btrim(v_member ->> 'name'),
      btrim(v_member ->> 'contact'),
      btrim(coalesce(v_member ->> 'insta', '')),
      btrim(coalesce(v_member ->> 'site', ''))
    );
  end loop;

  return v_team_id;
end;
$$;

create or replace function public.get_selected_teams()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', t.id,
      'name', t.name,
      'status', t.status,
      'at', floor(extract(epoch from t.created_at) * 1000),
      'members', (
        select coalesce(jsonb_agg(
          jsonb_build_object('name', m.name, 'insta', m.instagram, 'site', m.website)
          order by m.slot
        ), '[]'::jsonb)
        from public.team_members m where m.team_id = t.id
      )
    ) order by t.created_at
  ), '[]'::jsonb)
  from public.teams t
  where t.status = 'selected';
$$;

create or replace function public.admin_list_teams()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_vcc_admin() then
    raise exception 'Organizer access required';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'name', t.name,
        'status', t.status,
        'at', floor(extract(epoch from t.created_at) * 1000),
        'members', (
          select coalesce(jsonb_agg(
            jsonb_build_object(
              'name', m.name,
              'contact', m.contact,
              'insta', m.instagram,
              'site', m.website
            ) order by m.slot
          ), '[]'::jsonb)
          from public.team_members m where m.team_id = t.id
        )
      ) order by t.created_at
    )
    from public.teams t
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_set_team_status(p_team_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_selected_count integer;
begin
  if not public.is_vcc_admin() then
    raise exception 'Organizer access required';
  end if;
  if p_status is null or p_status not in ('pending', 'selected', 'not_selected') then
    raise exception 'Invalid application status';
  end if;

  perform pg_advisory_xact_lock(71024, 1);
  if p_status = 'selected' then
    select count(*) into v_selected_count
    from public.teams where status = 'selected' and id <> p_team_id;
    if v_selected_count >= 10 then
      raise exception 'You can select no more than 10 teams';
    end if;
  end if;

  update public.teams set status = p_status where id = p_team_id;
  if not found then
    raise exception 'Team application not found';
  end if;
end;
$$;

revoke all on public.teams, public.team_members, public.admin_users from anon, authenticated;
revoke all on function public.is_vcc_admin() from public, anon, authenticated;
revoke all on function public.register_team(text, jsonb) from public, anon, authenticated;
revoke all on function public.get_selected_teams() from public, anon, authenticated;
revoke all on function public.admin_list_teams() from public, anon, authenticated;
revoke all on function public.admin_set_team_status(uuid, text) from public, anon, authenticated;

grant execute on function public.register_team(text, jsonb) to anon, authenticated;
grant execute on function public.get_selected_teams() to anon, authenticated;
grant execute on function public.is_vcc_admin() to authenticated;
grant execute on function public.admin_list_teams() to authenticated;
grant execute on function public.admin_set_team_status(uuid, text) to authenticated;
