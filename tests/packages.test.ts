import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePaidMonthlyRecurringRevenue, DEFAULT_PACKAGE_PLAN_SETTINGS, getPackageDisplayName, getPackageEntitlements, getSchoolPackageEntitlements, getSubscriptionEndDate, getSubscriptionPrice, hasEntitlement, hasSchoolEntitlement, isSchoolSubscriptionActive, isSchoolTrialActive, normalizePackageName, parsePackagePlanSettings } from '../src/lib/packages.ts';

test('Starter entitlements are restricted to core modules', () => {
  const starter = getPackageEntitlements('Starter');
  assert.equal(starter.adminSeats, 1);
  assert.equal(starter.staffSeats, 50);
  assert.equal(starter.smsQuota, null);
  assert.equal(hasEntitlement('Starter', 'attendance'), false);
  assert.equal(hasEntitlement('Starter', 'examMarks'), false);
  assert.equal(hasEntitlement('Starter', 'sms'), false);
  assert.equal(hasEntitlement('Starter', 'whatsapp'), false);
  assert.equal(hasEntitlement('Starter', 'onlinePayments'), false);
  assert.equal(hasEntitlement('Starter', 'advancedReporting'), false);
  assert.equal(hasEntitlement('Starter', 'schoolPlanning'), false);
});

test('Growth adds finite advanced entitlements and quotas', () => {
  const growth = getPackageEntitlements('Growth');
  assert.equal(growth.adminSeats, 3);
  assert.equal(growth.staffSeats, 200);
  assert.equal(growth.smsQuota, 500);
  assert.equal(hasEntitlement('Growth', 'attendance'), true);
  assert.equal(hasEntitlement('Growth', 'examMarks'), true);
  assert.equal(hasEntitlement('Growth', 'sms'), true);
  assert.equal(hasEntitlement('Growth', 'onlinePayments'), true);
  assert.equal(hasEntitlement('Growth', 'advancedReporting'), true);
  assert.equal(hasEntitlement('Growth', 'schoolPlanning'), true);
  assert.equal(hasEntitlement('Growth', 'whatsapp'), false);
});

test('Enterprise has all modules and unlimited seats and SMS', () => {
  const enterprise = getPackageEntitlements('Enterprise');
  assert.equal(enterprise.adminSeats, null);
  assert.equal(enterprise.staffSeats, null);
  assert.equal(enterprise.smsQuota, null);
  assert.equal(hasEntitlement('Enterprise', 'schoolPlanning'), true);
  assert.equal(hasEntitlement('Enterprise', 'whatsapp'), true);
  assert.equal(normalizePackageName('unknown'), 'Starter');
  assert.equal(enterprise.entitlements.length, 11);
});

test('subscription prices match package and billing-cycle totals', () => {
  assert.equal(getSubscriptionPrice('Growth', 'monthly'), 95000);
  assert.equal(getSubscriptionPrice('Enterprise', 'yearly'), 1944000);
  assert.equal(getSubscriptionPrice('unknown', 'monthly'), undefined);
  assert.equal(getSubscriptionPrice('Starter', 'weekly'), undefined);
});

test('validated shared package settings support global names and prices while retaining stable keys', () => {
  const customized = DEFAULT_PACKAGE_PLAN_SETTINGS.map(plan => plan.key === 'Growth'
    ? { ...plan, displayName: 'Advanced', monthlyPrice: 120000 }
    : plan);
  const parsed = parsePackagePlanSettings(customized);

  assert.equal(parsed?.find(plan => plan.key === 'Growth')?.displayName, 'Advanced');
  assert.equal(getPackageDisplayName('Growth', parsed), 'Advanced');
  assert.equal(getSubscriptionPrice('Growth', 'monthly', { Starter: 50000, Growth: 120000, Enterprise: 180000 }), 120000);
  assert.equal(getSubscriptionPrice('Growth', 'yearly', { Starter: 50000, Growth: 120000, Enterprise: 180000 }), 1296000);
  assert.equal(parsePackagePlanSettings(customized.map(plan => ({ ...plan, key: 'Starter' }))), undefined);
  assert.equal(parsePackagePlanSettings(customized.map(plan => ({ ...plan, displayName: 'Same' }))), undefined);
});

test('subscription terms end on the matching calendar date, clamped to the last day when needed', () => {
  assert.equal(
    getSubscriptionEndDate(new Date('2026-01-31T12:00:00.000Z'), 'monthly').toISOString(),
    '2026-02-28T12:00:00.000Z'
  );
  assert.equal(
    getSubscriptionEndDate(new Date('2028-02-29T12:00:00.000Z'), 'yearly').toISOString(),
    '2029-02-28T12:00:00.000Z'
  );
});

