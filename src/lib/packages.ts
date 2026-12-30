export type PackageName = 'Starter' | 'Growth' | 'Enterprise';
export type BillingCycle = 'monthly' | 'yearly';

export const PACKAGE_MONTHLY_PRICES: Record<PackageName, number> = {
  Starter: 50_000,
  Growth: 95_000,
  Enterprise: 180_000
};

export const getSubscriptionPrice = (packageName: unknown, billingCycle: unknown): number | undefined => {
  const packageEntry = Object.entries(PACKAGE_MONTHLY_PRICES).find(([name]) => name === packageName);
  if (!packageEntry || (billingCycle !== 'monthly' && billingCycle !== 'yearly')) return undefined;
  const monthlyPrice = packageEntry[1];
  return billingCycle === 'yearly' ? Math.round(monthlyPrice * 12 * 0.9) : monthlyPrice;
};

export const getSubscriptionEndDate = (startDate: Date, billingCycle: BillingCycle): Date => {
  const endDate = new Date(startDate);
  const startingDay = endDate.getUTCDate();
  endDate.setUTCDate(1);
  endDate.setUTCMonth(endDate.getUTCMonth() + (billingCycle === 'yearly' ? 12 : 1));
  const lastDayOfTermMonth = new Date(Date.UTC(
    endDate.getUTCFullYear(),
    endDate.getUTCMonth() + 1,
    0
  )).getUTCDate();
  endDate.setUTCDate(Math.min(startingDay, lastDayOfTermMonth));
  return endDate;
};

export type Entitlement =
  | 'studentDirectory'
  | 'feeTracking'
  | 'manualPayments'
  | 'basicReporting'
  | 'attendance'
  | 'examMarks'
  | 'sms'
  | 'onlinePayments'
  | 'advancedReporting'
  | 'schoolPlanning'
  | 'whatsapp';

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
    entitlements: ['studentDirectory', 'feeTracking', 'manualPayments', 'basicReporting', 'attendance', 'examMarks', 'sms', 'onlinePayments', 'advancedReporting', 'schoolPlanning'],
    adminSeats: 3,
    staffSeats: 200,
    smsQuota: 500
  },
  Enterprise: {
    name: 'Enterprise',
    entitlements: ['studentDirectory', 'feeTracking', 'manualPayments', 'basicReporting', 'attendance', 'examMarks', 'sms', 'whatsapp', 'onlinePayments', 'advancedReporting', 'schoolPlanning'],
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
