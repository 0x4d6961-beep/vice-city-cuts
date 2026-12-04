# BEHIND THE LENS – event site

Run the site through a local or hosted web server (for example, VS Code Live Server). The backend requires a Supabase project.

Behind the Lens is a first-edition short-film challenge created by WaveZ Club under the Electrical Department at Djilali Liabes University (University Campus). The island setting uses a real aerial photograph of Palau's Jellyfish Lake, with attribution in the site footer; the club logo is the PNG image in the project root.

| File | What to edit |
|---|---|
| `index.html` | Text, schedule, headings, and Supabase project URL/publishable key |
| `styles.css` | Island palette, fonts, and motion |
| `script.js` | `CONFIG` at the top: event date, members per team, and optional video |
| `supabase/migrations/` | Database schema, RPC functions, and access controls |

## Supabase setup

1. Create a Supabase project.
2. In the Supabase SQL Editor, run the migration files in `supabase/migrations/` in filename order. For an existing project, run any migration you have not applied yet.
3. In `index.html`, confirm `window.VCC_SUPABASE_URL` and `window.VCC_SUPABASE_ANON_KEY` match this project's **Project URL** and **publishable key** (or legacy anon key). These values are visible in the browser; never put a `service_role` or secret key in this file.
4. Host the site over HTTPS. Candidates submit applications through the public form. There is no organizer login or application list on the website.

Applications start as `pending`. Review and update statuses in the Supabase SQL Editor; use the accepted-team export query below to prepare a sheet for HR. The form collects a team leader email and private member contact details. Direct table access remains restricted for website visitors.

The registration form currently accepts new applications only; there is no public edit/cancel flow. Accepted teams are not emailed automatically. For a live public form, consider adding CAPTCHA/rate limiting and a privacy/retention notice for contact data.

## Review applications

Use the Supabase SQL Editor to inspect applications:

```sql
select id, name, status, created_at
from public.teams
order by created_at desc;
```

New applications have `status = 'pending'`; existing `selected` and `not_selected` statuses are migrated to `accepted` and `refused`. Leader email addresses are stored in `public.teams.leader_email`; member details are in `public.team_members`. Direct table access is intentionally restricted for website visitors.

If registration reports success but this query returns no rows, confirm the dashboard project matches `VCC_SUPABASE_URL` in `index.html`. If the form reports an error, check that the migration was run on that same project and use the exact form error to diagnose the failed RPC.

## Select teams and export accepted teams for HR

The public website does not expose organizer tools. In the Supabase SQL Editor, mark chosen application IDs as accepted or refused. To accept a batch without exceeding the 10-team limit, replace the example ID(s) and run:

```sql
do $$
declare
  selected_ids uuid[] := array['00000000-0000-0000-0000-000000000000']::uuid[];
  accepted_count integer;
  new_acceptances integer;
begin
  perform pg_advisory_xact_lock(71024, 1);
  select count(*) into accepted_count
  from public.teams
  where status = 'accepted';
  select count(*) into new_acceptances
  from public.teams
  where id = any(selected_ids) and status <> 'accepted';
  if accepted_count + new_acceptances > 10 then
    raise exception 'You can accept no more than 10 teams';
  end if;
  update public.teams set status = 'accepted'
  where id = any(selected_ids);
end $$;
```

To refuse applications, update their status to `refused` in the SQL Editor.

Run this query to produce one spreadsheet row per accepted team. Use **Download as CSV** in the Supabase results panel and send that file to HR manually:

```sql
select
  t.name as crew_name,
  t.leader_email,
  t.created_at as applied_at,
  m1.name as member_1_name, m1.contact as member_1_contact,
  m2.name as member_2_name, m2.contact as member_2_contact,
  m3.name as member_3_name, m3.contact as member_3_contact,
  m4.name as member_4_name, m4.contact as member_4_contact
from public.teams t
left join public.team_members m1 on m1.team_id = t.id and m1.slot = 1
left join public.team_members m2 on m2.team_id = t.id and m2.slot = 2
left join public.team_members m3 on m3.team_id = t.id and m3.slot = 3
left join public.team_members m4 on m4.team_id = t.id and m4.slot = 4
where t.status = 'accepted'
order by t.created_at;
```

The email-tracking migration remains in history for installations that may have applied it. Apply `20261204190000_remove_acceptance_email_tracking.sql` to remove its unused table and functions. No email API, OAuth client, or email secrets are required.

## Alternative: deploy with Cloudflare Pages

The site is static, so Cloudflare Pages can host it without a build tool or a paid domain. The resulting address will be `https://<project-name>.pages.dev`; Supabase continues to provide the backend. These steps create a Pages deployment. Your current public address uses `workers.dev`, so do not follow this section unless you intentionally want to create a separate Pages site; update and redeploy the existing Worker instead.

1. Make sure all migrations in `supabase/migrations/` have been applied to the Supabase project, including the status and leader-email migrations and the migration that hides the public team roster. Apply database migrations before deploying frontend changes that depend on them.
2. Create a GitHub repository for this project. A private repository is fine. From PowerShell opened in the project folder, run the following after replacing the GitHub username and repository URL:

   ```powershell
   git init
   git add .
   git commit -m "Prepare first-edition event site"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/vice-city-cuts.git
   git push -u origin main
   ```

3. In the Cloudflare dashboard, open **Workers & Pages**, choose **Create application**, continue to **Pages**, and select **Import an existing Git repository**. Connect GitHub and select the repository.
4. Configure the deployment:
   - Production branch: `main`
   - Framework preset: none
   - Build command: leave blank
   - Build output directory: `.`
   - Root directory: leave the default (the repository root)
5. Deploy and open the `*.pages.dev` address Cloudflare provides. Test the home page and candidate registration form.
6. Confirm the Supabase project URL and publishable key in `index.html` are correct. These browser-visible values are expected; never put a `service_role` or secret key in frontend files.

The GitHub integration automatically redeploys when you push changes to the production branch. You can connect a custom domain later, but it is not required for the free `pages.dev` address.

## Island artwork and optional video

The hero uses `assets/palau-island.jpg`, a photograph of Jellyfish Lake in Palau by Lukas, licensed under [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) and sourced from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Jellyfish_Lake_aerial_(March_2008).jpg). Its footer credit is required by the license. Drifting mist, a pulsing beacon, section reveals, and a slow camera move add atmosphere; motion is reduced for visitors who prefer reduced motion.

To replace the artwork with a video you are authorized to use, add it at `assets/island-background.mp4` and set `VIDEO_SRC: "assets/island-background.mp4"` in `script.js`. Do not download, host, or embed show footage unless you have permission to use it.

The fixed ambience control loops `assets/forest-wind-quiet-loop.wav`, a 16-bit PCM clip containing only the quieter opening (first 5 seconds) and ending (from 71 seconds) of the supplied 81-second “Forest ambiance on a windy day” recording by dobroide from [Freesound #476183](https://freesound.org/people/dobroide/sounds/476183/). Include this asset when deploying. Playback is set to 4% volume and 0.82× speed, which lowers the pitch. Use HTTP/HTTPS to test the page; opening `index.html` directly as a local file cannot play the ambience.
