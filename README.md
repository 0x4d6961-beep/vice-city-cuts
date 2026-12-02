# VICE CITY CUTS – event site

Run the site through a local or hosted web server (for example, VS Code Live Server). The backend requires a Supabase project.

VICE CITY CUTS is a first-edition event created by WaveZ Club under the Electrical Department at Djilali Liabes University (University Campus). The club logo is the PNG image in the project root and is displayed in the About section.

| File | What to edit |
|---|---|
| `index.html` | Text, schedule, headings, and Supabase project URL/publishable key |
| `styles.css` | Colors (`:root` variables at the top), fonts, animations |
| `script.js` | `CONFIG` at the top: event date, members per team, background video |
| `supabase/migrations/` | Database schema, RPC functions, and access controls |

## Supabase setup

1. Create a Supabase project.
2. In the Supabase SQL Editor, run the migration files in `supabase/migrations/` in filename order. For an existing project, run any migration you have not applied yet.
3. In `index.html`, confirm `window.VCC_SUPABASE_URL` and `window.VCC_SUPABASE_ANON_KEY` match this project's **Project URL** and **publishable key** (or legacy anon key). These values are visible in the browser; never put a `service_role` or secret key in this file.
4. In Supabase Authentication settings, enable email/password sign-in and disable public sign-ups. Create each organizer account in the Supabase dashboard.
5. Grant organizer access to each account in the SQL Editor, replacing the UUID with that user's Auth UID:

   ```sql
   insert into public.admin_users (user_id)
   values ('00000000-0000-0000-0000-000000000000');
   ```

6. Host the site over HTTPS. Open `?admin` on the site to access the organizer sign-in and selection panel.

All team applications are accepted. Applications start as `pending`; organizers can select or decline them. The database enforces a maximum of 10 selected teams. Applications and selected team names are not displayed publicly; only authenticated organizers can review them, including private phone/email fields. The browser does not access the tables directly.

The registration form currently accepts new applications only; there is no public edit/cancel flow. For a live public form, consider adding CAPTCHA/rate limiting and a privacy/retention notice for contact data.

## Check submitted applications

Use the Supabase SQL Editor (not the browser's anonymous API) to inspect applications:

```sql
select id, name, status, created_at
from public.teams
order by created_at desc;
```

New applications have `status = 'pending'`. Their four member records are in `public.team_members`. Direct table access is intentionally restricted for website visitors; the organizer panel reads private contact details through an authenticated database function.

If registration reports success but this query returns no rows, confirm the dashboard project matches `VCC_SUPABASE_URL` in `index.html`. If the form reports an error, check that the migration was run on that same project and use the exact form error to diagnose the failed RPC.

## Deploy for free with Cloudflare Pages

The site is static, so Cloudflare Pages can host it without a build tool or a paid domain. The resulting address will be `https://<project-name>.pages.dev`; Supabase continues to provide the backend.

1. Make sure all migrations in `supabase/migrations/` have been applied to the Supabase project, especially the migration that hides the public team roster.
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
5. Deploy and open the `*.pages.dev` address Cloudflare provides. Test the home page, registration, and the organizer panel at `?admin`.
6. Confirm the Supabase project URL and publishable key in `index.html` are correct. These browser-visible values are expected; never put a `service_role` or secret key in frontend files.

The GitHub integration automatically redeploys when you push changes to the production branch. You can connect a custom domain later, but it is not required for the free `pages.dev` address.

## Background film

The hero defaults to the animated original Leonida/Vice City-inspired illustration in `vice-city-background.svg`, with drifting clouds, moving traffic lights, and a slow cinematic camera move. It is original artwork, not GTA VI footage or Rockstar artwork. Motion is reduced automatically for visitors who prefer reduced motion.
To use your own video instead, put it at `assets/background.mp4` and set `VIDEO_SRC: "assets/background.mp4"` in `script.js`. Only use footage you have rights to.
