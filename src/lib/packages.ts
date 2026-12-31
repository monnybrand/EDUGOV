export type PackageName = 'Starter' | 'Growth' | 'Enterprise';
export type BillingCycle = 'monthly' | 'yearly';

export type PackagePlanSetting = {
  key: PackageName;
  displayName: string;
  monthlyPrice: number;
};

export const PACKAGE_KEYS = ['Starter', 'Growth', 'Enterprise'] as const;

export const PACKAGE_MONTHLY_PRICES: Record<PackageName, number> = {
  Starter: 50_000,
  Growth: 95_000,
  Enterprise: 180_000
};

export const DEFAULT_PACKAGE_PLAN_SETTINGS: PackagePlanSetting[] = PACKAGE_KEYS.map(key => ({
  key,
  displayName: key,
  monthlyPrice: PACKAGE_MONTHLY_PRICES[key]
}));

export const parsePackagePlanSettings = (value: unknown): PackagePlanSetting[] | undefined => {
  if (!Array.isArray(value) || value.length !== PACKAGE_KEYS.length) return undefined;
  const parsed = new Map<PackageName, PackagePlanSetting>();
  const displayNames = new Set<string>();

  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return undefined;
    const record = candidate as Record<string, unknown>;
    const key = record.key;
    const displayName = typeof record.displayName === 'string' ? record.displayName.trim() : '';
    const monthlyPrice = record.monthlyPrice;
    if (!PACKAGE_KEYS.includes(key as PackageName)
      || parsed.has(key as PackageName)
      || !displayName
      || displayName.length > 40
      || !Number.isSafeInteger(monthlyPrice)
      || Number(monthlyPrice) <= 0
      || Number(monthlyPrice) > 1_000_000_000
      || displayNames.has(displayName.toLowerCase())) {
      return undefined;
    }

    const planKey = key as PackageName;
    parsed.set(planKey, { key: planKey, displayName, monthlyPrice: Number(monthlyPrice) });
    displayNames.add(displayName.toLowerCase());
  }

  return PACKAGE_KEYS.map(key => parsed.get(key)).filter((plan): plan is PackagePlanSetting => Boolean(plan));
};

export const getPackageDisplayName = (
  packageKey: unknown,
  plans: PackagePlanSetting[] = DEFAULT_PACKAGE_PLAN_SETTINGS
): string => {
  const plan = plans.find(candidate => candidate.key === packageKey);
  return plan?.displayName || String(packageKey || 'Starter');
};

export const getSubscriptionPrice = (
  packageName: unknown,
  billingCycle: unknown,
  monthlyPrices: Partial<Record<PackageName, number>> = PACKAGE_MONTHLY_PRICES
): number | undefined => {
  if (!PACKAGE_KEYS.includes(packageName as PackageName)
    || (billingCycle !== 'monthly' && billingCycle !== 'yearly')) return undefined;
  const monthlyPrice = monthlyPrices[packageName as PackageName];
  if (!Number.isSafeInteger(monthlyPrice) || Number(monthlyPrice) <= 0) return undefined;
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

export const isSchoolSubscriptionActive = (
  profile: unknown,
  createdAt: unknown,
  now: Date = new Date()
): boolean => {
  const schoolProfile = profile && typeof profile === 'object' && !Array.isArray(profile)
    ? profile as Record<string, unknown>
    : {};
  const status = typeof schoolProfile.status === 'string'
    ? schoolProfile.status.trim().toLowerCase()
    : 'active';
  const subscriptionStatus = typeof schoolProfile.subscriptionStatus === 'string'
    ? schoolProfile.subscriptionStatus.trim().toLowerCase()
    : status;
  if (!['active', 'trial'].includes(status) || !['active', 'trial'].includes(subscriptionStatus)) {
    return false;
  }

  const activatedAt = typeof schoolProfile.subscriptionActivatedAt === 'string'
    ? schoolProfile.subscriptionActivatedAt.trim()
    : '';
  if (activatedAt) {
    const subscriptionEnd = typeof schoolProfile.subscriptionEndsAt === 'string'
      ? Date.parse(schoolProfile.subscriptionEndsAt)
      : Number.NaN;
    return Number.isFinite(subscriptionEnd) && subscriptionEnd > now.getTime();
  }

  const savedTrialEnd = typeof schoolProfile.trialEndsAt === 'string'
    ? Date.parse(schoolProfile.trialEndsAt)
    : Number.NaN;
  if (Number.isFinite(savedTrialEnd)) return savedTrialEnd > now.getTime();

  const schoolCreatedAt = typeof createdAt === 'string' ? Date.parse(createdAt) : Number.NaN;
  return Number.isFinite(schoolCreatedAt)
    && schoolCreatedAt + 30 * 24 * 60 * 60 * 1000 > now.getTime();
};
