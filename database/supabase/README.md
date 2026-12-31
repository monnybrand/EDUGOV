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

School academic terms and identifier formats are stored in `schools.profile`.
The `202612260005_school_customization.sql` migration adds school-scoped unique
indexes for student admission numbers and generated staff numbers.


Staff account ban/deactivate in Supabase without profile deletion
Password reset/offboarding action from the administrator UI
Parent/guardian consent fields during admission
Uniform audit coverage for every exam, attendance, fee, and staff mutation
AES-GCM or external secret-vault encryption instead of the current secret-encryption implementation

## Automated production backups and restore rehearsal

The `.github/workflows/supabase-backup.yml` workflow creates an encrypted
logical dump of the Supabase `public` schema daily and uploads it to a
Cloudflare R2 bucket. It removes backup objects older than 30 days. Each Sunday
and on manual workflow dispatch, it also decrypts the latest dump and restores
it into a disposable PostgreSQL instance, then checks that the core school
tables exist.

Configure these GitHub Actions repository secrets:

- `SUPABASE_DB_URL`: the Supabase database connection string (use the direct
  connection or a session pooler URL compatible with `pg_dump`).
- `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, and
  `R2_SECRET_ACCESS_KEY`: an R2 bucket and scoped S3-compatible credentials.
- `BACKUP_AGE_IDENTITY`: the private age identity used only by the restore job.

Create an age key pair locally with `age-keygen -o backup-key.txt`. Store the
public recipient printed by the command as the GitHub Actions repository
variable `BACKUP_AGE_RECIPIENT`; store the complete private identity file as
the `BACKUP_AGE_IDENTITY` secret. Do not commit or share the private key. The
optional `R2_BACKUP_PREFIX` repository variable defaults to `edugov`.

The workflow requires the GitHub-hosted runner to reach the database and R2.
The R2 credential should be limited to the selected bucket. Failed dump,
encryption, upload, decryption, or restore steps fail the workflow; configure
GitHub Actions failure notifications and periodically confirm that successful
backup artifacts are present in R2.

This external logical backup covers application objects and data in `public`;
it does not back up Supabase Auth users, Storage objects, or project settings.
Enable Supabase-managed backups/PITR appropriate to the project plan as well.
The restore rehearsal validates the public database schema against disposable
PostgreSQL with minimal Auth-schema stubs; it does not restore a production
project or validate Supabase Auth/Storage recovery.

## Shared student/guardian portal

Apply `202612260002_student_portal.sql` after the earlier migrations. It adds
`student_portal_accounts`, allows `student` and `parent` membership roles, and
restricts portal-read access to the mapped student and appropriate fee/
attendance/exam records. Passwords are held only by Supabase Auth and never in
the mapping or JSON record tables.

Administrators, owners, and receptionists can activate an account from student
registration. The username is based on the student's first name with a numeric
suffix when needed. The server generates a cryptographically random temporary
password and returns it once in the activation response so the school can share
it securely with the student and guardian. Students must choose a new password
of at least 8 characters before using portal features. The guardian phone
remains contact data only. For accounts activated under the previous
surname-and-enrollment-year password scheme, use the portal access reset action
to issue a new random password.

Apply `202612300003_enforce_portal_password_change.sql` after the other
Supabase migrations. It requires existing active portal accounts to change
their password at next sign-in, marks newly activated/reset accounts the same
way, and blocks direct portal reads until the password is changed. The user
is signed in again with the new password automatically; if that fails, they can
sign in again manually.

## Platform payment and SMS gateways

Apply `202612260003_platform_gateways.sql` to add the system-owner-managed
ClickPesa subscription gateway and SMS gateway settings. The table has RLS
enabled and no authenticated-user policies; only the server service role can
read or write it. Set `SIMS_ENCRYPTION_KEY` on the server before saving gateway
credentials. The application encrypts provider credentials and webhook secrets
before persisting them, and never returns them to the browser.

The System Owner can select one active SMS provider: Meseji, DARSMS, Africa's
Talking, Twilio, or NewHope. Configure that provider's sender ID and required
credentials in Platform gateway settings; SMS tests send a real message and
may incur provider charges. Additional providers require an implementation
against that provider's API documentation. School fee-payment gateway
credentials remain separately configured by each school administrator.

Provider credentials are:
- Meseji: API key and registered sender ID.
- DARSMS: API key and approved sender ID.
- Africa's Talking: API key, account username, and registered sender ID.
- Twilio: Account SID, auth token, and a valid From number or sender ID.
- NewHope: API key, secret key, and approved sender ID (maximum 11 characters).

Only the selected provider is used for new sends; there is no automatic
failover. Existing Beem configurations must be replaced with a supported
provider in System Owner gateway settings before school SMS can be sent. No
database migration is needed to change the selected provider.

DARSMS requests use the documented `https://dev.darsms.co.tz/api/v1` base URL,
the `X-API-Key` header, and the `/integrations/sms/send` endpoint. Confirm with
DARSMS that this development-host URL is the correct endpoint for the account
before sending production messages.

