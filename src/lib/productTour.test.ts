import assert from 'node:assert/strict';
import test from 'node:test';
import { getProductTourSteps } from './productTour.ts';

test('school administrators get a tour of setup, students, finance, staff, and support', () => {
  const screens = getProductTourSteps('owner', () => true).map(step => step.screen);

  assert.ok(screens.includes('school_setup'));
  assert.ok(screens.includes('student_directory'));
  assert.ok(screens.includes('finance_overview'));
  assert.ok(screens.includes('staff_management'));
  assert.ok(screens.includes('customer_support'));
});

test('parent and student tours stay within their portal tasks', () => {
  for (const role of ['parent', 'student'] as const) {
    const screens = getProductTourSteps(role, () => true).map(step => step.screen);
    assert.ok(screens.includes('student_profile'));
    assert.ok(screens.includes('academic_performance'));
    assert.ok(screens.includes('invoicing_payments'));
    assert.ok(!screens.includes('staff_management'));
  }
});

test('tour omits screens the current role or plan cannot access', () => {
  const allowedScreens = new Set(['dashboard', 'customer_support']);
  const screens = getProductTourSteps('teacher', screen => allowedScreens.has(screen)).map(step => step.screen);

  assert.deepEqual(screens, ['dashboard', 'customer_support']);
});
