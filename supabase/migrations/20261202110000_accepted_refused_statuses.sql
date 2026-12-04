alter table public.teams
  drop constraint if exists teams_status_check;

update public.teams
set status = case status
  when 'selected' then 'accepted'
  when 'not_selected' then 'refused'
  else status
end;

alter table public.teams
  add constraint teams_status_check
  check (status in ('pending', 'accepted', 'refused'));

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
  where t.status = 'accepted';
$$;

create or replace function public.admin_set_team_status(p_team_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_accepted_count integer;
begin
  if not public.is_vcc_admin() then
    raise exception 'Organizer access required';
  end if;
  if p_status is null or p_status not in ('pending', 'accepted', 'refused') then
    raise exception 'Invalid application status';
  end if;

  perform pg_advisory_xact_lock(71024, 1);
  if p_status = 'accepted' then
    select count(*) into v_accepted_count
    from public.teams where status = 'accepted' and id <> p_team_id;
    if v_accepted_count >= 10 then
      raise exception 'You can accept no more than 10 teams';
    end if;
  end if;

  update public.teams set status = p_status where id = p_team_id;
  if not found then
    raise exception 'Team application not found';
  end if;
end;
$$;

revoke all on function public.get_selected_teams() from public, anon, authenticated;
revoke all on function public.admin_set_team_status(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_set_team_status(uuid, text) to authenticated;
