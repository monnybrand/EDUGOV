# Online deployment: Render + Supabase + Cloudflare Images

Render hosts the complete application as one Web Service:

| Component | Provider | Configuration |
| --- | --- | --- |
| Web frontend and API | Render Web Service | `render.yaml` |
| Authentication and application database | Supabase | `database/supabase/*.sql` |
| Student/staff profile photos | Cloudflare Images | direct-upload endpoint |

## 1. Create Supabase

Create a production project, then apply **all** migrations in
`database/supabase/` in lexical order, starting with
`202612230001_initial.sql` and `202612230002_access_and_constraints.sql`.
Applying only those first two migrations leaves later features and access
controls unavailable. In Auth settings, set the Site URL to the Render URL and
add the Render production/preview URLs to Redirect URLs. Enable email/password
sign-in and configure a real SMTP sender before inviting real staff.

## 2. Deploy the application on Render

Connect this repository and create a **Web Service** using `render.yaml`. The
service builds the Vite frontend, serves it from `dist`, and starts the Express
API on the same public domain. Set these Render environment variables:

```text
NODE_ENV=production
FRONTEND_ORIGIN=https://your-render-service.onrender.com
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
CLOUDFLARE_IMAGES_TOKEN=an_images_write_token
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
VITE_CLOUDFLARE_IMAGES_HASH=your_cloudflare_images_delivery_hash
```

Also copy the provider secrets already listed in `.env.example` only when those
services are enabled. Do not set `SIMS_DATABASE_PATH` in production: Render's
local filesystem is not a durable primary database. `VITE_` variables are
public browser configuration; never expose the Supabase service-role key or the
Cloudflare Images token.

For administrator password recovery, configure Supabase Auth email delivery
and add `https://your-render-service.onrender.com/?password_recovery=1` to the
project's allowed redirect URLs.

Apply `202612310003_system_error_events.sql` to enable durable System Owner
error logs. The application records server HTTP 5xx failures and authenticated
browser exceptions with sanitized summaries, route/screen, timestamp, and
request ID. It does not store request bodies, passwords, tokens, or stack
traces. Keep Render server logs enabled to correlate an event's request ID with
the underlying platform diagnostic details.

Apply `202612310004_trial_preview_and_access.sql` before deploying the trial
onboarding change. It marks new registrations as a 30-day free trial and
enforces capped preview entitlements and seat limits. The System Owner's
monthly revenue metric counts active subscriptions with confirmed paid records
only; yearly payments are normalized to monthly recurring revenue.

## 3. Cloudflare Images

Create an API token restricted to **Account / Cloudflare Images / Edit**. The
API creates one-time upload URLs, so browsers upload files directly without
seeing that token. Configure the Images delivery hash in Render and use signed
URLs if student photos must not be publicly readable.

## Release gate

Before importing real records, test three accounts: school owner, authorized
staff, and an unrelated user. The unrelated user must receive no school data.
Then rehearse a SQLite export/restore and import a copy into Supabase in a
non-production project.
