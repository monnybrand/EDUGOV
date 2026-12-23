# Supabase migration and provisioning runbook

Apply SQL files in lexical order with the Supabase CLI or SQL editor. The same
logical version is represented by `database/migrations/0001_initial.sql` for
SQLite and `202612230001_initial.sql` for Supabase; do not edit an applied
migration. Add a new file for every schema change in both locations when it
affects the shared data contract.

## First owner and staff accounts

1. Have the school owner sign up with Supabase Auth.
2. As that authenticated owner, call `rpc('bootstrap_school', { p_school_id,
   p_profile })`. It creates the school and the first `school_members` row
   atomically.
3. Each staff member signs up with Supabase Auth.
4. An owner or admin calls `rpc('provision_school_member', { p_school_id,
   p_auth_user_id, p_role })`. Never expose the Supabase service-role key in
   the browser.

The supplied RLS policies use `school_members` as the tenancy boundary. Verify
an owner, a staff member, and an unrelated user before importing real records.

## SQLite export/import rehearsal

`GET /api/owner/backup` creates a versioned JSON export. To restore it to the
local loopback server, post it back with an explicit confirmation:

```sh
curl -X POST http://127.0.0.1:8787/api/owner/restore \
  -H 'Content-Type: application/json' \
  -d '{"confirm":"RESTORE","backup":{...exported backup...}}'
```

Restore replaces all local school records and subscription payments, but never
exports payment-provider credentials. Rehearse on a copy of the SQLite file
before using a production backup.

## JSON record mapping

| SQLite | Supabase |
| --- | --- |
| `schools.profile_json` | `schools.profile` |
| `school_records.payload_json` | `school_records.payload` |
| `school_records.school_id` | `school_records.school_id` |
| `subscription_payments` | `subscription_payments` |

The payload column is a transitional transport format. Normalize students,
invoices/transactions, and attendance into relational tables before building
cross-school reporting or high-volume operational reporting.
