# TSMS — Tanzania Schools Management System

TSMS is a multi-school management platform for Tanzanian schools, covering student records,
attendance, academics, staff, fees, invoicing, reporting, and SMS workflows.

## Features

- School owner and school administrator accounts
- Supabase authentication and school-level access
- Student admission and academic profiles
- Custom classes, streams, combinations, and dormitories
- Attendance and examination records
- Class timetables with manual editing and Excel import
- Annual school calendar with manual editing and Excel import
- Staff account provisioning and role permissions
- Fee structures and student invoicing
- Supabase-backed persistent school data
- Passport and staff profile photo uploads
- CSV reporting exports

## Production setup

1. Apply the Supabase migrations in `database/supabase/`.
2. Configure Supabase environment variables in Render.
3. Set the Cloudflare Images variables for profile uploads.
4. Deploy the repository using `render.yaml`.

See `deployment/ONLINE_DEPLOYMENT.md` for deployment details.


Yes—that’s a common onboarding flow:

Show the school’s authorized representative the service terms and DPA, with links to read or download them.
Require an unticked “I agree” checkbox before they continue.
Record the school, representative’s name and role, timestamp, and exact document versions accepted; keep a copy available to download.
Don’t let the school upload or manage real student records until the agreement is accepted.
That school agreement is separate from privacy information or consent required for students and parents. Have a Tanzanian lawyer confirm the wording and whether this electronic acceptance method is suitable.
