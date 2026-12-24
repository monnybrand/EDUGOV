# EduGov Tanzania - School Management System

EduGov Tanzania is a multi-school management platform for student records,
attendance, academics, staff, fees, invoicing, reporting, and SMS workflows.

## Features

- School owner and school administrator accounts
- Supabase authentication and school-level access
- Student admission and academic profiles
- Custom classes, streams, combinations, and dormitories
- Attendance and examination records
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