test('school subscription access follows status, paid expiry, and 30-day trial dates', () => {
  const now = new Date('2026-12-30T00:00:00.000Z');
  assert.equal(isSchoolSubscriptionActive({ status: 'Active' }, '2026-12-20T00:00:00.000Z', now), true);
  assert.equal(isSchoolSubscriptionActive({ status: 'Trial', trialEndsAt: '2027-01-15T00:00:00.000Z' }, null, now), true);
  assert.equal(isSchoolSubscriptionActive({ status: 'Active' }, '2026-11-20T00:00:00.000Z', now), false);
  assert.equal(isSchoolSubscriptionActive({
    status: 'Active',
    subscriptionActivatedAt: '2026-11-01T00:00:00.000Z',
    subscriptionEndsAt: '2027-01-01T00:00:00.000Z'
  }, '2025-01-01T00:00:00.000Z', now), true);
  assert.equal(isSchoolSubscriptionActive({
    status: 'Active',
    subscriptionActivatedAt: '2026-11-01T00:00:00.000Z',
    subscriptionEndsAt: '2026-12-01T00:00:00.000Z'
  }, '2025-01-01T00:00:00.000Z', now), false);
  assert.equal(isSchoolSubscriptionActive({
    status: 'Suspended',
    subscriptionActivatedAt: '2026-11-01T00:00:00.000Z',
    subscriptionEndsAt: '2027-12-01T00:00:00.000Z'
  }, '2025-01-01T00:00:00.000Z', now), false);
  assert.equal(isSchoolSubscriptionActive({
    status: 'Active',
    subscriptionStatus: 'Suspended',
    subscriptionActivatedAt: '2026-11-01T00:00:00.000Z',
    subscriptionEndsAt: '2027-12-01T00:00:00.000Z'
  }, '2025-01-01T00:00:00.000Z', now), false);
  assert.equal(isSchoolSubscriptionActive({ status: 'Pending Approval' }, '2026-12-20T00:00:00.000Z', now), false);
  assert.equal(isSchoolSubscriptionActive({ status: 'Active', trialEndsAt: 'not-a-date' }, '2026-12-20T00:00:00.000Z', now), true);
});

test('active trials receive a capped feature preview without online payments', () => {
  const now = new Date('2026-12-30T00:00:00.000Z');
  const trial = {
    packageName: 'Starter',
    status: 'Trial',
    subscriptionStatus: 'Trial',
    trialEndsAt: '2027-01-15T00:00:00.000Z'
  };
  const entitlements = getSchoolPackageEntitlements(trial, null, now);

  assert.equal(isSchoolTrialActive(trial, null, now), true);
  assert.equal(entitlements.adminSeats, 2);
  assert.equal(entitlements.staffSeats, 50);
  assert.equal(entitlements.smsQuota, 50);
  assert.equal(entitlements.whatsappRecipientLimit, 5);
  assert.equal(hasSchoolEntitlement(trial, null, 'attendance', now), true);
  assert.equal(hasSchoolEntitlement(trial, null, 'whatsapp', now), true);
  assert.equal(hasSchoolEntitlement(trial, null, 'onlinePayments', now), false);
  assert.equal(isSchoolTrialActive({ ...trial, trialEndsAt: '2026-12-29T00:00:00.000Z' }, null, now), false);
  assert.equal(isSchoolTrialActive({ ...trial, subscriptionActivatedAt: '2026-12-30T00:00:00.000Z' }, null, now), false);
  assert.equal(isSchoolTrialActive({
    ...trial,
    status: 'Active',
    subscriptionStatus: 'Active'
  }, '2026-12-20T00:00:00.000Z', now), false);
});

test('paid monthly recurring revenue excludes trial, unpaid, and expired schools', () => {
  const now = new Date('2026-12-30T00:00:00.000Z');
  assert.equal(calculatePaidMonthlyRecurringRevenue([
    { id: 'trial', status: 'Trial' },
    { id: 'unpaid', status: 'Active', subscriptionEndsOn: '2027-01-30T00:00:00.000Z' },
    { id: 'monthly', status: 'Active', subscriptionStatus: 'Active', subscriptionEndsOn: '2027-01-30T00:00:00.000Z' },
    { id: 'yearly', status: 'Active', subscriptionEndsOn: '2027-12-30T00:00:00.000Z' },
    { id: 'expired', status: 'Active', subscriptionEndsOn: '2026-12-29T00:00:00.000Z' }
  ], [
    { schoolId: 'trial', billingCycle: 'monthly', amount: 95000, status: 'paid', createdAt: '2026-12-20T00:00:00.000Z' },
    { schoolId: 'monthly', billingCycle: 'monthly', amount: 95000, status: 'paid', createdAt: '2026-12-20T00:00:00.000Z' },
    { schoolId: 'monthly', billingCycle: 'monthly', amount: 95000, status: 'pending', createdAt: '2026-12-29T00:00:00.000Z' },
    { schoolId: 'yearly', billingCycle: 'yearly', amount: 1944000, status: 'paid', createdAt: '2026-12-21T00:00:00.000Z' },
    { schoolId: 'expired', billingCycle: 'monthly', amount: 50000, status: 'paid', createdAt: '2026-11-20T00:00:00.000Z' }
  ], now), 257000);
});