NewHope requests use `https://sms.newhope.co.tz/v1/sms/send/` over HTTPS with
`Authorization: ApiKey API_KEY:SECRET_KEY` (see
https://sms.newhope.co.tz/docs/). The integration sends one recipient per API
request and spaces requests to stay below NewHope's published 200
requests-per-minute limit. NewHope's API documentation covers SMS, not WhatsApp;
the platform's WhatsApp channel remains Meta Cloud API.

Apply `202612260004_sms_tracking_audit.sql` after the gateway migration to
enable persistent school SMS usage/history and platform audit events. SMS
payloads are encrypted with `SIMS_ENCRYPTION_KEY`; keep that server key stable
so failed SMS jobs can be retried.

Apply `202612270001_academic_master_marks_review.sql` after the existing
migrations to add the `academic_master` membership role and constrain teacher
exam-record writes to the authenticated server endpoint, where class, subject,
student enrollment, score, and approval status are validated. Academic masters
can read student and exam records; mark approval is performed by that endpoint,
not by direct client writes. Teachers must use the application server for exam
record saves; direct Supabase exam-record writes are denied by row-level security.

Apply `202612280001_tenant_record_isolation.sql` after the marks-review
migration. It restores student/guardian reads only for the linked portal
account, and narrows school-record reads to the user's assigned staff role.
The application also replaces all school-scoped client state on every
authenticated school switch, including collections that are empty for the new
school.

Apply `202612280002_repair_school_member_role_check.sql` if staff membership
creation fails with a `school_members_role_check` constraint error. It restores
the supported owner, administrator, staff, student, and parent role values.

Apply `202612300004_enforce_package_entitlements.sql` after the other
migrations. It prevents school owners from changing their own package in the
school profile, enforces package-specific attendance, exam, and planning access
in Supabase row-level security, and applies admin/staff seat caps to direct
membership changes as well as application-created accounts. Package changes
must come through the System Owner or verified subscription activation.
Growth includes attendance, exam marks, timetables, calendar, online payments,
advanced reporting, and up to 500 SMS recipients per month. Enterprise adds
WhatsApp messaging and removes the SMS and seat caps. Starter includes the
core student, fee, manual-payment, and basic-reporting features.

Apply `202612300005_enforce_subscription_entitlement_status.sql` after the
package-entitlement migration. It blocks school record and API access for
suspended, pending, expired, and elapsed-trial schools; protects subscription
status and billing dates from school-owner profile edits; and preserves the
subscription page's ability to view payment history and start a renewal.
Paid subscriptions require a future `subscriptionEndsAt`. Trials use
`trialEndsAt`, or `schools.created_at + 30 days` when no trial end was saved.
System Owner changes and verified payment activation remain trusted update
paths. Apply this migration before relying on subscription expiry enforcement.

Apply `202612310001_platform_package_plans.sql` to persist the shared package
display names and monthly prices. The System Owner can rename a plan and change
its price; the new catalog is served to all schools and new/renewal checkout
amounts are calculated from the saved server-side prices. Internal package keys
remain stable so entitlement checks and existing school assignments are not
changed by a display-name edit. Active paid subscription terms are not repriced.
The package table has RLS enabled without user policies and is accessed through
the application server's service role.

Apply `202612310002_platform_support_contact.sql` to store the customer-support
details configured by the System Owner. The public support page reads these
details through the application server; the table has RLS enabled without user
policies and is accessible through the server's service role only.

Apply `202612310003_system_error_events.sql` to enable the System Owner's
operational error log. The server stores HTTP 5xx failures and authenticated
browser exceptions with a sanitized summary, endpoint or screen, timestamp,
and request ID. Request bodies, passwords, tokens, and stack traces are not
stored. Events older than 90 days are pruned. Keep hosting-provider logs
available to correlate request IDs with server diagnostics. The table has RLS
enabled without user policies and can be accessed only through the server's
service role.

Apply `202612310004_trial_preview_and_access.sql` before deploying the trial
onboarding change. New school registrations are persisted as a 30-day Trial,
not as an assigned paid package. Trial access includes a capped preview of
attendance, exams, planning, SMS (50/month), and WhatsApp (5 recipients per
message); online payments and unlimited capacity remain paid-plan features.
The migration enforces trial entitlement and seat limits in database policies
and protects the trial dates from school-side changes. System Owner monthly
recurring revenue is based only on active subscriptions with confirmed paid
records; yearly payments are normalized to a monthly amount.

System Owner school-account password recovery sends a Supabase Auth recovery
email to a school owner/admin account linked by membership. Configure Supabase Auth email
delivery and set `FRONTEND_ORIGIN` to the app URL; add its
`/?password_recovery=1` URL to Supabase's allowed redirect URLs. The recipient
sets the password after opening the recovery link.

The school subject checklist is stored in `schools.profile.availableSubjects`.
The academic-write endpoint validates marks against the current offered-subject
list and writes a school-scoped audit event alongside each successful academic
record update. School administrators can refresh and export that audit history.

The SMS test sends a real one-recipient message and may incur provider charges.
Live ClickPesa credential verification additionally uses the optional
`CLICKPESA_TEST_URL` server setting; without it, the owner page reports that
credentials are present but cannot verify them live.

## Platform-owner access and fee-payment webhooks

System Owner access is granted only by the trusted Supabase Auth
`app_metadata.role = system_owner` claim. Before deploying a version that
enforces this check, use a trusted Supabase Admin API operation or the
restricted Supabase SQL editor to set that claim for the verified owner user
ID. Never set it from the browser or from user-editable metadata. Existing
accounts that only have `user_metadata.role = system_owner` must be migrated
before deployment, and the owner must sign in again to receive a token with
the updated claim.

To provision an existing owner, first verify their Auth user UUID and email in
the Supabase Dashboard, then run this in the restricted SQL editor with that
exact UUID:

```sql
UPDATE auth.users
SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb)
  || jsonb_build_object('role', 'system_owner')
WHERE id = '<VERIFIED_AUTH_USER_UUID>';
```

Confirm exactly one row was updated. Do not expose a service-role key or run
this update from client-side code.

ClickPesa fee-payment webhooks require an HMAC-SHA256 signature and a configured
secret. Set it in Platform gateway settings or configure
`CLICKPESA_WEBHOOK_SECRET` / `CLICKPESA_CHECKSUM_SECRET` in the server
environment. Webhooks are rejected if the secret or Supabase service
configuration is missing, or if the signature is absent or invalid. Keep the
secret private and configure the same value with ClickPesa.

## Enterprise WhatsApp messaging

Apply `202612300002_platform_whatsapp_gateway.sql` after the platform gateway
migration. Set `SIMS_ENCRYPTION_KEY` before saving the WhatsApp Cloud API
configuration. The System Owner configures one shared Meta phone number,
access token, and approved utility template. The template must have exactly two
body parameters in this order: school name and message. The access token is
encrypted at rest and is never returned to the browser.

Only Enterprise schools can send WhatsApp messages. The sender must confirm
that each recipient opted in; Meta requires recipient opt-in and an approved
template for these business-initiated messages. The owner test also sends a
real message and may incur charges. A successful response means Meta accepted
the request, not that the message was delivered. WhatsApp delivery receipts
and persistent WhatsApp message history are not currently implemented.