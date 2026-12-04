alter table public.teams
  add column if not exists leader_email text;

update public.teams t
set leader_email = lower(btrim(m.contact))
from public.team_members m
where m.team_id = t.id
  and m.slot = 1
  and t.leader_email is null
  and btrim(m.contact) ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$';

alter table public.teams
  add constraint teams_leader_email_format
  check (
    leader_email is null
    or (
      char_length(leader_email) <= 254
      and leader_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    )
  );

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
  v_leader_email text;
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

  v_leader_email := lower(btrim(coalesce(p_members -> 0 ->> 'leader_email', '')));
  if char_length(v_leader_email) > 254
     or v_leader_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
    raise exception 'A valid team leader email is required';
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

  insert into public.teams (name, leader_email)
  values (btrim(p_name), v_leader_email)
  returning id into v_team_id;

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
        'leaderEmail', t.leader_email,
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

revoke all on function public.register_team(text, jsonb) from public, anon, authenticated;
grant execute on function public.register_team(text, jsonb) to anon, authenticated;
revoke all on function public.admin_list_teams() from public, anon, authenticated;
grant execute on function public.admin_list_teams() to authenticated;
