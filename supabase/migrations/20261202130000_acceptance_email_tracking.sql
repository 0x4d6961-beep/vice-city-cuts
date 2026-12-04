create table if not exists public.acceptance_email_log (
  team_id uuid primary key references public.teams(id) on delete cascade,
  status text not null check (status in ('sending', 'sent', 'failed')),
  attempt_count integer not null default 1 check (attempt_count > 0),
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);

alter table public.acceptance_email_log enable row level security;
revoke all on public.acceptance_email_log from public, anon, authenticated;

create or replace function public.admin_list_acceptance_email_statuses()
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
        'teamId', team_id,
        'status', status,
        'sentAt', floor(extract(epoch from sent_at) * 1000),
        'updatedAt', floor(extract(epoch from updated_at) * 1000),
        'lastError', last_error
      ) order by updated_at desc
    )
    from public.acceptance_email_log
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_claim_acceptance_email(p_team_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_team_status text;
  v_leader_email text;
  v_email_status text;
  v_updated_at timestamptz;
begin
  if not public.is_vcc_admin() then
    raise exception 'Organizer access required';
  end if;

  select status, leader_email
  into v_team_status, v_leader_email
  from public.teams
  where id = p_team_id
  for update;

  if not found then
    raise exception 'Team application not found';
  end if;
  if v_team_status <> 'accepted' then
    raise exception 'Only accepted teams can receive an acceptance email';
  end if;
  if v_leader_email is null then
    raise exception 'Team leader email is missing';
  end if;

  select status, updated_at
  into v_email_status, v_updated_at
  from public.acceptance_email_log
  where team_id = p_team_id
  for update;

  if found then
    if v_email_status = 'sent' then
      return false;
    end if;
    if v_email_status = 'sending' and v_updated_at > now() - interval '15 minutes' then
      return false;
    end if;

    update public.acceptance_email_log
    set status = 'sending',
        attempt_count = attempt_count + 1,
        provider_message_id = null,
        last_error = null,
        updated_at = now(),
        sent_at = null
    where team_id = p_team_id;
  else
    insert into public.acceptance_email_log (team_id, status)
    values (p_team_id, 'sending');
  end if;

  return true;
end;
$$;

create or replace function public.admin_finish_acceptance_email(
  p_team_id uuid,
  p_status text,
  p_provider_message_id text default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_vcc_admin() then
    raise exception 'Organizer access required';
  end if;
  if p_status is null or p_status not in ('sent', 'failed') then
    raise exception 'Invalid email status';
  end if;

  update public.acceptance_email_log
  set status = p_status,
      provider_message_id = case when p_status = 'sent' then p_provider_message_id else null end,
      last_error = case when p_status = 'failed' then left(coalesce(p_error, 'Email delivery failed'), 500) else null end,
      sent_at = case when p_status = 'sent' then now() else null end,
      updated_at = now()
  where team_id = p_team_id and status = 'sending';

  if not found then
    raise exception 'Acceptance email attempt was not found or is no longer active';
  end if;
end;
$$;

revoke all on function public.admin_list_acceptance_email_statuses() from public, anon, authenticated;
revoke all on function public.admin_claim_acceptance_email(uuid) from public, anon, authenticated;
revoke all on function public.admin_finish_acceptance_email(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_list_acceptance_email_statuses() to authenticated;
grant execute on function public.admin_claim_acceptance_email(uuid) to authenticated;
grant execute on function public.admin_finish_acceptance_email(uuid, text, text, text) to authenticated;
