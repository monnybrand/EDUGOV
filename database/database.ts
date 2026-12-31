import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SmsProvider } from '../src/lib/smsProvider';
import type { PackageName, PackagePlanSetting } from '../src/lib/packages';
import type { SupportContactSettings } from '../src/lib/supportContact';

export type SubscriptionPayment = {
  id: string;
  schoolId: string;
  packageName: string;
  provider: 'clickpesa' | 'pesapal' | 'malipo' | 'azampay' | 'selcom';
  billingCycle: 'monthly' | 'yearly';
  amount: number;
  currency: 'TZS';
  status: 'pending' | 'paid' | 'failed';
  createdAt: string;
  paidAt?: string;
  providerReference?: string;
};

export type PlatformGatewayConfig = {
  payment_provider: 'clickpesa' | 'pesapal' | 'selcom' | 'azampay' | 'malipo';
  payment_environment: 'sandbox' | 'live';
  payment_connection_status: 'not_tested' | 'connected' | 'disconnected' | 'unsupported';
  payment_last_tested_at: string;
  payment_merchant_id: string;
  payment_api_key_encrypted: string;
  payment_client_id: string;
  payment_checkout_url: string;
  payment_webhook_url: string;
  payment_webhook_secret_encrypted: string;
  sms_provider: SmsProvider;
  sms_api_key_encrypted: string;
  sms_sender_id: string;
  sms_api_base_url: string;
  whatsapp_config_encrypted: string;
  updated_at: string;
};

export type SmsMessageRecord = {
  id: string;
  school_id: string;
  created_by?: string;
  provider_batch_id?: string;
  recipient_count: number;
  status: 'queued' | 'sent' | 'delivered' | 'partial' | 'failed' | 'unknown';
  encrypted_payload: string;
  error_message?: string;
  retry_of?: string;
  created_at: string;
  updated_at: string;
};

export type PlatformAuditEvent = {
  id: string;
  actor_user_id?: string;
  actor_email: string;
  action: string;
  details: string;
  created_at: string;
};

export type SystemErrorEvent = {
  id: string;
  source: 'server' | 'browser';
  request_id: string;
  method: string;
  endpoint: string;
  status_code?: number;
  summary: string;
  screen: string;
  actor_user_id?: string;
  created_at: string;
};

const collections = [
  'students',
  'staff',
  'feeStructure',
  'invoices',
  'transactions',
  'attendanceRecords',
  'examRecords',
  'classTimetables',
  'schoolCalendar',
  'libraryBooks',
  'libraryLoans',
  'users',
  'notifications',
  'auditLogs'
] as const;

export type DataSnapshot = {
  school: Record<string, unknown>;
} & Record<typeof collections[number], Record<string, unknown>[]>;

export type DatabaseBackup = {
  formatVersion: 1;
  createdAt: string;
  snapshots: DataSnapshot[];
  subscriptionPayments: SubscriptionPayment[];
};

const databasePath = path.resolve(process.env.SIMS_DATABASE_PATH || './data/sims-local.sqlite');
fs.mkdirSync(path.dirname(databasePath), { recursive: true, mode: 0o700 });

