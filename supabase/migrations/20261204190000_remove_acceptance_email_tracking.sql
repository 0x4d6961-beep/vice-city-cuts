drop function if exists public.admin_list_acceptance_email_statuses();
drop function if exists public.admin_claim_acceptance_email(uuid);
drop function if exists public.admin_finish_acceptance_email(uuid, text, text, text);
drop table if exists public.acceptance_email_log;
