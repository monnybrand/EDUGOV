import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { DataSnapshot } from '../database/database.ts';

const testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'edugov-storage-'));
process.env.SIMS_DATABASE_PATH = path.join(testDirectory, 'sims.sqlite');
const storage = await import('../database/database.ts');

const snapshot = (schoolId: string, admissionNumber: string): DataSnapshot => ({
  school: { id: schoolId, classLevels: ['Form 1'], name: schoolId },
  students: [{ id: `${schoolId}-student`, admissionNumber, firstName: 'Asha', middleName: '', lastName: 'Moshi', gender: 'Female', dob: '2012-01-02', classLevel: 'Form 1', stream: 'A', category: 'Day Scholar', dateEnrolled: '2026-01-10', totalFeesInvoiced: 0, totalFeesPaid: 0, balanceDue: 0 }],
  staff: [], feeStructure: [], invoices: [], transactions: [], attendanceRecords: [], examRecords: [], classTimetables: [], schoolCalendar: [], libraryBooks: [], libraryLoans: [], users: [], notifications: [], auditLogs: []
});

test('backup restore round-trip preserves separate schools', () => {
  storage.saveDataSnapshot(snapshot('school-one', 'ADM-001'));
  storage.saveDataSnapshot(snapshot('school-two', 'ADM-002'));
  storage.createSubscriptionPayment({
    id: 'payment-one', schoolId: 'school-one', packageName: 'Starter', provider: 'clickpesa', billingCycle: 'monthly',
    amount: 15000, currency: 'TZS', status: 'paid', createdAt: '2026-02-01T00:00:00.000Z', paidAt: '2026-02-01T00:01:00.000Z'
  });
  const backup = storage.createDatabaseBackup();
  assert.equal(backup.snapshots.length, 2);

  storage.saveDataSnapshot(snapshot('school-one', 'ADM-003'));
  storage.restoreDatabaseBackup(backup);
  const restored = storage.createDatabaseBackup();
  assert.deepEqual(restored.snapshots.map(item => item.school.id), ['school-one', 'school-two']);
  assert.equal(restored.snapshots.find(item => item.school.id === 'school-one')?.students[0].admissionNumber, 'ADM-001');
  assert.equal(restored.subscriptionPayments[0].schoolId, 'school-one');
  assert.equal(restored.subscriptionPayments[0].provider, 'clickpesa');
});

test('older snapshots without school planning collections remain restorable', () => {
  const previousSnapshot = snapshot('school-legacy', 'ADM-LEGACY');
  delete (previousSnapshot as Partial<DataSnapshot>).classTimetables;
  delete (previousSnapshot as Partial<DataSnapshot>).schoolCalendar;
  storage.saveDataSnapshot(previousSnapshot);
  const restored = storage.loadDataSnapshot();
  assert.deepEqual(restored?.classTimetables, []);
  assert.deepEqual(restored?.schoolCalendar, []);
});

test('duplicate admission numbers and cross-school record references are rejected', () => {
  const invalid = snapshot('school-three', 'ADM-010');
  invalid.students.push({ ...invalid.students[0], id: 'second-student', admissionNumber: 'adm-010' });
  assert.throws(() => storage.saveDataSnapshot(invalid), /admission number/i);

  const isolated = snapshot('school-four', 'ADM-011');
  isolated.attendanceRecords.push({ id: 'attendance-1', date: '2026-02-03', studentId: 'school-one-student', status: 'Present' });
  assert.throws(() => storage.saveDataSnapshot(isolated), /unknown student/i);
});

test('school settings persist and reject invalid terms and duplicate staff numbers', () => {
  const configured = snapshot('configured-school', 'TSMS-001');
  configured.school.academicTerms = [
    { id: 'term-a', name: 'Semester A', feeSharePercent: 60 },
    { id: 'term-b', name: 'Semester B', feeSharePercent: 40 }
  ];
  configured.school.identifierSettings = {
    studentPrefix: 'TSMS',
    staffPrefix: 'TCH',
    includeYear: true
  };
  storage.saveDataSnapshot(configured);
  const saved = storage.createDatabaseBackup().snapshots.find(item => item.school.id === 'configured-school');
  assert.deepEqual(saved?.school.academicTerms, configured.school.academicTerms);
  assert.deepEqual(saved?.school.identifierSettings, configured.school.identifierSettings);

  const invalidTerms = snapshot('invalid-terms-school', 'TSMS-002');
  invalidTerms.school.academicTerms = [{ id: 'term-a', name: 'Semester A', feeSharePercent: 80 }];
  assert.throws(() => storage.saveDataSnapshot(invalidTerms), /fee shares must total 100/i);

  const duplicateStaffNumbers = snapshot('duplicate-staff-school', 'TSMS-003');
  duplicateStaffNumbers.staff.push(
    { id: 'staff-a', staffNumber: 'TCH-001', fullName: 'Amina Mussa', email: 'amina@example.test' },
    { id: 'staff-b', staffNumber: 'tch-001', fullName: 'Baraka Mussa', email: 'baraka@example.test' }
  );
  assert.throws(() => storage.saveDataSnapshot(duplicateStaffNumbers), /staff number.*duplicated/i);
});

