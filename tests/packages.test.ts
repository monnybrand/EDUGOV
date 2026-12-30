import assert from 'node:assert/strict';
import test from 'node:test';
import { getPackageEntitlements, getSubscriptionEndDate, getSubscriptionPrice, hasEntitlement, isSchoolSubscriptionActive, normalizePackageName } from '../src/lib/packages.ts';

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
