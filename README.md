# BEHIND THE LENS — Short Film Challenge

A static registration website for BEHIND THE LENS, Wavez Club's short-film challenge, hosted at the Faculty of Electrical Engineering, Djillali Liabes University, Sidi Bel Abbès. Check-in is at 08:30 AM, the opening ceremony and theme reveal run from 09:00 to 10:00 AM, and crews script and film from 10:00 AM to 04:00 PM. Off-campus filming is allowed only with an organizer accompanying the crew. All crews must return to the event base by 04:00 PM; a late return means disqualification. The 04:00–05:00 PM block is reserved for editing and export, followed by the closing ceremony at 05:00 PM. Each four-person crew submits an original film between one and two minutes long, inclusive.

## Project files

| File | Purpose |
|---|---|
| `index.html` | Challenge content, registration fields, and public Supabase URL/key |
| `styles.css` | Responsive video-editing studio design and timeline motifs |
| `script.js` | Countdown, form validation, and registration RPC |
| `Gemini_Generated_Image_m6erllm6erllm6er.jfif` | Home hero background image |
| `assets/focus-cursor.svg` | Editing-style focus cursor |
| `supabase/migrations/` | Database schema, registration RPC, access controls, and status migrations |

The visual design uses the black, turquoise, and celestial-green studio palette with an editing timeline, viewfinder details, and timecode labels. The home background shifts with page scrolling, and the title has a projector-style light sweep. The startup screen animates V1/A1 tracks assembling an edit. There is no music or looping audio; a one-shot shutter is requested at launch (deferred until the first gesture if autoplay is blocked), with short field-click and registration cues.

## Supabase setup

1. Create a Supabase project.
2. In its SQL Editor, apply the migrations in `supabase/migrations/` in filename order. For an existing project, apply only migrations not already recorded as applied.
3. Confirm `window.VCC_SUPABASE_URL` and `window.VCC_SUPABASE_ANON_KEY` in `index.html` match the project URL and publishable key. These browser-visible values are expected. Never place a `service_role` or other secret key in frontend files.
4. Serve the site over HTTP/HTTPS and submit a test registration. The public website uses the `register_team` RPC; applicant tables remain private to organizers.

The public form accepts new registrations only and does not provide an edit/cancel flow. It collects the crew name, crew lead email, and four members' names and contacts. Instagram and portfolio links are optional. Add appropriate privacy/retention information and abuse protection before broad public promotion.

## Review registrations and export accepted crews

Use the Supabase SQL Editor (not the public website) to review private applications:

```sql
select id, name, leader_email, status, created_at
from public.teams
order by created_at desc;
```

Member details are in `public.team_members`. Registrations start as `pending`. Organizers can update the selected application IDs to `accepted` or `refused` in the SQL Editor. The database limits accepted teams to 10.

To export accepted crew details for HR, run this query and download the result as CSV:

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

No automatic email delivery is configured; organizers send the exported list to HR themselves. The email-tracking cleanup migration is retained for projects that applied the historical email-tracking migration.

## Deploy with Cloudflare Pages

This site is static and needs no build step:

1. Push the repository to GitHub and connect it to Cloudflare Pages.
2. Select the production branch (`main`), choose no framework preset, leave the build command blank, and use `.` as the build output directory.
3. Deploy, then test the registration form on the HTTPS deployment.

If GitHub access is not available in Cloudflare, an authorized account admin must connect the repository/integration or deploy the static files using an approved method. Do not expose Supabase secrets during deployment.