export const database = new DatabaseSync(databasePath);
database.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
database.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
const migrationsDirectory = fileURLToPath(new URL('./migrations/', import.meta.url));
const appliedMigrations = new Set((database.prepare('SELECT version FROM schema_migrations').all() as { version: string }[]).map(row => row.version));
for (const migration of fs.readdirSync(migrationsDirectory).filter(file => /^\d+_.+\.sql$/.test(file)).sort()) {
  const version = migration.slice(0, -4);
  if (appliedMigrations.has(version)) continue;
  database.exec('BEGIN IMMEDIATE');
  try {
    database.exec(fs.readFileSync(path.join(migrationsDirectory, migration), 'utf8'));
    database.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(version);
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
fs.chmodSync(databasePath, 0o600);

const recordCollections = collections as readonly string[];

const loadSnapshotForSchool = (schoolId: string, profileJson: string): DataSnapshot => {
  const snapshot = { school: JSON.parse(profileJson) } as DataSnapshot;
  recordCollections.forEach(collection => {
    snapshot[collection as typeof collections[number]] = [];
  });

  const rows = database.prepare('SELECT collection, payload_json FROM school_records WHERE school_id = ? ORDER BY created_at').all(schoolId) as { collection: string; payload_json: string }[];
  rows.forEach(row => snapshot[row.collection as typeof collections[number]].push(JSON.parse(row.payload_json)));
  return snapshot;
};

export const loadDataSnapshot = (): DataSnapshot | null => {
  const schoolRow = database.prepare('SELECT id, profile_json FROM schools ORDER BY updated_at DESC LIMIT 1').get() as { id: string; profile_json: string } | undefined;
  return schoolRow ? loadSnapshotForSchool(schoolRow.id, schoolRow.profile_json) : null;
};

export const createDatabaseBackup = (): DatabaseBackup => {
  const schools = database.prepare('SELECT id, profile_json FROM schools ORDER BY id').all() as { id: string; profile_json: string }[];
  return {
    formatVersion: 1,
    createdAt: new Date().toISOString(),
    snapshots: schools.map(school => loadSnapshotForSchool(school.id, school.profile_json)),
    subscriptionPayments: listSubscriptionPayments()
  };
};

const validateDataSnapshot = (snapshot: DataSnapshot): void => {
  const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

  if (!snapshot || typeof snapshot !== 'object' || !snapshot.school || typeof snapshot.school !== 'object') {
    throw new Error('A school profile is required.');
  }
  if (typeof snapshot.school.id !== 'string' || !snapshot.school.id.trim() || snapshot.school.id.length > 120) {
    throw new Error('School id must be a non-empty string of at most 120 characters.');
  }
  if (!Array.isArray(snapshot.school.classLevels)) throw new Error('School classLevels must be an array.');
  if (snapshot.school.academicTerms !== undefined) {
    if (!Array.isArray(snapshot.school.academicTerms) || snapshot.school.academicTerms.length === 0) {
      throw new Error('School academicTerms must contain at least one term.');
    }
    const termIds = new Set<string>();
    const termNames = new Set<string>();
    let feeShareTotal = 0;
    snapshot.school.academicTerms.forEach((term, index) => {
      if (!isRecord(term) || typeof term.id !== 'string' || !term.id.trim() || typeof term.name !== 'string' || !term.name.trim()) {
        throw new Error(`School academicTerms[${index}] requires an id and name.`);
      }
      const normalizedName = term.name.trim().toLocaleLowerCase();
      if (termIds.has(term.id) || termNames.has(normalizedName)) {
        throw new Error('School academic terms must have unique ids and names.');
      }
      if (typeof term.feeSharePercent !== 'number' || !Number.isFinite(term.feeSharePercent) || term.feeSharePercent < 0 || term.feeSharePercent > 100) {
        throw new Error(`School academicTerms[${index}] has an invalid fee share.`);
      }
      if (term.feeDueDate !== undefined && typeof term.feeDueDate !== 'string') {
        throw new Error(`School academicTerms[${index}] has an invalid fee due date.`);
      }
      termIds.add(term.id);
      termNames.add(normalizedName);
      feeShareTotal += term.feeSharePercent;
    });
    if (Math.abs(feeShareTotal - 100) > 0.01) {
      throw new Error('School academic term fee shares must total 100%.');
    }
  }
  if (snapshot.school.identifierSettings !== undefined) {
    const settings = snapshot.school.identifierSettings;
    if (!isRecord(settings)
      || typeof settings.studentPrefix !== 'string'
      || !settings.studentPrefix.trim()
      || typeof settings.staffPrefix !== 'string'
      || !settings.staffPrefix.trim()
      || typeof settings.includeYear !== 'boolean') {
      throw new Error('School identifierSettings must contain student and staff prefixes and a year setting.');
    }
  }

  const isIsoDate = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
  const isNonNegativeAmount = (value: unknown) => Number.isFinite(value) && Number(value) >= 0;
  const studentIds = new Set<string>();
  const admissionNumbers = new Set<string>();
  const staffNumbers = new Set<string>();

  collections.forEach(collection => {
    let records = snapshot[collection];
    if (records === undefined && (collection === 'classTimetables' || collection === 'schoolCalendar')) {
      (snapshot as unknown as Record<string, unknown>)[collection] = [];
      records = [];
    }
    if (!Array.isArray(records)) throw new Error(`Collection ${collection} must be an array.`);
    const ids = new Set<string>();
    records.forEach((record, index) => {
      if (!record || typeof record !== 'object' || Array.isArray(record)) {
        throw new Error(`${collection}[${index}] must be an object.`);
      }
      if (typeof record.id !== 'string' || !record.id.trim() || record.id.length > 200) {
        throw new Error(`${collection}[${index}] requires a non-empty id of at most 200 characters.`);
      }
      if (ids.has(record.id)) throw new Error(`${collection} contains duplicate id ${record.id}.`);
      ids.add(record.id);

      if (collection === 'students') {
        if (typeof record.firstName !== 'string' || !record.firstName.trim() || typeof record.lastName !== 'string' || !record.lastName.trim()) {
          throw new Error(`Student ${record.id} requires first and last names.`);
        }
        if (!['Female', 'Male'].includes(String(record.gender)) || !['Boarder', 'Day Scholar'].includes(String(record.category))) {
          throw new Error(`Student ${record.id} has an invalid gender or category.`);
        }
        if (typeof record.admissionNumber !== 'string' || !record.admissionNumber.trim()) throw new Error(`Student ${record.id} requires an admission number.`);
        const admissionNumber = record.admissionNumber.trim().toLocaleUpperCase();
        if (admissionNumbers.has(admissionNumber)) throw new Error(`Student admission number ${record.admissionNumber} is duplicated.`);
        if (!isIsoDate(record.dob) || !isIsoDate(record.dateEnrolled) || Date.parse(`${record.dob}T00:00:00Z`) > Date.now()) {
          throw new Error(`Student ${record.id} requires valid dates of birth and enrolment.`);
        }
        if (![record.totalFeesInvoiced, record.totalFeesPaid, record.balanceDue].every(isNonNegativeAmount)) {
          throw new Error(`Student ${record.id} has invalid fee totals.`);
        }
        studentIds.add(record.id);
        admissionNumbers.add(admissionNumber);
      }
      if (collection === 'staff') {
        if (typeof record.fullName !== 'string' || !record.fullName.trim() || typeof record.email !== 'string' || !record.email.includes('@')) {
          throw new Error(`Staff record ${record.id} requires a name and valid email.`);
        }
        if (record.staffNumber !== undefined) {
          if (typeof record.staffNumber !== 'string' || !record.staffNumber.trim()) {
            throw new Error(`Staff record ${record.id} has an invalid school staff number.`);
          }
          const staffNumber = record.staffNumber.trim().toLocaleUpperCase();
          if (staffNumbers.has(staffNumber)) throw new Error(`School staff number ${record.staffNumber} is duplicated.`);
          staffNumbers.add(staffNumber);
        }
      }
      if (collection === 'feeStructure') {
        if (typeof record.name !== 'string' || !record.name.trim() || !Number.isFinite(record.amountTzs) || Number(record.amountTzs) < 0) {
          throw new Error(`Fee item ${record.id} requires a name and non-negative amount.`);
        }
      }
      if (collection === 'invoices') {
        if (!Number.isFinite(record.amountTzs) || Number(record.amountTzs) <= 0 || !isNonNegativeAmount(record.paidAmountTzs) || !isNonNegativeAmount(record.balanceTzs) || !isIsoDate(record.dueDate)) {
          throw new Error(`Invoice ${record.id} has an invalid amount or balance.`);
        }
        if (Number(record.paidAmountTzs) + Number(record.balanceTzs) !== Number(record.amountTzs)) throw new Error(`Invoice ${record.id} totals do not reconcile.`);
      }
      if (collection === 'transactions' && (!Number.isFinite(record.amountTzs) || Number(record.amountTzs) <= 0)) {
        throw new Error(`Transaction ${record.id} must have a positive amount.`);
      }
      if (collection === 'attendanceRecords' && !['Present', 'Absent', 'Excused', 'Dispensary'].includes(String(record.status))) {
        throw new Error(`Attendance record ${record.id} has an invalid status.`);
      }
      if (collection === 'attendanceRecords' && !isIsoDate(record.date)) throw new Error(`Attendance record ${record.id} requires a valid date.`);
      if (collection === 'examRecords') {
        const ca = Number(record.continuousAssessment);
        const exam = Number(record.finalExamScore);
        const total = Number(record.totalScore);
        if (![ca, exam, total].every(Number.isFinite) || ca < 0 || ca > 30 || exam < 0 || exam > 70 || total !== ca + exam) {
          throw new Error(`Exam record ${record.id} must satisfy CA /30 + final exam /70 = total /100.`);
        }
      }
      if (collection === 'libraryBooks') {
        if (typeof record.title !== 'string' || !record.title.trim() || typeof record.author !== 'string' || !record.author.trim()) {
          throw new Error(`Library book ${record.id} requires a title and author.`);
        }
        if (!Number.isInteger(record.totalCopies) || Number(record.totalCopies) < 0 || !Number.isInteger(record.availableCopies) || Number(record.availableCopies) < 0 || Number(record.availableCopies) > Number(record.totalCopies)) {
          throw new Error(`Library book ${record.id} has invalid copy totals.`);
        }
      }
      if (collection === 'libraryLoans') {
        if (typeof record.bookId !== 'string' || !record.bookId.trim() || typeof record.studentId !== 'string' || !record.studentId.trim()) {
          throw new Error(`Library loan ${record.id} requires a book and student.`);
        }
        if (!isIsoDate(record.issuedAt) || !isIsoDate(record.dueAt) || !isNonNegativeAmount(record.fineTzs)) {
          throw new Error(`Library loan ${record.id} has invalid dates or fine.`);
        }
      }
      JSON.stringify(record);
    });
  });

  const referencesStudent = (collection: 'invoices' | 'transactions' | 'attendanceRecords' | 'examRecords') => {
    snapshot[collection].forEach(record => {
      if (typeof record.studentId !== 'string' || !studentIds.has(record.studentId)) throw new Error(`${collection} record ${record.id} references an unknown student.`);
    });
  };
  referencesStudent('invoices');
  referencesStudent('transactions');
  referencesStudent('attendanceRecords');
  referencesStudent('examRecords');
  const bookIds = new Set(snapshot.libraryBooks.map(record => record.id));
  snapshot.libraryLoans.forEach(record => {
    if (!bookIds.has(String(record.bookId))) throw new Error(`Library loan ${record.id} references an unknown book.`);
    if (!studentIds.has(String(record.studentId))) throw new Error(`Library loan ${record.id} references an unknown student.`);
  });
};

const writeSnapshot = (snapshot: DataSnapshot, now: string): void => {
  const schoolId = String(snapshot.school.id);
  database.prepare(`
    INSERT INTO schools (id, profile_json, created_at, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET profile_json = excluded.profile_json, updated_at = excluded.updated_at
  `).run(schoolId, JSON.stringify(snapshot.school), now, now);

  database.prepare('DELETE FROM school_records WHERE school_id = ?').run(schoolId);
  const insertRecord = database.prepare(`
    INSERT INTO school_records (school_id, collection, record_id, payload_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  collections.forEach(collection => {
    snapshot[collection].forEach(record => {
      insertRecord.run(schoolId, collection, String(record.id), JSON.stringify(record), now, now);
    });
  });
};

export const saveDataSnapshot = (snapshot: DataSnapshot): void => {
  validateDataSnapshot(snapshot);
  database.exec('BEGIN IMMEDIATE');
  try {
    writeSnapshot(snapshot, new Date().toISOString());
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
};

export const getPaymentConfig = (schoolId: string) => database.prepare(
  'SELECT merchant_id AS merchantId, encrypted_api_key AS apiKey FROM payment_configs WHERE school_id = ?'
).get(schoolId) as { merchantId: string; apiKey: string } | undefined;

export const setPaymentConfig = (schoolId: string, merchantId: string, encryptedApiKey: string): void => {
  database.prepare(`
    INSERT INTO payment_configs (school_id, merchant_id, encrypted_api_key, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(school_id) DO UPDATE SET merchant_id = excluded.merchant_id,
      encrypted_api_key = excluded.encrypted_api_key, updated_at = excluded.updated_at
  `).run(schoolId, merchantId, encryptedApiKey, new Date().toISOString());
};

export const getPlatformGatewayConfig = (): PlatformGatewayConfig | undefined =>
  database.prepare('SELECT * FROM platform_gateway_configs WHERE id = ?').get('default') as PlatformGatewayConfig | undefined;

export const setPlatformGatewayConfig = (config: Omit<PlatformGatewayConfig, 'updated_at'>): void => {
  database.prepare(`
    INSERT INTO platform_gateway_configs (
      id, payment_provider, payment_environment, payment_connection_status, payment_last_tested_at,
      payment_merchant_id, payment_api_key_encrypted,
      payment_client_id, payment_checkout_url, payment_webhook_url,
      payment_webhook_secret_encrypted, sms_provider, sms_api_key_encrypted,
      sms_sender_id, sms_api_base_url, whatsapp_config_encrypted, updated_at
    ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      payment_provider = excluded.payment_provider,
      payment_environment = excluded.payment_environment,
      payment_connection_status = excluded.payment_connection_status,
      payment_last_tested_at = excluded.payment_last_tested_at,
      payment_merchant_id = excluded.payment_merchant_id,
      payment_api_key_encrypted = excluded.payment_api_key_encrypted,
      payment_client_id = excluded.payment_client_id,
      payment_checkout_url = excluded.payment_checkout_url,
      payment_webhook_url = excluded.payment_webhook_url,
      payment_webhook_secret_encrypted = excluded.payment_webhook_secret_encrypted,
      sms_provider = excluded.sms_provider,
      sms_api_key_encrypted = excluded.sms_api_key_encrypted,
      sms_sender_id = excluded.sms_sender_id,
      sms_api_base_url = excluded.sms_api_base_url,
      whatsapp_config_encrypted = excluded.whatsapp_config_encrypted,
      updated_at = excluded.updated_at
  `).run(
    config.payment_provider,
    config.payment_environment,
    config.payment_connection_status,
    config.payment_last_tested_at,
    config.payment_merchant_id,
    config.payment_api_key_encrypted,
    config.payment_client_id,
    config.payment_checkout_url,
    config.payment_webhook_url,
    config.payment_webhook_secret_encrypted,
    config.sms_provider,
    config.sms_api_key_encrypted,
    config.sms_sender_id,
    config.sms_api_base_url,
    config.whatsapp_config_encrypted,
    new Date().toISOString()
  );
};

export const getPlatformPackagePlans = (): PackagePlanSetting[] =>
  (database.prepare(`
    SELECT plan_key AS key, display_name AS displayName, monthly_price AS monthlyPrice
    FROM platform_package_plans
    ORDER BY sort_order
  `).all() as { key: PackageName; displayName: string; monthlyPrice: number }[])
    .map(plan => ({ ...plan, monthlyPrice: Number(plan.monthlyPrice) }));

export const setPlatformPackagePlans = (plans: PackagePlanSetting[]): void => {
  const sortOrder: Record<PackageName, number> = { Starter: 1, Growth: 2, Enterprise: 3 };
  database.exec('BEGIN IMMEDIATE');
  try {
    const updatePlan = database.prepare(`
      INSERT INTO platform_package_plans (plan_key, display_name, monthly_price, sort_order, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(plan_key) DO UPDATE SET
        display_name = excluded.display_name,
        monthly_price = excluded.monthly_price,
        updated_at = excluded.updated_at
    `);
    const updatedAt = new Date().toISOString();
    plans.forEach(plan => updatePlan.run(
      plan.key,
      plan.displayName,
      plan.monthlyPrice,
      sortOrder[plan.key],
      updatedAt
    ));
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
};

export const getPlatformSupportContact = (): SupportContactSettings | undefined => {
  const contact = database.prepare(`
    SELECT
      organization_name AS organizationName,
      email,
      phone,
      whatsapp,
      website,
      office_hours AS officeHours
    FROM platform_support_contact
    WHERE id = ?
  `).get('default') as SupportContactSettings | undefined;
  return contact ? { ...contact } : undefined;
};

export const setPlatformSupportContact = (contact: SupportContactSettings): void => {
  database.prepare(`
    INSERT INTO platform_support_contact (
      id, organization_name, email, phone, whatsapp, website, office_hours, updated_at
    ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      organization_name = excluded.organization_name,
      email = excluded.email,
      phone = excluded.phone,
      whatsapp = excluded.whatsapp,
      website = excluded.website,
      office_hours = excluded.office_hours,
      updated_at = excluded.updated_at
  `).run(
    contact.organizationName,
    contact.email,
    contact.phone,
    contact.whatsapp,
    contact.website,
    contact.officeHours,
    new Date().toISOString()
  );
};

export const getLocalSchoolSmsUsage = (schoolId: string, usageMonth: string): number => {
  const row = database.prepare(
    'SELECT sent_count FROM school_sms_usage WHERE school_id = ? AND usage_month = ?'
  ).get(schoolId, usageMonth) as { sent_count: number } | undefined;
  return Number(row?.sent_count || 0);
};

export const reserveLocalSchoolSmsQuota = (
  schoolId: string,
  usageMonth: string,
  recipients: number,
  quota: number | null
): boolean => {
  database.exec('BEGIN IMMEDIATE');
  try {
    const used = getLocalSchoolSmsUsage(schoolId, usageMonth);
    if (quota !== null && used + recipients > quota) {
      database.exec('ROLLBACK');
      return false;
    }
    database.prepare(`
      INSERT INTO school_sms_usage (school_id, usage_month, sent_count, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(school_id, usage_month) DO UPDATE SET
        sent_count = school_sms_usage.sent_count + excluded.sent_count,
        updated_at = excluded.updated_at
    `).run(schoolId, usageMonth, recipients, new Date().toISOString());
    database.exec('COMMIT');
    return true;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
};

export const releaseLocalSchoolSmsQuota = (schoolId: string, usageMonth: string, recipients: number): void => {
  database.prepare(`
    UPDATE school_sms_usage
    SET sent_count = MAX(0, sent_count - ?), updated_at = ?
    WHERE school_id = ? AND usage_month = ?
  `).run(recipients, new Date().toISOString(), schoolId, usageMonth);
};

export const createSmsMessageRecord = (record: SmsMessageRecord): void => {
  database.prepare(`
    INSERT INTO school_sms_messages (
      id, school_id, created_by, provider_batch_id, recipient_count, status,
      encrypted_payload, error_message, retry_of, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    record.id,
    record.school_id,
    record.created_by || null,
    record.provider_batch_id || null,
    record.recipient_count,
    record.status,
    record.encrypted_payload,
    record.error_message || null,
    record.retry_of || null,
    record.created_at,
    record.updated_at
  );
};

export const getSmsMessageRecord = (messageId: string): SmsMessageRecord | undefined =>
  database.prepare('SELECT * FROM school_sms_messages WHERE id = ?').get(messageId) as SmsMessageRecord | undefined;

export const listSmsMessageRecords = (schoolId: string, limit = 50): SmsMessageRecord[] =>
  database.prepare(`
    SELECT * FROM school_sms_messages
    WHERE school_id = ?
    ORDER BY created_at DESC
    LIMIT ?
  `).all(schoolId, limit) as SmsMessageRecord[];

export const updateSmsMessageRecord = (record: SmsMessageRecord): void => {
  database.prepare(`
    UPDATE school_sms_messages
    SET provider_batch_id = ?, status = ?, error_message = ?, updated_at = ?
    WHERE id = ? AND school_id = ?
  `).run(
    record.provider_batch_id || null,
    record.status,
    record.error_message || null,
    record.updated_at,
    record.id,
    record.school_id
  );
};

export const createPlatformAuditEvent = (event: PlatformAuditEvent): void => {
  database.prepare(`
    INSERT INTO platform_audit_events (id, actor_user_id, actor_email, action, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    event.id,
    event.actor_user_id || null,
    event.actor_email,
    event.action,
    event.details,
    event.created_at
  );
};

export const listPlatformAuditEvents = (limit = 100): PlatformAuditEvent[] =>
  database.prepare(`
    SELECT * FROM platform_audit_events
    ORDER BY created_at DESC
    LIMIT ?
  `).all(limit) as PlatformAuditEvent[];

export const createSystemErrorEvent = (event: SystemErrorEvent): void => {
  database.prepare(`
    INSERT INTO system_error_events
      (id, source, request_id, method, endpoint, status_code, summary, screen, actor_user_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    event.id,
    event.source,
    event.request_id,
    event.method,
    event.endpoint,
    event.status_code ?? null,
    event.summary,
    event.screen,
    event.actor_user_id || null,
    event.created_at
  );
  database.prepare(`
    DELETE FROM system_error_events
    WHERE julianday(created_at) < julianday('now', '-90 days')
  `).run();
};

export const listSystemErrorEvents = (limit = 100): SystemErrorEvent[] =>
  database.prepare(`
    SELECT * FROM system_error_events
    ORDER BY created_at DESC
    LIMIT ?
  `).all(limit) as SystemErrorEvent[];

export const listSubscriptionPayments = (schoolId?: string): SubscriptionPayment[] => {
  const rows = schoolId
    ? database.prepare('SELECT * FROM subscription_payments WHERE school_id = ? ORDER BY created_at DESC').all(schoolId)
    : database.prepare('SELECT * FROM subscription_payments ORDER BY created_at DESC').all();
  return (rows as Record<string, unknown>[]).map(row => ({
    id: String(row.id),
    schoolId: String(row.school_id),
    packageName: String(row.package_name),
    provider: (row.provider || 'clickpesa') as SubscriptionPayment['provider'],
    billingCycle: row.billing_cycle as SubscriptionPayment['billingCycle'],
    amount: Number(row.amount),
    currency: 'TZS',
    status: row.status as SubscriptionPayment['status'],
    createdAt: String(row.created_at),
    paidAt: row.paid_at ? String(row.paid_at) : undefined,
    providerReference: row.provider_reference ? String(row.provider_reference) : undefined
  }));
};

export const getSubscriptionPayment = (paymentId: string): SubscriptionPayment | undefined =>
  listSubscriptionPayments().find(payment => payment.id === paymentId);

export const createSubscriptionPayment = (payment: SubscriptionPayment): void => {
  database.prepare(`
    INSERT INTO subscription_payments
      (id, school_id, package_name, provider, billing_cycle, amount, currency, status, created_at, paid_at, provider_reference)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(payment.id, payment.schoolId, payment.packageName, payment.provider || 'clickpesa', payment.billingCycle, payment.amount,
    payment.currency, payment.status, payment.createdAt, payment.paidAt || null, payment.providerReference || null);
};

export const updateSubscriptionPayment = (payment: SubscriptionPayment): void => {
  database.prepare(`
    UPDATE subscription_payments SET status = ?, paid_at = ?, provider_reference = ? WHERE id = ?
  `).run(payment.status, payment.paidAt || null, payment.providerReference || null, payment.id);
};

export const listConfiguredPaymentSchoolIds = (): string[] => (database.prepare(
  'SELECT school_id FROM payment_configs ORDER BY school_id'
).all() as { school_id: string }[]).map(row => row.school_id);

export const restoreDatabaseBackup = (backup: DatabaseBackup): void => {
  if (!backup || backup.formatVersion !== 1 || !Array.isArray(backup.snapshots) || !Array.isArray(backup.subscriptionPayments)) {
    throw new Error('Backup format is invalid or unsupported.');
  }
  backup.snapshots.forEach(validateDataSnapshot);
  const schoolIds = new Set(backup.snapshots.map(snapshot => snapshot.school.id));
  if (schoolIds.size !== backup.snapshots.length) throw new Error('Backup contains duplicate school ids.');
  backup.subscriptionPayments.forEach(payment => {
    if (!payment.id || !payment.schoolId || !payment.packageName || (payment.provider && !['clickpesa', 'pesapal', 'malipo', 'azampay', 'selcom'].includes(payment.provider)) ||
      !Number.isInteger(payment.amount) || payment.amount <= 0 ||
      !['monthly', 'yearly'].includes(payment.billingCycle) || !['pending', 'paid', 'failed'].includes(payment.status)) {
      throw new Error(`Subscription payment ${payment.id || '(unknown)'} is invalid.`);
    }
    if (!schoolIds.has(payment.schoolId)) throw new Error(`Subscription payment ${payment.id} references an unknown school.`);
  });

  database.exec('BEGIN IMMEDIATE');
  try {
    database.exec('DELETE FROM payment_configs; DELETE FROM subscription_payments; DELETE FROM school_records; DELETE FROM schools;');
    const now = new Date().toISOString();
    backup.snapshots.forEach(snapshot => writeSnapshot(snapshot, now));
    backup.subscriptionPayments.forEach(createSubscriptionPayment);
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
};
