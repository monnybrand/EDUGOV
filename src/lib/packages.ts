export type PackageName = 'Starter' | 'Growth' | 'Enterprise';

export type Entitlement =
  | 'studentDirectory'
  | 'feeTracking'
  | 'manualPayments'
  | 'basicReporting'
  | 'attendance'
  | 'examMarks'
  | 'sms'
  | 'onlinePayments'
  | 'advancedReporting';

export interface PackageEntitlements {
  name: PackageName;
  entitlements: Entitlement[];
  adminSeats: number | null;
  staffSeats: number | null;
  smsQuota: number | null;
}

export const PACKAGE_ENTITLEMENTS: Record<PackageName, PackageEntitlements> = {
  Starter: {
    name: 'Starter',
    entitlements: ['studentDirectory', 'feeTracking', 'manualPayments', 'basicReporting'],
    adminSeats: 1,
    staffSeats: 50,
    smsQuota: null
  },
  Growth: {
    name: 'Growth',
    entitlements: ['studentDirectory', 'feeTracking', 'manualPayments', 'basicReporting', 'attendance', 'examMarks', 'sms', 'onlinePayments', 'advancedReporting'],
    adminSeats: 3,
    staffSeats: 200,
    smsQuota: 500
  },
  Enterprise: {
    name: 'Enterprise',
    entitlements: ['studentDirectory', 'feeTracking', 'manualPayments', 'basicReporting', 'attendance', 'examMarks', 'sms', 'onlinePayments', 'advancedReporting'],
    adminSeats: null,
    staffSeats: null,
    smsQuota: null
  }
};

export const normalizePackageName = (value: unknown): PackageName => {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (normalized === 'growth') return 'Growth';
  if (normalized === 'enterprise') return 'Enterprise';
  return 'Starter';
};

export const getPackageEntitlements = (value: unknown): PackageEntitlements =>
  PACKAGE_ENTITLEMENTS[normalizePackageName(value)];

export const hasEntitlement = (packageName: unknown, entitlement: Entitlement): boolean =>
  getPackageEntitlements(packageName).entitlements.includes(entitlement);