test('platform gateway configuration is persisted separately from school payment credentials', () => {
  storage.setPlatformGatewayConfig({
    payment_provider: 'clickpesa',
    payment_environment: 'live',
    payment_connection_status: 'connected',
    payment_last_tested_at: '2026-12-29T00:00:00.000Z',
    payment_merchant_id: 'platform-merchant',
    payment_api_key_encrypted: 'gcm:encrypted-platform-key',
    payment_client_id: 'platform-client',
    payment_checkout_url: 'https://payments.example/checkout',
    payment_webhook_url: 'https://app.example/api/payments/webhook',
    payment_webhook_secret_encrypted: 'gcm:encrypted-webhook-secret',
    sms_provider: 'meseji',
    sms_api_key_encrypted: 'gcm:encrypted-sms-key',
    sms_sender_id: 'EDUGOV',
    sms_api_base_url: 'https://meseji.co.tz/api/v1',
    whatsapp_config_encrypted: 'gcm:encrypted-whatsapp-config'
  });

  assert.equal(storage.getPlatformGatewayConfig()?.payment_merchant_id, 'platform-merchant');
  assert.equal(storage.getPlatformGatewayConfig()?.payment_environment, 'live');
  assert.equal(storage.getPlatformGatewayConfig()?.payment_connection_status, 'connected');
  assert.equal(storage.getPlatformGatewayConfig()?.payment_last_tested_at, '2026-12-29T00:00:00.000Z');
  assert.equal(storage.getPlatformGatewayConfig()?.sms_sender_id, 'EDUGOV');
  assert.equal(storage.getPlatformGatewayConfig()?.whatsapp_config_encrypted, 'gcm:encrypted-whatsapp-config');
  assert.equal(storage.getPaymentConfig('platform-merchant'), undefined);
});

test('platform package names and prices persist together for all schools', () => {
  const defaultPlans = storage.getPlatformPackagePlans();
  assert.deepEqual(defaultPlans.map(plan => plan.monthlyPrice), [50000, 95000, 180000]);

  const updatedPlans = defaultPlans.map(plan => plan.key === 'Growth'
    ? { ...plan, displayName: 'Advanced', monthlyPrice: 120000 }
    : plan);
  storage.setPlatformPackagePlans(updatedPlans);

  assert.deepEqual(storage.getPlatformPackagePlans(), updatedPlans);
});

test('System Owner support contact details persist and default to an unconfigured contact', () => {
  assert.deepEqual(storage.getPlatformSupportContact(), {
    organizationName: 'TSMS Customer Support',
    email: '',
    phone: '',
    whatsapp: '',
    website: '',
    officeHours: ''
  });

  const supportContact = {
    organizationName: 'TSMS Help Desk',
    email: 'help@example.test',
    phone: '+255 712 345 678',
    whatsapp: '255712345678',
    website: 'https://example.test/support',
    officeHours: 'Monday to Friday'
  };
  storage.setPlatformSupportContact(supportContact);
  assert.deepEqual(storage.getPlatformSupportContact(), supportContact);
});

test('SMS quota reservations persist, enforce limits, and can be released', () => {
  storage.saveDataSnapshot(snapshot('sms-school', 'SMS-001'));

  assert.equal(storage.reserveLocalSchoolSmsQuota('sms-school', '2026-12', 3, 5), true);
  assert.equal(storage.getLocalSchoolSmsUsage('sms-school', '2026-12'), 3);
  assert.equal(storage.reserveLocalSchoolSmsQuota('sms-school', '2026-12', 3, 5), false);
  storage.releaseLocalSchoolSmsQuota('sms-school', '2026-12', 1);
  assert.equal(storage.reserveLocalSchoolSmsQuota('sms-school', '2026-12', 3, 5), true);
  assert.equal(storage.getLocalSchoolSmsUsage('sms-school', '2026-12'), 5);
  assert.equal(storage.reserveLocalSchoolSmsQuota('sms-school', '2026-12', 1, 5), false);
  assert.equal(storage.reserveLocalSchoolSmsQuota('sms-school', '2027-01', 5, 5), true);
});

test('SMS history stores encrypted retry data and platform audit events durably', () => {
  storage.saveDataSnapshot(snapshot('sms-history-school', 'SMS-002'));
  const now = new Date().toISOString();
  storage.createSmsMessageRecord({
    id: 'sms-history-1',
    school_id: 'sms-history-school',
    recipient_count: 1,
    status: 'failed',
    encrypted_payload: 'gcm:ciphertext',
    error_message: 'Provider rejected request.',
    created_at: now,
    updated_at: now
  });
  storage.createPlatformAuditEvent({
    id: 'audit-test-1',
    actor_user_id: 'owner-user',
    actor_email: 'owner@example.test',
    action: 'Payment gateway updated',
    details: 'ClickPesa settings updated.',
    created_at: now
  });

  assert.equal(storage.getSmsMessageRecord('sms-history-1')?.status, 'failed');
  assert.equal(storage.listSmsMessageRecords('sms-history-school')[0].encrypted_payload, 'gcm:ciphertext');
  assert.equal(storage.listPlatformAuditEvents()[0].actor_email, 'owner@example.test');
});

test('system error events persist cause summaries and request context', () => {
  const event = {
    id: 'system-error-test-1',
    source: 'server' as const,
    request_id: 'request-test-1',
    method: 'POST',
    endpoint: '/api/payments/checkout',
    status_code: 502,
    summary: 'Payment provider request failed.',
    screen: '',
    created_at: new Date().toISOString()
  };
  storage.createSystemErrorEvent(event);

  const logged = storage.listSystemErrorEvents(1)[0];
  assert.equal(logged.id, event.id);
  assert.equal(logged.request_id, event.request_id);
  assert.equal(logged.endpoint, event.endpoint);
  assert.equal(logged.status_code, event.status_code);
  assert.equal(logged.summary, event.summary);
});

test.after(() => fs.rmSync(testDirectory, { recursive: true, force: true }));
