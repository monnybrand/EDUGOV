import assert from 'node:assert/strict';
import test from 'node:test';
import { getPackageEntitlements, getSubscriptionPrice, hasEntitlement, normalizePackageName } from '../src/lib/packages.ts';

test('Starter entitlements are restricted to core modules', () => {
  const starter = getPackageEntitlements('Starter');
  assert.equal(starter.adminSeats, 1);
  assert.equal(starter.staffSeats, 50);
  assert.equal(starter.smsQuota, null);
  assert.equal(hasEntitlement('Starter', 'attendance'), false);
  assert.equal(hasEntitlement('Starter', 'examMarks'), false);
  assert.equal(hasEntitlement('Starter', 'sms'), false);
  assert.equal(hasEntitlement('Starter', 'onlinePayments'), false);
  assert.equal(hasEntitlement('Starter', 'advancedReporting'), false);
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
});

test('Enterprise has all modules and unlimited seats and SMS', () => {
  const enterprise = getPackageEntitlements('Enterprise');
  assert.equal(enterprise.adminSeats, null);
  assert.equal(enterprise.staffSeats, null);
  assert.equal(enterprise.smsQuota, null);
  assert.equal(normalizePackageName('unknown'), 'Starter');
  assert.equal(enterprise.entitlements.length, 9);
});

test('subscription prices match package and billing-cycle totals', () => {
  assert.equal(getSubscriptionPrice('Growth', 'monthly'), 95000);
  assert.equal(getSubscriptionPrice('Enterprise', 'yearly'), 1944000);
  assert.equal(getSubscriptionPrice('unknown', 'monthly'), undefined);
  assert.equal(getSubscriptionPrice('Starter', 'weekly'), undefined);
});
