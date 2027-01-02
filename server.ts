import 'dotenv/config';
import express, { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  createSubscriptionPayment,
  createDatabaseBackup,
  getPaymentConfig,
  getPlatformGatewayConfig,
  getPlatformPackagePlans,
  getPlatformSupportContact,
  getSubscriptionPayment,
  listSubscriptionPayments,
  listPlatformAuditEvents,
  listSystemErrorEvents,
  loadDataSnapshot,
  restoreDatabaseBackup,
  saveDataSnapshot,
  createPlatformAuditEvent,
  createSystemErrorEvent,
  setPaymentConfig,
  setPlatformGatewayConfig,
  setPlatformPackagePlans,
  setPlatformSupportContact,
  PlatformGatewayConfig,
  PlatformAuditEvent,
  SystemErrorEvent,
  SmsMessageRecord,
  SubscriptionPayment,
  updateSubscriptionPayment
} from './database/database';
import {
  getSchoolPackageEntitlements,
  PACKAGE_KEYS,
  parsePackagePlanSettings,
  PackageName,
  PackagePlanSetting,
  getSubscriptionPrice,
  isSchoolSubscriptionActive,
  isSchoolTrialActive
} from './src/lib/packages';
import { hasSystemOwnerRole, requiresPortalPasswordChange } from './src/lib/platformAccess';
import { verifyHmacSha256Signature } from './src/lib/paymentWebhook';
import { sanitizeOperationalError } from './src/lib/systemLogs';
import {
  getPublicSecurityEvent,
  getSchoolSecurityEvent,
  SCHOOL_SECURITY_EVENTS
} from './src/lib/securityActivityEvents';
import { normalizeSchoolSystemRole } from './src/lib/roles';
import { resolveSchoolMemberships } from './src/lib/schoolMembership';
import {
  buildPortalInternalEmail,
  buildPortalUsername,
  normalizePortalText
} from './src/lib/studentPortal';
import { generatePortalTemporaryPassword } from './src/lib/portalCredentials';
import { sameClassLocation } from './src/lib/teacherAssignments';
import { formatExamReviewAuditDetails, getExamSubmissionId } from './src/lib/examReview';
import {
  applyPaymentToInvoice,
  reconcileAnnualStudentInvoices,
  summarizeStudentFeesFromInvoices
} from './src/lib/feeBilling';
import { getAcademicTerms } from './src/lib/schoolSettings';
import {
  buildSmsProviderRequest,
  classifySmsSubmission,
  extractSmsProviderError,
  isSmsProvider,
  missingSmsCredentials,
  newHopeSmsAccepted,
  smsProviderLabel,
  SmsProvider,
  SmsProviderCredentials
} from './src/lib/smsProvider';
import { buildWhatsAppTemplateRequest, WhatsAppGatewayConfig } from './src/lib/whatsapp';
import {
  DEFAULT_SUPPORT_CONTACT,
  hasSupportContactMethod,
  parseSupportContactSettings,
  SupportContactSettings
} from './src/lib/supportContact';
import type { ExamRecord, FeeStructureItem, Invoice, PaymentTransaction, Student } from './src/types';

const app = express();
const port = Number(process.env.PORT || process.env.API_PORT || 8787);
const frontendOrigin = process.env.FRONTEND_ORIGIN;
const supabaseUrl = process.env.SUPABASE_URL;
const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;
const cloudflareAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const cloudflareImagesToken = process.env.CLOUDFLARE_IMAGES_TOKEN;
const mesejiBaseUrl = 'https://meseji.co.tz/api/v1';
const mesejiApiKey = process.env.MESEJI_API_KEY;
const senderId = process.env.MESEJI_SENDER_ID || 'SCHOOL';
const smsProviderBaseUrls: Record<SmsProvider, string> = {
  meseji: mesejiBaseUrl,
  darsms: 'https://dev.darsms.co.tz/api/v1',
  africas_talking: 'https://api.africastalking.com',
  twilio: 'https://api.twilio.com/2010-04-01',
  newhope: 'https://sms.newhope.co.tz/v1'
};
const requestLog = new Map<string, number[]>();
let nextNewHopeRequestAt = 0;
const encryptionKey = process.env.SIMS_ENCRYPTION_KEY || '';

const waitForNewHopeRequestSlot = async () => {
  const now = Date.now();
  const scheduledAt = Math.max(now, nextNewHopeRequestAt);
  nextNewHopeRequestAt = scheduledAt + 310;
  const delay = scheduledAt - now;
  if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
};

const encryptSecret = (value: string) => {
  if (!encryptionKey) return value;
  const iv = crypto.randomBytes(16);
  const key = crypto.createHash('sha256').update(encryptionKey).digest();
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  return `${iv.toString('hex')}:${Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]).toString('hex')}`;
};

const decryptSecret = (value: string) => {
  if (!encryptionKey || !value.includes(':')) return value;
  const [ivHex, encryptedHex] = value.split(':');
  const key = crypto.createHash('sha256').update(encryptionKey).digest();
  const decipher = crypto.createDecipheriv('aes-256-cbc', key, Buffer.from(ivHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(encryptedHex, 'hex')), decipher.final()]).toString('utf8');
};

const encryptPlatformSecret = (value: string) => {
  if (!encryptionKey) throw new Error('Set SIMS_ENCRYPTION_KEY before saving gateway credentials.');
  const iv = crypto.randomBytes(12);
  const key = crypto.createHash('sha256').update(encryptionKey).digest();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `gcm:${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;
};

const decryptPlatformSecret = (value: string) => {
  if (!value) return '';
  if (!encryptionKey || !value.startsWith('gcm:')) {
    throw new Error('Platform gateway credentials cannot be decrypted. Check SIMS_ENCRYPTION_KEY.');
  }
  const [, ivHex, tagHex, encryptedHex] = value.split(':');
  const key = crypto.createHash('sha256').update(encryptionKey).digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(encryptedHex, 'hex')), decipher.final()]).toString('utf8');
};

const defaultPlatformGatewayConfig = (): Omit<PlatformGatewayConfig, 'updated_at'> => ({
  payment_provider: 'clickpesa',
  payment_environment: 'live',
  payment_connection_status: 'not_tested',
  payment_last_tested_at: '',
  payment_merchant_id: '',
  payment_api_key_encrypted: '',
  payment_client_id: '',
  payment_checkout_url: '',
  payment_webhook_url: '',
  payment_webhook_secret_encrypted: '',
  sms_provider: 'meseji',
  sms_api_key_encrypted: '',
  sms_sender_id: '',
  sms_api_base_url: mesejiBaseUrl,
  whatsapp_config_encrypted: ''
});

const loadPlatformGatewayConfig = async (): Promise<PlatformGatewayConfig | undefined> => {
  const client = adminSupabaseClient();
  if (!client) return getPlatformGatewayConfig();
  const { data, error } = await client
    .from('platform_gateway_configs')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();
  if (error) throw new Error('Platform gateway settings could not be loaded.');
  return data as PlatformGatewayConfig | undefined;
};

const loadPlatformPackagePlans = async (): Promise<PackagePlanSetting[]> => {
  const client = adminSupabaseClient();
  if (!client) {
    const plans = parsePackagePlanSettings(getPlatformPackagePlans());
    if (!plans) throw new Error('Saved platform package settings are invalid.');
    return plans;
  }

  const { data, error } = await client
    .from('platform_package_plans')
    .select('plan_key, display_name, monthly_price')
    .order('sort_order');
  if (error) throw new Error('Platform package settings could not be loaded. Apply the package settings migration.');
  const plans = parsePackagePlanSettings((data || []).map((plan: Record<string, unknown>) => ({
    key: plan.plan_key,
    displayName: plan.display_name,
    monthlyPrice: Number(plan.monthly_price)
  })));
  if (!plans) throw new Error('Saved platform package settings are invalid. Review them in System Owner settings.');
  return plans;
};

const savePlatformPackagePlans = async (plans: PackagePlanSetting[]): Promise<void> => {
  const client = adminSupabaseClient();
  if (!client) {
    setPlatformPackagePlans(plans);
    return;
  }

  const updatedAt = new Date().toISOString();
  const { error } = await client
    .from('platform_package_plans')
    .upsert(plans.map((plan, index) => ({
      plan_key: plan.key,
      display_name: plan.displayName,
      monthly_price: plan.monthlyPrice,
      sort_order: index + 1,
      updated_at: updatedAt
    })), { onConflict: 'plan_key' });
  if (error) throw new Error('Platform package settings could not be saved.');
};

const loadPlatformSupportContact = async (): Promise<SupportContactSettings> => {
  const client = adminSupabaseClient();
  if (!client) {
    const contact = getPlatformSupportContact() || DEFAULT_SUPPORT_CONTACT;
    const parsed = parseSupportContactSettings(contact);
    if (!parsed) throw new Error('Saved platform support contact settings are invalid.');
    return parsed;
  }

  const { data, error } = await client
    .from('platform_support_contact')
    .select('organization_name, email, phone, whatsapp, website, office_hours')
    .eq('id', 'default')
    .maybeSingle();
  if (error) throw new Error('Platform support details could not be loaded. Apply the support contact migration.');
  const parsed = parseSupportContactSettings(data ? {
    organizationName: data.organization_name,
    email: data.email,
    phone: data.phone,
    whatsapp: data.whatsapp,
    website: data.website,
    officeHours: data.office_hours
  } : DEFAULT_SUPPORT_CONTACT);
  if (!parsed) throw new Error('Saved platform support contact settings are invalid.');
  return parsed;
};

const savePlatformSupportContact = async (contact: SupportContactSettings): Promise<void> => {
  const client = adminSupabaseClient();
  if (!client) {
    setPlatformSupportContact(contact);
    return;
  }
  const { error } = await client
    .from('platform_support_contact')
    .upsert({
      id: 'default',
      organization_name: contact.organizationName,
      email: contact.email,
      phone: contact.phone,
      whatsapp: contact.whatsapp,
      website: contact.website,
      office_hours: contact.officeHours,
      updated_at: new Date().toISOString()
    }, { onConflict: 'id' });
  if (error) throw new Error('Platform support details could not be saved.');
};

const savePlatformGatewayConfig = async (config: Omit<PlatformGatewayConfig, 'updated_at'>) => {
  const client = adminSupabaseClient();
  if (!client) {
    setPlatformGatewayConfig(config);
    return;
  }
  const { error } = await client
    .from('platform_gateway_configs')
    .upsert({ id: 'default', ...config, updated_at: new Date().toISOString() }, { onConflict: 'id' });
  if (error) throw new Error('Platform gateway settings could not be saved.');
};

const publicGatewaySettings = (config: PlatformGatewayConfig | undefined) => {
  const whatsappConfig = whatsappConfigFromEncrypted(config?.whatsapp_config_encrypted || '');
  const savedSmsProvider: unknown = config?.sms_provider;
  const supportedSmsProvider = isSmsProvider(savedSmsProvider) ? savedSmsProvider : undefined;
  return {
    payment: {
      provider: config?.payment_provider || 'clickpesa',
      environment: config?.payment_environment || 'live',
      connectionStatus: config?.payment_connection_status || 'not_tested',
      lastTestedAt: config?.payment_last_tested_at || '',
      merchantId: config?.payment_merchant_id || '',
      clientId: config?.payment_client_id || '',
      checkoutUrl: config?.payment_checkout_url || '',
      webhookUrl: config?.payment_webhook_url || '',
      configured: Boolean(config?.payment_api_key_encrypted),
      hasWebhookSecret: Boolean(config?.payment_webhook_secret_encrypted)
    },
    sms: {
      provider: supportedSmsProvider || 'meseji',
      senderId: config?.sms_sender_id || '',
      configured: Boolean(supportedSmsProvider && config?.sms_api_key_encrypted && config?.sms_sender_id),
      warning: savedSmsProvider && !supportedSmsProvider
        ? 'The saved SMS provider is no longer supported. Select and save a supported provider.'
        : undefined
    },
    whatsapp: {
      phoneNumberId: whatsappConfig?.phoneNumberId || '',
      businessAccountId: whatsappConfig?.businessAccountId || '',
      templateName: whatsappConfig?.templateName || '',
      templateLanguage: whatsappConfig?.templateLanguage || '',
      configured: Boolean(whatsappConfig?.accessToken && whatsappConfig.phoneNumberId && whatsappConfig.templateName),
      hasAccessToken: Boolean(whatsappConfig?.accessToken)
    }
  };
};

const smsCredentialsFromEncrypted = (
  encryptedCredentials: string,
  provider: SmsProvider
): SmsProviderCredentials => {
  if (!encryptedCredentials) return {};
  const decrypted = decryptPlatformSecret(encryptedCredentials);
  try {
    const parsed: unknown = JSON.parse(decrypted);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return provider === 'meseji' ? { apiKey: decrypted } : {};
    }
    const record = parsed as Record<string, unknown>;
    return {
      apiKey: typeof record.apiKey === 'string' ? record.apiKey : undefined,
      secretKey: typeof record.secretKey === 'string' ? record.secretKey : undefined,
      username: typeof record.username === 'string' ? record.username : undefined,
      accountSid: typeof record.accountSid === 'string' ? record.accountSid : undefined,
      authToken: typeof record.authToken === 'string' ? record.authToken : undefined
    };
  } catch {
    return provider === 'meseji' ? { apiKey: decrypted } : {};
  }
};

const smsGatewayConfigured = (
  provider: SmsProvider,
  credentials: SmsProviderCredentials,
  senderId: string
): boolean => Boolean(senderId.trim()) && missingSmsCredentials(provider, credentials).length === 0;

type WhatsAppSendResult = {
  accepted: boolean;
  messageId?: string;
  error?: string;
  httpStatus: number;
};

const sendWhatsAppTemplate = async (
  config: WhatsAppGatewayConfig,
  recipient: string,
  schoolName: string,
  message: string
): Promise<WhatsAppSendResult> => {
  const request = buildWhatsAppTemplateRequest(config, recipient, schoolName, message);
  const response = await fetch(request.url, { method: 'POST', headers: request.headers, body: request.body });
  const body = await response.json().catch(() => ({})) as Record<string, unknown>;
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const messageId = messages.length && messages[0] && typeof messages[0] === 'object'
    ? (messages[0] as Record<string, unknown>).id
    : undefined;
  const accepted = response.ok && typeof messageId === 'string';
  return {
    accepted,
    messageId: accepted ? messageId : undefined,
    error: accepted ? undefined : extractSmsProviderError(body) || 'Meta did not accept the WhatsApp message.',
    httpStatus: response.status
  };
};

const whatsappConfigFromEncrypted = (encryptedConfig: string): WhatsAppGatewayConfig | undefined => {
  if (!encryptedConfig) return undefined;
  const decrypted = decryptPlatformSecret(encryptedConfig);
  let parsed: unknown;
  try {
    parsed = JSON.parse(decrypted);
  } catch {
    throw new Error('WhatsApp gateway settings are malformed.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('WhatsApp gateway settings are malformed.');
  }
  const record = parsed as Record<string, unknown>;
  return {
    phoneNumberId: typeof record.phoneNumberId === 'string' ? record.phoneNumberId : '',
    businessAccountId: typeof record.businessAccountId === 'string' ? record.businessAccountId : '',
    accessToken: typeof record.accessToken === 'string' ? record.accessToken : '',
    templateName: typeof record.templateName === 'string' ? record.templateName : '',
    templateLanguage: typeof record.templateLanguage === 'string' ? record.templateLanguage : ''
  };
};

type PaymentConnectionTestResult = { verified: boolean; unsupported?: boolean; message: string };
type PaymentCredentials = Record<string, string>;
type CheckoutProvider = 'clickpesa' | 'pesapal' | 'malipo';

const platformTokenCache = new Map<string, { token: string; expiresAt: number }>();
const platformIpnCache = new Map<string, string>();

const getPaymentProviderName = (provider: PlatformGatewayConfig['payment_provider']): string =>
  provider === 'azampay'
    ? 'AzamPay'
    : provider === 'malipo'
      ? 'Malipo by Tunzaa'
      : provider === 'pesapal'
        ? 'Pesapal'
        : provider === 'selcom'
          ? 'Selcom'
          : 'ClickPesa';

const getProviderApiBase = (provider: CheckoutProvider, environment: PlatformGatewayConfig['payment_environment']): string => {
  if (provider === 'clickpesa') return 'https://api.clickpesa.com/third-parties';
  if (provider === 'malipo') return 'https://pay.tunzaa.co.tz';
  return environment === 'sandbox'
    ? 'https://cybqa.pesapal.com/pesapalv3/api'
    : 'https://pay.pesapal.com/v3/api';
};

const getPlatformGatewayToken = async (
  provider: PlatformGatewayConfig['payment_provider'],
  environment: PlatformGatewayConfig['payment_environment'],
  credentials: PaymentCredentials
): Promise<string> => {
  if (provider === 'azampay' || provider === 'selcom') {
    throw new Error(`${getPaymentProviderName(provider)} subscription checkout is not available yet.`);
  }
  if (provider === 'clickpesa' && environment !== 'live') {
    throw new Error('ClickPesa has no sandbox environment. Select Live.');
  }

  const checkoutProvider = provider as CheckoutProvider;
  const cacheKey = `${provider}:${environment}:${crypto.createHash('sha256')
    .update(JSON.stringify(Object.entries(credentials).sort(([a], [b]) => a.localeCompare(b))))
    .digest('hex')}`;
  const cached = platformTokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 10_000) return cached.token;
  if (cached) platformTokenCache.delete(cacheKey);

  const baseUrl = getProviderApiBase(checkoutProvider, environment);
  let token: string | undefined;
  let expiresAt = Date.now() + (provider === 'clickpesa' ? 55 : provider === 'pesapal' ? 4 : 50) * 60_000;
  let response: globalThis.Response;
  if (provider === 'clickpesa') {
    response = await fetch(`${baseUrl}/generate-token`, {
      method: 'POST',
      headers: { 'client-id': credentials.clientId || '', 'api-key': credentials.apiKey || '', Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000)
    });
    const body = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (response.ok && body.success === true && typeof body.token === 'string') token = body.token;
  } else if (provider === 'pesapal') {
    response = await fetch(`${baseUrl}/Auth/RequestToken`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ consumer_key: credentials.consumerKey || '', consumer_secret: credentials.consumerSecret || '' }),
      signal: AbortSignal.timeout(15_000)
    });
    const body = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (response.ok && body.status === '200' && typeof body.token === 'string') {
      token = body.token;
      if (typeof body.expiryDate === 'string') {
        const providerExpiry = Date.parse(body.expiryDate) - 60_000;
        if (Number.isFinite(providerExpiry)) expiresAt = Math.min(expiresAt, providerExpiry);
      }
    }
  } else {
    response = await fetch(`${baseUrl}/accounts/request/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Environment': environment, Accept: 'application/json' },
      body: JSON.stringify({ api_key: credentials.apiKey || '', secret_key: credentials.secretKey || '' }),
      signal: AbortSignal.timeout(15_000)
    });
    const body = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (response.ok && typeof body.access_token === 'string' && typeof body.token_type === 'string'
      && body.token_type.toLowerCase() === 'bearer') {
      token = body.access_token;
      if (typeof body.expires_in === 'number') expiresAt = Date.now() + Math.max(30, body.expires_in - 60) * 1000;
    }
  }

  if (!response.ok || !token) {
    throw new Error(`${getPaymentProviderName(provider)} rejected its authentication credentials.`);
  }
  platformTokenCache.set(cacheKey, { token, expiresAt });
  return token;
};

const isPaymentProvider = (value: unknown): value is PlatformGatewayConfig['payment_provider'] =>
  value === 'clickpesa' || value === 'pesapal' || value === 'selcom' || value === 'azampay' || value === 'malipo';

const testPlatformPaymentConnection = async (
  provider: PlatformGatewayConfig['payment_provider'],
  environment: PlatformGatewayConfig['payment_environment'],
  credentials: PaymentCredentials
): Promise<PaymentConnectionTestResult> => {
  const providerName = getPaymentProviderName(provider);
  if (provider === 'selcom') {
    return { verified: false, unsupported: true, message: `${providerName} connection testing needs the merchant-specific API guide and endpoint.` };
  }
  if (provider === 'azampay') {
    return { verified: false, unsupported: true, message: `${providerName} authentication details are not verified yet, so credentials were not sent.` };
  }
  if (provider === 'clickpesa' && environment !== 'live') {
    return { verified: false, message: 'ClickPesa does not provide a sandbox; select Live to test credentials.' };
  }

  try {
    await getPlatformGatewayToken(provider, environment, credentials);
    return { verified: true, message: `${providerName} credentials verified (${environment}).` };
  } catch {
    return { verified: false, message: `${providerName} credentials could not be authenticated (${environment}).` };
  }
};

const getSavedPlatformPaymentCredentials = (config: PlatformGatewayConfig | undefined): PaymentCredentials => {
  if (!config?.payment_api_key_encrypted) return {};
  const decrypted = decryptPlatformSecret(config.payment_api_key_encrypted);
  try {
    const parsed = JSON.parse(decrypted) as unknown;
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return Object.fromEntries(
        Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
      );
    }
    throw new Error('Saved payment gateway credentials could not be decoded.');
  } catch {
    if (config.payment_provider !== 'clickpesa') {
      throw new Error('Saved payment gateway credentials could not be decoded.');
    }
  }
  return config.payment_provider === 'clickpesa'
    ? { apiKey: decrypted, clientId: config.payment_client_id }
    : {};
};

const subscriptionPaymentFromRow = (row: Record<string, unknown>): SubscriptionPayment => ({
  id: String(row.id),
  schoolId: String(row.school_id),
  packageName: String(row.package_name),
  provider: isPaymentProvider(row.provider) ? row.provider : 'clickpesa',
  billingCycle: row.billing_cycle === 'yearly' ? 'yearly' : 'monthly',
  amount: Number(row.amount),
  currency: 'TZS',
  status: row.status === 'paid' || row.status === 'failed' ? row.status : 'pending',
  createdAt: String(row.created_at),
  paidAt: typeof row.paid_at === 'string' ? row.paid_at : undefined,
  providerReference: typeof row.provider_reference === 'string' ? row.provider_reference : undefined
});

const loadPlatformSubscriptionPayment = async (paymentId: string): Promise<SubscriptionPayment | undefined> => {
  const client = adminSupabaseClient();
  if (!client) return getSubscriptionPayment(paymentId);
  const { data, error } = await client
    .from('subscription_payments')
    .select('*')
    .eq('id', paymentId)
    .maybeSingle();
  if (error) throw new Error('Subscription payment could not be loaded.');
  return data ? subscriptionPaymentFromRow(data as Record<string, unknown>) : undefined;
};

const loadPlatformSubscriptionPayments = async (schoolId?: string): Promise<SubscriptionPayment[]> => {
  const client = adminSupabaseClient();
  if (!client) return listSubscriptionPayments(schoolId);
  const result = schoolId
    ? await client.from('subscription_payments').select('*').eq('school_id', schoolId).order('created_at', { ascending: false })
    : await client.from('subscription_payments').select('*').order('created_at', { ascending: false });
  if (result.error) {
    console.error('Subscription payment database query failed.', {
      code: result.error.code,
      message: result.error.message
    });
    throw new Error('Subscription payments could not be loaded.');
  }
  return ((result.data || []) as Record<string, unknown>[]).map(subscriptionPaymentFromRow);
};

const persistPlatformSubscriptionPayment = async (payment: SubscriptionPayment): Promise<void> => {
  const client = adminSupabaseClient();
  if (!client) {
    createSubscriptionPayment(payment);
    return;
  }
  const { error } = await client.from('subscription_payments').insert({
    id: payment.id,
    school_id: payment.schoolId,
    package_name: payment.packageName,
    provider: payment.provider,
    billing_cycle: payment.billingCycle,
    amount: payment.amount,
    currency: payment.currency,
    status: payment.status,
    created_at: payment.createdAt,
    paid_at: payment.paidAt || null,
    provider_reference: payment.providerReference || null
  });
  if (error) throw new Error('Subscription payment could not be recorded.');
};

const persistPlatformSubscriptionPaymentUpdate = async (payment: SubscriptionPayment): Promise<void> => {
  const client = adminSupabaseClient();
  if (!client) {
    updateSubscriptionPayment(payment);
    return;
  }
  const { error } = await client
    .from('subscription_payments')
    .update({
      status: payment.status,
      paid_at: payment.paidAt || null,
      provider_reference: payment.providerReference || null
    })
    .eq('id', payment.id);
  if (error) throw new Error('Subscription payment status could not be saved.');
};

const applyVerifiedSubscriptionPayment = async (
  payment: SubscriptionPayment,
  providerReference?: string
): Promise<{ payment: SubscriptionPayment; newlyApplied: boolean }> => {
  const client = adminSupabaseClient();
  if (!client) throw new Error('Supabase is required to activate a paid subscription.');
  const { data, error } = await client.rpc('activate_subscription_payment', {
    p_payment_id: payment.id,
    p_provider_reference: providerReference || null
  });
  if (error) throw new Error('Payment was verified, but package activation could not be completed.');
  const updatedPayment = await loadPlatformSubscriptionPayment(payment.id);
  if (!updatedPayment || updatedPayment.status !== 'paid') {
    throw new Error('Verified payment could not be applied to this subscription.');
  }
  return { payment: updatedPayment, newlyApplied: data === true };
};

const getPlatformPublicOrigin = (): string => {
  const configuredOrigin = process.env.FRONTEND_ORIGIN || process.env.RENDER_EXTERNAL_URL;
  if (!configuredOrigin) throw new Error('Set FRONTEND_ORIGIN or use Render so the payment provider can call the subscription callback.');
  let parsed: URL;
  try {
    parsed = new URL(configuredOrigin);
  } catch {
    throw new Error('The platform public URL is invalid.');
  }
  if (parsed.protocol !== 'https:' && process.env.NODE_ENV === 'production') {
    throw new Error('The platform payment callback URL must use HTTPS.');
  }
  return parsed.origin;
};

const getProviderAuthorizationHeader = (
  provider: CheckoutProvider,
  token: string
): string => provider === 'clickpesa' && /^Bearer\s/i.test(token) ? token : `Bearer ${token}`;

const getPesapalIpnId = async (
  environment: PlatformGatewayConfig['payment_environment'],
  token: string,
  callbackUrl: string
): Promise<string> => {
  const cacheKey = `${environment}:${callbackUrl}`;
  const cached = platformIpnCache.get(cacheKey);
  if (cached) return cached;
  const baseUrl = getProviderApiBase('pesapal', environment);
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  const listResponse = await fetch(`${baseUrl}/URLSetup/GetIpnList`, {
    headers,
    signal: AbortSignal.timeout(15_000)
  });
  const listed = await listResponse.json().catch(() => []);
  if (listResponse.ok && Array.isArray(listed)) {
    const existing = listed.find((entry: unknown) =>
      typeof entry === 'object' && entry !== null
      && (entry as Record<string, unknown>).url === callbackUrl
      && typeof (entry as Record<string, unknown>).ipn_id === 'string'
    ) as Record<string, unknown> | undefined;
    if (existing && typeof existing.ipn_id === 'string') {
      platformIpnCache.set(cacheKey, existing.ipn_id);
      return existing.ipn_id;
    }
  }
  const registerResponse = await fetch(`${baseUrl}/URLSetup/RegisterIPN`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: callbackUrl, ipn_notification_type: 'GET' }),
    signal: AbortSignal.timeout(15_000)
  });
  const registered = await registerResponse.json().catch(() => ({})) as Record<string, unknown>;
  if (!registerResponse.ok || registered.status !== '200' || typeof registered.ipn_id !== 'string') {
    throw new Error('Pesapal could not register the payment notification URL.');
  }
  platformIpnCache.set(cacheKey, registered.ipn_id);
  return registered.ipn_id;
};

type ProviderPaymentState = { status: 'pending' | 'paid' | 'failed'; providerReference?: string };

const queryProviderPaymentState = async (
  payment: SubscriptionPayment,
  config: PlatformGatewayConfig
): Promise<ProviderPaymentState> => {
  if (config.payment_provider !== payment.provider) {
    throw new Error('The active platform gateway differs from the gateway used for this pending payment.');
  }
  if (payment.provider === 'azampay' || payment.provider === 'selcom') {
    throw new Error(`${getPaymentProviderName(payment.provider)} payment verification is not available yet.`);
  }
  const credentials = getSavedPlatformPaymentCredentials(config);
  const token = await getPlatformGatewayToken(payment.provider, config.payment_environment, credentials);
  const baseUrl = getProviderApiBase(payment.provider, config.payment_environment);
  const headers = {
    Authorization: getProviderAuthorizationHeader(payment.provider, token),
    Accept: 'application/json'
  };

  if (payment.provider === 'clickpesa') {
    const response = await fetch(`${baseUrl}/payments/${encodeURIComponent(payment.id)}`, {
      headers,
      signal: AbortSignal.timeout(15_000)
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error('ClickPesa could not confirm the payment status.');
    const transactions = Array.isArray(body)
      ? body
      : Array.isArray((body as Record<string, unknown>)?.items)
        ? (body as { items: unknown[] }).items
        : [body];
    const transaction = transactions.find((item: unknown) =>
      typeof item === 'object' && item !== null
      && (item as Record<string, unknown>).orderReference === payment.id
    ) as Record<string, unknown> | undefined;
    if (!transaction) return { status: 'pending' };
    const amount = Number(transaction.collectedAmount);
    if (transaction.collectedCurrency !== 'TZS' || !Number.isFinite(amount) || amount !== payment.amount) {
      throw new Error('ClickPesa payment amount or currency does not match this subscription.');
    }
    const status = String(transaction.status || '').toUpperCase();
    return {
      status: status === 'SUCCESS' || status === 'SETTLED'
        ? 'paid'
        : status === 'FAILED'
          ? 'failed'
          : 'pending',
      providerReference: typeof transaction.paymentReference === 'string'
        ? transaction.paymentReference
        : undefined
    };
  }

  if (payment.provider === 'malipo') {
    if (!payment.providerReference) return { status: 'pending' };
    const response = await fetch(`${baseUrl}/payments/check-status/${encodeURIComponent(payment.providerReference)}`, {
      headers: { ...headers, 'X-Environment': config.payment_environment },
      signal: AbortSignal.timeout(15_000)
    });
    const body = await response.json().catch(() => ({})) as Record<string, unknown>;
    const result = typeof body.data === 'object' && body.data !== null
      ? body.data as Record<string, unknown>
      : body;
    if (!response.ok || body.success === false) throw new Error('Malipo could not confirm the payment status.');
    if (result.transactionID !== payment.providerReference) {
      throw new Error('Malipo returned a different transaction than this subscription.');
    }
    const amount = Number(result.amount);
    if (!Number.isFinite(amount) || amount !== payment.amount) {
      throw new Error('Malipo payment amount does not match this subscription.');
    }
    const status = String(result.status || '').toUpperCase();
    return {
      status: status === 'COMPLETED'
        ? 'paid'
        : status === 'FAILED' || status === 'CANCELLED'
          ? 'failed'
          : 'pending',
      providerReference: payment.providerReference
    };
  }

  if (!payment.providerReference) return { status: 'pending' };
  const response = await fetch(
    `${baseUrl}/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(payment.providerReference)}`,
    { headers, signal: AbortSignal.timeout(15_000) }
  );
  const result = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || result.status !== '200') throw new Error('Pesapal could not confirm the payment status.');
  if (result.order_tracking_id !== payment.providerReference || result.merchant_reference !== payment.id) {
    throw new Error('Pesapal returned a different transaction than this subscription.');
  }
  const amount = Number(result.amount);
  if (result.currency !== 'TZS' || !Number.isFinite(amount) || amount !== payment.amount) {
    throw new Error('Pesapal payment amount or currency does not match this subscription.');
  }
  return {
    status: Number(result.status_code) === 1
      ? 'paid'
      : Number(result.status_code) === 2 || Number(result.status_code) === 3
        ? 'failed'
        : 'pending',
    providerReference: typeof result.confirmation_code === 'string'
      ? result.confirmation_code
      : payment.providerReference
  };
};

const refreshSubscriptionPaymentStatus = async (payment: SubscriptionPayment): Promise<SubscriptionPayment> => {
  if (payment.status !== 'pending') return payment;
  const config = await loadPlatformGatewayConfig();
  if (!config) throw new Error('Platform payment gateway settings are not configured.');
  const providerState = await queryProviderPaymentState(payment, config);
  if (providerState.status === 'paid') {
    const applied = await applyVerifiedSubscriptionPayment(payment, providerState.providerReference);
    if (applied.newlyApplied) {
      await recordPlatformAudit(
        { email: `${getPaymentProviderName(payment.provider)} payment callback` },
        'Subscription payment confirmed',
        `${payment.id} for school ${payment.schoolId} (${payment.packageName}, TZS ${payment.amount.toLocaleString()}) was provider-verified and activated.`
      );
    }
    return applied.payment;
  }
  if (providerState.status === 'failed') {
    const failed = { ...payment, status: 'failed' as const, providerReference: providerState.providerReference || payment.providerReference };
    await persistPlatformSubscriptionPaymentUpdate(failed);
    return failed;
  }
  return payment;
};

const normalizedHttpsUrl = (value: unknown, fieldName: string, optional = false): string => {
  if (typeof value !== 'string' || !value.trim()) {
    if (optional) return '';
    throw new Error(`${fieldName} is required.`);
  }
  const rawValue = value.trim().replace(/\/+$/, '');
  if (rawValue.length > 2048) throw new Error(`${fieldName} is too long.`);
  let url: URL;
  try {
    url = new URL(rawValue);
  } catch {
    throw new Error(`${fieldName} must be a valid HTTPS URL.`);
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error(`${fieldName} must use HTTPS and cannot contain credentials.`);
  }
  return rawValue;
};

const recordPlatformAudit = async (
  actor: { id?: string; email?: string } | null,
  action: string,
  details: string
) => {
  const event: PlatformAuditEvent = {
    id: `audit_${crypto.randomUUID()}`,
    actor_user_id: actor?.id,
    actor_email: actor?.email || 'System',
    action,
    details,
    created_at: new Date().toISOString()
  };
  const client = adminSupabaseClient();
  if (!client) {
    createPlatformAuditEvent(event);
    return;
  }
  const { error } = await client.from('platform_audit_events').insert(event);
  if (error) throw new Error('The action completed, but its platform audit event could not be saved.');
};

const recentSystemErrorEvents: SystemErrorEvent[] = [];
let lastSystemErrorPruneAt = 0;

const rememberSystemErrorEvent = (event: SystemErrorEvent) => {
  recentSystemErrorEvents.unshift(event);
  recentSystemErrorEvents.splice(250);
};

const recordSystemErrorEvent = async (event: SystemErrorEvent): Promise<void> => {
  rememberSystemErrorEvent(event);
  console.error(JSON.stringify({
    type: 'tsms_system_error',
    requestId: event.request_id,
    source: event.source,
    method: event.method,
    endpoint: event.endpoint,
    statusCode: event.status_code,
    summary: event.summary
  }));

  try {
    const client = adminSupabaseClient();
    if (!client) {
      createSystemErrorEvent(event);
      return;
    }

    const { error } = await client.from('system_error_events').insert(event);
    if (error) {
      console.error('Could not persist system error event.', {
        requestId: event.request_id,
        errorCode: error.code
      });
      return;
    }

    if (Date.now() - lastSystemErrorPruneAt > 6 * 60 * 60 * 1000) {
      lastSystemErrorPruneAt = Date.now();
      const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
      const { error: pruneError } = await client
        .from('system_error_events')
        .delete()
        .lt('created_at', cutoff);
      if (pruneError) {
        console.error('Could not prune expired system error events.', {
          requestId: event.request_id,
          errorCode: pruneError.code
        });
      }
    }
  } catch (error) {
    console.error('Could not persist system error event.', {
      requestId: event.request_id,
      cause: sanitizeOperationalError(error instanceof Error ? error.message : String(error))
    });
  }
};

const systemErrorEventResponse = (event: Record<string, unknown>) => ({
  id: String(event.id),
  source: event.source === 'browser' ? 'browser' : 'server',
  requestId: String(event.request_id || ''),
  method: String(event.method || ''),
  endpoint: String(event.endpoint || ''),
  statusCode: typeof event.status_code === 'number' ? event.status_code : null,
  summary: String(event.summary || ''),
  screen: String(event.screen || ''),
  actorUserId: typeof event.actor_user_id === 'string' ? event.actor_user_id : '',
  createdAt: String(event.created_at || '')
});

const auditEventResponse = (event: Record<string, unknown>) => ({
  id: String(event.id),
  actorUserId: typeof event.actor_user_id === 'string' ? event.actor_user_id : '',
  actor: String(event.actor_email || 'System'),
  action: String(event.action || ''),
  details: String(event.details || ''),
  createdAt: String(event.created_at || '')
});

const smsMessageResponse = (record: Record<string, unknown>) => ({
  id: String(record.id),
  createdBy: typeof record.created_by === 'string' ? record.created_by : '',
  providerBatchId: typeof record.provider_batch_id === 'string' ? record.provider_batch_id : '',
  recipientCount: Number(record.recipient_count),
  status: String(record.status),
  errorMessage: typeof record.error_message === 'string' ? record.error_message : '',
  retryOf: typeof record.retry_of === 'string' ? record.retry_of : '',
  createdAt: String(record.created_at)
});

const normalizeSmsStatus = (value: unknown, fallback: SmsMessageRecord['status'] = 'queued'): SmsMessageRecord['status'] => {
  if (typeof value !== 'string') return fallback;
  const status = value.toLowerCase();
  if (status.includes('partial')) return 'partial';
  if (status.includes('deliver')) return 'delivered';
  if (status.includes('fail') || status.includes('reject')) return 'failed';
  if (status.includes('sent')) return 'sent';
  if (status.includes('queue') || status.includes('pending') || status.includes('process') || status.includes('success')) return 'queued';
  return fallback;
};

const providerStatusFrom = (body: Record<string, unknown>): unknown => {
  const nested = body.data && typeof body.data === 'object' ? body.data as Record<string, unknown> : {};
  const result = body.result && typeof body.result === 'object' ? body.result as Record<string, unknown> : {};
  return body.status ?? nested.status ?? result.status;
};

const reserveSmsQuota = async (
  client: SupabaseClient<any, any, any>,
  schoolId: string,
  usageMonth: string,
  recipients: number,
  quota: number | null
) => {
  const { data, error } = await client.rpc('reserve_school_sms_quota', {
    p_school_id: schoolId,
    p_usage_month: usageMonth,
    p_recipients: recipients,
    p_quota: quota
  });
  if (error) throw new Error('SMS quota could not be reserved. Apply the SMS tracking migration and try again.');
  return Number(data);
};

const releaseSmsQuota = async (
  client: SupabaseClient<any, any, any>,
  schoolId: string,
  usageMonth: string,
  recipients: number
) => {
  const { error } = await client.rpc('release_school_sms_quota', {
    p_school_id: schoolId,
    p_usage_month: usageMonth,
    p_recipients: recipients
  });
  if (error) throw new Error('The failed SMS quota reservation could not be released.');
};

type SmsProviderSubmission = {
  status: SmsMessageRecord['status'];
  batchId?: string;
  error?: string;
  httpStatus: number;
  totalRecipients: number;
  failedRecipients: number;
  unknownRecipients: number;
  quotaReleasableFailures: number;
};

const providerBatchIdFrom = (body: Record<string, unknown>): string | undefined => {
  const nested = body.data && typeof body.data === 'object' ? body.data as Record<string, unknown> : {};
  const result = body.result && typeof body.result === 'object' ? body.result as Record<string, unknown> : {};
  const value = body.batchId ?? body.batch_id ?? body.request_id ?? body.sid
    ?? nested.batchId ?? nested.batch_id ?? nested.request_id ?? nested.sid
    ?? result.batchId ?? result.batch_id ?? result.request_id ?? result.sid;
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
};

const responseIndicatesSmsFailure = (body: Record<string, unknown>): boolean => {
  const nested = body.SMSMessageData && typeof body.SMSMessageData === 'object'
    ? body.SMSMessageData as Record<string, unknown>
    : {};
  const rawStatus = String(providerStatusFrom(body) ?? '').toLowerCase();
  if (body.success === false || nested.success === false || /fail|reject|error/.test(rawStatus)) return true;

  const recipients = Array.isArray(nested.Recipients) ? nested.Recipients : [];
  return recipients.some(recipient => {
    if (!recipient || typeof recipient !== 'object') return false;
    const status = String((recipient as Record<string, unknown>).status ?? '').toLowerCase();
    return status !== '' && !/success|sent|queued|accepted/.test(status);
  });
};

const africaTalkingRecipientCounts = (body: Record<string, unknown>) => {
  const smsData = body.SMSMessageData && typeof body.SMSMessageData === 'object'
    ? body.SMSMessageData as Record<string, unknown>
    : {};
  if (!Array.isArray(smsData.Recipients)) return undefined;
  const recipients = smsData.Recipients.filter(recipient => recipient && typeof recipient === 'object') as Record<string, unknown>[];
  const accepted = recipients.filter(recipient => /success|sent|queued|accepted/i.test(String(recipient.status ?? ''))).length;
  return { accepted, failed: recipients.length - accepted };
};

const sendSmsThroughProvider = async (
  provider: SmsProvider,
  credentials: SmsProviderCredentials,
  senderId: string,
  message: string,
  contacts: string[]
): Promise<SmsProviderSubmission> => {
  if (provider === 'twilio' || provider === 'newhope') {
    const isNewHope = provider === 'newhope';
    const outcomes: { accepted: boolean; unknown: boolean; batchId?: string; error?: string; httpStatus?: number }[] = [];
    for (const contact of contacts) {
      const request = buildSmsProviderRequest(provider, credentials, senderId, message, [contact]);
      try {
        if (isNewHope) await waitForNewHopeRequestSlot();
        const response = await fetch(request.url, { method: 'POST', headers: request.headers, body: request.body });
        const body = await response.json().catch(() => ({})) as Record<string, unknown>;
        const accepted = response.ok && (isNewHope
          ? newHopeSmsAccepted(body, response.status)
          : !responseIndicatesSmsFailure(body));
        outcomes.push({
          accepted,
          unknown: false,
          batchId: providerBatchIdFrom(body)
            || (isNewHope && typeof body.id === 'string' ? body.id : undefined),
          error: accepted ? undefined : extractSmsProviderError(body) || `${smsProviderLabel(provider)} rejected this recipient.`,
          httpStatus: response.status
        });
      } catch {
        outcomes.push({
          accepted: false,
          unknown: true,
          error: `Could not confirm whether ${smsProviderLabel(provider)} accepted this recipient.`
        });
      }
    }

    const acceptedCount = outcomes.filter(outcome => outcome.accepted).length;
    const failed = outcomes.filter(outcome => !outcome.accepted && !outcome.unknown);
    const unknown = outcomes.filter(outcome => outcome.unknown);
    const submissionSummary = classifySmsSubmission(acceptedCount, failed.length, unknown.length);
    return {
      status: submissionSummary.status,
      batchId: outcomes.find(outcome => outcome.batchId)?.batchId,
      error: [...failed, ...unknown]
        .map(outcome => outcome.error)
        .filter((value): value is string => Boolean(value))
        .join('; ') || undefined,
      httpStatus: failed.find(outcome => outcome.httpStatus)?.httpStatus ?? outcomes.at(-1)?.httpStatus ?? 502,
      totalRecipients: acceptedCount,
      failedRecipients: failed.length,
      unknownRecipients: unknown.length,
      quotaReleasableFailures: submissionSummary.quotaReleasableFailures
    };
  }

  const request = buildSmsProviderRequest(provider, credentials, senderId, message, contacts);
  let response: Awaited<ReturnType<typeof globalThis.fetch>>;
  try {
    response = await fetch(request.url, { method: 'POST', headers: request.headers, body: request.body });
  } catch {
    return {
      status: 'unknown',
      error: `Could not confirm whether ${smsProviderLabel(provider)} accepted the SMS request.`,
      httpStatus: 502,
      totalRecipients: 0,
      failedRecipients: 0,
      unknownRecipients: contacts.length,
      quotaReleasableFailures: 0
    };
  }
  const body = await response.json().catch(() => ({})) as Record<string, unknown>;
  const africaTalkingCounts = provider === 'africas_talking' ? africaTalkingRecipientCounts(body) : undefined;
  const darsmsData = provider === 'darsms' && body.data && typeof body.data === 'object'
    ? body.data as Record<string, unknown>
    : {};
  const darsmsQueued = Number.isInteger(darsmsData.queued) && Number(darsmsData.queued) >= 0
    ? Number(darsmsData.queued)
    : undefined;
  const providerFailed = provider === 'darsms'
    ? !response.ok || body.success !== true
    : africaTalkingCounts
      ? africaTalkingCounts.accepted === 0
      : !response.ok || responseIndicatesSmsFailure(body) || normalizeSmsStatus(providerStatusFrom(body)) === 'failed';
  const status = providerFailed
    ? 'failed'
    : africaTalkingCounts?.failed ? 'partial' : normalizeSmsStatus(providerStatusFrom(body));
  const failedRecipients = africaTalkingCounts?.failed ?? (providerFailed ? contacts.length : 0);
  const recipientCount = Number(body.total_recipients ?? contacts.length);
  return {
    status,
    batchId: providerBatchIdFrom(body),
    error: providerFailed || status === 'partial'
      ? extractSmsProviderError(body) || `${smsProviderLabel(provider)} did not accept every recipient.`
      : undefined,
    httpStatus: response.status,
    totalRecipients: darsmsQueued ?? africaTalkingCounts?.accepted
      ?? (Number.isInteger(recipientCount) && recipientCount >= 0 ? recipientCount : contacts.length),
    failedRecipients,
    unknownRecipients: 0,
    quotaReleasableFailures: failedRecipients
  };
};

const sendTrackedSms = async (
  client: SupabaseClient<any, any, any>,
  schoolId: string,
  actorId: string,
  message: string,
  contacts: string[],
  provider: SmsProvider,
  credentials: SmsProviderCredentials,
  smsSenderId: string,
  monthlyQuota: number | null,
  retryOf?: string
) => {
  const usageMonth = new Date().toISOString().slice(0, 7);
  const usedCount = await reserveSmsQuota(client, schoolId, usageMonth, contacts.length, monthlyQuota);
  if (usedCount < 0) {
    const { data: usageRow, error } = await client
      .from('school_sms_usage')
      .select('sent_count')
      .eq('school_id', schoolId)
      .eq('usage_month', usageMonth)
      .maybeSingle();
    if (error) throw new Error('Current SMS quota usage could not be loaded.');
    return {
      statusCode: 403,
      body: { error: `Monthly SMS quota reached (${Number(usageRow?.sent_count || 0)}/${monthlyQuota}). Upgrade for more messages.` }
    };
  }

  const smsId = `sms_${crypto.randomUUID()}`;
  const createdAt = new Date().toISOString();
  const payload = encryptPlatformSecret(JSON.stringify({ message, contacts, provider }));
  const { error: insertError } = await client.from('school_sms_messages').insert({
    id: smsId,
    school_id: schoolId,
    created_by: actorId,
    recipient_count: contacts.length,
    status: 'queued',
    encrypted_payload: payload,
    retry_of: retryOf || null,
    created_at: createdAt,
    updated_at: createdAt
  });
  if (insertError) {
    await releaseSmsQuota(client, schoolId, usageMonth, contacts.length);
    throw new Error('SMS history could not be saved. Apply the SMS tracking migration and try again.');
  }

  let submission: SmsProviderSubmission;
  try {
    submission = await sendSmsThroughProvider(provider, credentials, smsSenderId, message, contacts);
  } catch (error) {
    const failure = error instanceof Error ? error.message : `${smsProviderLabel(provider)} could not prepare the SMS request.`;
    await releaseSmsQuota(client, schoolId, usageMonth, contacts.length);
    const updateResult = await client
      .from('school_sms_messages')
      .update({ status: 'failed', error_message: failure, updated_at: new Date().toISOString() })
      .eq('id', smsId)
      .eq('school_id', schoolId);
    return {
      statusCode: 502,
      body: {
        smsId,
        status: 'failed',
        error: updateResult.error
          ? `${failure} The quota was released, but the history record could not be updated.`
          : failure
      }
    };
  }

  if (submission.quotaReleasableFailures > 0) {
    await releaseSmsQuota(client, schoolId, usageMonth, submission.quotaReleasableFailures);
  }
  const updateResult = await client
    .from('school_sms_messages')
    .update({
      provider_batch_id: submission.batchId || null,
      status: submission.status,
      error_message: submission.error || null,
      updated_at: new Date().toISOString()
    })
    .eq('id', smsId)
    .eq('school_id', schoolId);
  if (updateResult.error) {
    return {
      statusCode: 502,
      body: {
        smsId,
        status: 'unknown',
        error: 'The provider responded, but the SMS result could not be saved. Check SMS history before retrying.'
      }
    };
  }

  if (submission.status === 'failed') {
    return {
      statusCode: submission.httpStatus >= 400 && submission.httpStatus < 500 ? submission.httpStatus : 502,
      body: {
        smsId,
        status: submission.status,
        error: `${smsProviderLabel(provider)} rejected the SMS request.`,
        details: submission.error,
        provider: smsProviderLabel(provider),
        providerHttpStatus: submission.httpStatus
      }
    };
  }
  if (submission.status === 'unknown') {
    return {
      statusCode: 502,
      body: {
        smsId,
        status: submission.status,
        error: `${submission.error || `${smsProviderLabel(provider)} could not confirm acceptance.`} The quota remains reserved until the outcome is confirmed.`
      }
    };
  }
  return {
    statusCode: 202,
    body: {
      smsId,
      batchId: submission.batchId,
      status: submission.status,
      totalRecipients: contacts.length,
      acceptedRecipients: submission.totalRecipients,
      failedRecipients: submission.failedRecipients,
      unknownRecipients: submission.unknownRecipients,
      details: submission.error,
      provider: smsProviderLabel(provider)
    }
  };
};

const resolveSmsGateway = async () => {
  const config = await loadPlatformGatewayConfig();
  const savedProvider: unknown = config?.sms_provider;
  if (savedProvider && !isSmsProvider(savedProvider)) {
    throw new Error('The saved SMS provider is no longer supported. Select and save a supported provider in System Owner settings.');
  }
  const provider = isSmsProvider(savedProvider) ? savedProvider : 'meseji';
  const credentials = smsCredentialsFromEncrypted(config?.sms_api_key_encrypted || '', provider);
  if (provider === 'meseji' && !credentials.apiKey) credentials.apiKey = mesejiApiKey || '';
  const resolvedSender = config?.sms_sender_id || (provider === 'meseji' ? senderId : '');
  return {
    config,
    provider,
    credentials,
    senderId: resolvedSender,
    configured: smsGatewayConfigured(provider, credentials, resolvedSender)
  };
};

app.use((request, response, next) => {
  const requestId = crypto.randomUUID();
  response.setHeader('X-Request-ID', requestId);
  let responseSummary = '';
  const originalJson = response.json.bind(response);
  response.json = (body: unknown) => {
    if (response.statusCode >= 500 && body && typeof body === 'object' && !Array.isArray(body)) {
      const error = (body as Record<string, unknown>).error;
      const message = (body as Record<string, unknown>).message;
      const detail = typeof error === 'string' ? error : typeof message === 'string' ? message : '';
      if (detail) responseSummary = sanitizeOperationalError(detail);
    }
    return originalJson(body);
  };

  response.once('finish', () => {
    if (!request.path.startsWith('/api/') || response.statusCode < 500) return;
    const routePath = request.route?.path;
    const endpoint = typeof routePath === 'string'
      ? `${request.baseUrl}${routePath}`.slice(0, 200)
      : request.path.slice(0, 200);
    const event: SystemErrorEvent = {
      id: requestId,
      source: 'server',
      request_id: requestId,
      method: request.method.slice(0, 12),
      endpoint,
      status_code: response.statusCode,
      summary: responseSummary || `The server returned HTTP ${response.statusCode} without a safe error detail.`,
      screen: '',
      created_at: new Date().toISOString()
    };
    void recordSystemErrorEvent(event);
  });
  next();
});

app.use('/api/payments/webhook', express.raw({ type: 'application/json', limit: '16kb' }));
app.use(express.json({ limit: '25mb' }));

app.use((request, response, next) => {
  if (frontendOrigin) {
    const origin = request.header('origin');
    if (origin && origin !== frontendOrigin) {
      response.status(403).json({ error: 'Origin is not allowed.' });
      return;
    }
    response.setHeader('Access-Control-Allow-Origin', frontendOrigin);
    response.setHeader('Vary', 'Origin');
    response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  }
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.options('*', (_request, response) => response.status(204).send());

const authenticatedUser = async (request: Request, allowPortalPasswordChange = false) => {
  const token = request.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (!supabaseUrl || !supabasePublishableKey || !token) return null;
  const client = createClient(supabaseUrl, supabasePublishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  if (!allowPortalPasswordChange && requiresPortalPasswordChange(data.user.app_metadata)) return null;
  return data.user;
};

const isSystemOwner = (user: Awaited<ReturnType<typeof authenticatedUser>>): boolean =>
  hasSystemOwnerRole(user?.app_metadata);

const adminSupabaseClient = () => {
  if (!supabaseUrl || !supabaseSecretKey) return null;
  return createClient(supabaseUrl, supabaseSecretKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
};

const authenticatedSchoolMembership = async (
  request: Request,
  allowedRoles: string[] = ['owner', 'admin', 'bursar'],
  schoolIdOverride?: string,
  allowInactiveSubscription = false
) => {
  const user = await authenticatedUser(request);
  if (!user) return null;
  const schoolId = typeof schoolIdOverride === 'string'
    ? schoolIdOverride.trim()
    : typeof request.body?.schoolId === 'string' ? request.body.schoolId.trim() : '';
  if (!schoolId) return null;
  const client = adminSupabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from('school_members')
    .select('school_id, role')
    .eq('auth_user_id', user.id)
    .eq('school_id', schoolId)
    .maybeSingle();
  if (error || !data || !allowedRoles.includes(data.role)) return null;
  if (!allowInactiveSubscription) {
    const subscription = await loadSchoolPackageEntitlements(client, schoolId);
    if (!subscription?.subscriptionActive) return null;
  }
  return { user, schoolId, role: data.role, client };
};

const loadSchoolPaymentConfig = async (client: SupabaseClient<any, any, any>, schoolId: string) => {
  const { data } = await client
    .from('payment_configs')
    .select('merchant_id, encrypted_api_key, provider, active')
    .eq('school_id', schoolId)
    .maybeSingle();
  if (data && data.active) {
    return {
      merchantId: data.merchant_id as string,
      apiKey: data.encrypted_api_key as string,
      provider: data.provider as string
    };
  }
  const local = getPaymentConfig(schoolId);
  if (!local) return null;
  return { ...local, provider: 'clickpesa' };
};

const loadSchoolPackageEntitlements = async (client: SupabaseClient<any, any, any>, schoolId: string) => {
  const { data, error } = await client
    .from('schools')
    .select('profile, created_at')
    .eq('id', schoolId)
    .maybeSingle();
  if (error || !data) return null;
  const profile = data.profile as Record<string, unknown> | null;
  const packageEntitlements = getSchoolPackageEntitlements(profile, data.created_at);
  return {
    packageName: isSchoolTrialActive(profile, data.created_at) ? 'Trial preview' : packageEntitlements.name,
    entitlements: packageEntitlements,
    subscriptionActive: isSchoolSubscriptionActive(profile, data.created_at)
  };
};

const isRateLimited = (ip: string) => {
  const now = Date.now();
  const recentRequests = (requestLog.get(ip) || []).filter(timestamp => now - timestamp < 60_000);
  recentRequests.push(now);
  requestLog.set(ip, recentRequests);
  return recentRequests.length > 20;
};

const recordSchoolSecurityActivity = async (
  client: SupabaseClient<any, any, any>,
  schoolId: string,
  user: NonNullable<Awaited<ReturnType<typeof authenticatedUser>>>,
  event: NonNullable<ReturnType<typeof getSchoolSecurityEvent>>
) => {
  const now = new Date().toISOString();
  const entry = {
    id: `audit_${crypto.randomUUID()}`,
    action: event.action,
    details: event.details,
    actor: user.email || 'School user',
    time: now
  };
  const { error } = await client.from('school_records').upsert({
    school_id: schoolId,
    collection: 'auditLogs',
    record_id: entry.id,
    payload: entry,
    updated_at: now
  }, { onConflict: 'school_id,collection,record_id' });
  if (error) throw new Error('The school security activity could not be saved.');
  return entry;
};

const recordPortalSignInFailure = async (request: Request): Promise<void> => {
  if (isRateLimited(`portal-sign-in:${request.ip}`)) return;
  const requestId = crypto.randomUUID();
  await recordSystemErrorEvent({
    id: requestId,
    source: 'server',
    request_id: requestId,
    method: request.method,
    endpoint: '/api/auth/portal/login',
    status_code: 401,
    summary: 'Portal sign-in was rejected. Username and credentials were omitted.',
    screen: 'login',
    created_at: new Date().toISOString()
  });
};

const recordSchoolPortalSignInFailure = async (
  client: SupabaseClient<any, any, any>,
  schoolId: string
): Promise<void> => {
  const now = new Date().toISOString();
  const entry = {
    id: `audit_${crypto.randomUUID()}`,
    action: 'Sign-in failed',
    details: 'Portal credentials were rejected. The attempt source was not verified.',
    actor: 'Unverified sign-in attempt',
    time: now
  };
  const { error } = await client.from('school_records').upsert({
    school_id: schoolId,
    collection: 'auditLogs',
    record_id: entry.id,
    payload: entry,
    updated_at: now
  }, { onConflict: 'school_id,collection,record_id' });
  if (error) throw new Error('Rejected portal sign-in activity could not be saved.');
};

app.post('/api/security/activity', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request, true);
  if (!user) {
    response.status(401).json({ error: 'Sign in to record security activity.' });
    return;
  }
  const event = getSchoolSecurityEvent(request.body?.event);
  if (!event) {
    response.status(400).json({ error: 'Unsupported security activity.' });
    return;
  }

  const requestedSchoolId = typeof request.body?.schoolId === 'string'
    ? request.body.schoolId.trim()
    : '';
  if (requestedSchoolId.length > 200) {
    response.status(400).json({ error: 'Invalid school identifier.' });
    return;
  }
  if (isSystemOwner(user) && !requestedSchoolId) {
    try {
      await recordPlatformAudit(user, event.action, event.details);
      response.status(202).json({ accepted: true });
    } catch (error) {
      response.status(502).json({ error: error instanceof Error ? error.message : 'The platform security activity could not be saved.' });
    }
    return;
  }

  const client = adminSupabaseClient();
  if (!client) {
    response.status(503).json({ error: 'Security activity storage is not configured.' });
    return;
  }

  let schoolId = '';
  try {
    let membershipsQuery = client
      .from('school_members')
      .select('school_id')
      .eq('auth_user_id', user.id);
    if (requestedSchoolId) membershipsQuery = membershipsQuery.eq('school_id', requestedSchoolId);
    const { data: memberships, error: membershipError } = await membershipsQuery.limit(2);
    if (membershipError) throw new Error('School membership could not be verified.');
    if ((memberships || []).length > 1) {
      response.status(409).json({ error: 'Choose a school-specific account to record security activity.' });
      return;
    }
    schoolId = memberships?.[0]?.school_id || '';

    if (!schoolId) {
      let portalQuery = client
        .from('student_portal_accounts')
        .select('school_id')
        .eq('auth_user_id', user.id)
        .eq('status', 'active');
      if (requestedSchoolId) portalQuery = portalQuery.eq('school_id', requestedSchoolId);
      const { data: portalAccount, error: portalError } = await portalQuery.maybeSingle();
      if (portalError) throw new Error('Portal account could not be verified.');
      schoolId = portalAccount?.school_id || '';
    }

    if (!schoolId || (requestedSchoolId && requestedSchoolId !== schoolId)) {
      response.status(403).json({ error: 'This account is not linked to the requested school.' });
      return;
    }

    const entry = await recordSchoolSecurityActivity(client, schoolId, user, event);
    response.status(202).json({ accepted: true, entry });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'The school security activity could not be saved.' });
  }
});

app.post('/api/security/auth-event', async (request: Request, response: Response) => {
  if (isRateLimited(`security-event:${request.ip}`)) {
    response.status(429).json({ error: 'Too many security event reports. Try again shortly.' });
    return;
  }
  const event = getPublicSecurityEvent(request.body?.event);
  if (!event) {
    response.status(400).json({ error: 'Unsupported public security event.' });
    return;
  }

  const requestId = crypto.randomUUID();
  await recordSystemErrorEvent({
    id: requestId,
    source: 'browser',
    request_id: requestId,
    method: 'CLIENT',
    endpoint: 'login/security-event',
    status_code: event.statusCode,
    summary: event.summary,
    screen: 'login',
    created_at: new Date().toISOString()
  });
  response.status(202).json({ accepted: true });
});

const normalizeContacts = (value: unknown): string[] => {
  if (typeof value !== 'string') return [];

  return value
    .split(',')
    .map(contact => contact.trim().replace(/\s+/g, ''))
    .filter(Boolean)
    .map(contact => contact.startsWith('+') ? contact.slice(1) : contact)
    .filter(contact => /^255\d{9}$/.test(contact));
};

app.get('/health', (_request, response) => {
  response.json({ ok: true, storage: supabaseUrl ? 'supabase-pending-cutover' : 'sqlite', providerConfigured: Boolean(mesejiApiKey) });
});

app.put('/api/library/write', async (request: Request, response: Response) => {
  const membership = await authenticatedSchoolMembership(request, ['owner', 'admin', 'librarian']);
  if (!membership) {
    response.status(403).json({ error: 'Only an owner, administrator, or librarian can manage library records.' });
    return;
  }

  const collection = request.body?.collection;
  if (!['libraryBooks', 'libraryLoans'].includes(collection)) {
    response.status(400).json({ error: 'A valid library collection is required.' });
    return;
  }

  if (typeof request.body?.deleteId === 'string' && collection === 'libraryBooks') {
    const { error } = await membership.client
      .from('school_records')
      .delete()
      .eq('school_id', membership.schoolId)
      .eq('collection', 'libraryBooks')
      .eq('record_id', request.body.deleteId);
    if (error) {
      response.status(502).json({ error: 'The library book could not be deleted.' });
      return;
    }
    response.status(204).send();
    return;
  }

  const record = request.body?.record;
  const recordId = typeof record?.id === 'string' ? record.id : '';
  if (!recordId) {
    response.status(400).json({ error: 'A library record id is required.' });
    return;
  }

  if (collection === 'libraryBooks') {
    if (typeof record.title !== 'string' || !record.title.trim()
      || typeof record.author !== 'string' || !record.author.trim()
      || !Number.isInteger(record.totalCopies)
      || record.totalCopies < 0
      || !Number.isInteger(record.availableCopies)
      || record.availableCopies < 0
      || record.availableCopies > record.totalCopies) {
      response.status(400).json({ error: 'The library book information is invalid.' });
      return;
    }
  }

  if (collection === 'libraryLoans') {
    if (typeof record.bookId !== 'string' || !record.bookId
      || typeof record.studentId !== 'string' || !record.studentId
      || typeof record.dueAt !== 'string' || !record.dueAt) {
      response.status(400).json({ error: 'The library loan information is invalid.' });
      return;
    }
  }

  const { error } = await membership.client
    .from('school_records')
    .upsert({
      school_id: membership.schoolId,
      collection,
      record_id: recordId,
      payload: record,
      updated_at: new Date().toISOString()
    }, { onConflict: 'school_id,collection,record_id' });
  if (error) {
    response.status(502).json({ error: 'The library record could not be saved.' });
    return;
  }
  response.status(204).send();
});

app.put('/api/teacher/academic-write', async (request: Request, response: Response) => {
  const membership = await authenticatedSchoolMembership(request, ['owner', 'admin', 'academic_master', 'teacher']);
  if (!membership) {
    response.status(403).json({ error: 'You do not belong to this school with permission to write academic records.' });
    return;
  }

  const collection = request.body?.collection;
  const record = request.body?.record;
  if (!['attendanceRecords', 'examRecords'].includes(collection) || !record || typeof record !== 'object') {
    response.status(400).json({ error: 'A valid attendance or exam record is required.' });
    return;
  }
  const schoolPackage = await loadSchoolPackageEntitlements(membership.client, membership.schoolId);
  if (!schoolPackage) {
    response.status(502).json({ error: 'The school package could not be verified before saving academic records.' });
    return;
  }
  const requiredEntitlement = collection === 'attendanceRecords' ? 'attendance' : 'examMarks';
  if (!schoolPackage.entitlements.entitlements.includes(requiredEntitlement)) {
    response.status(403).json({ error: `${collection === 'attendanceRecords' ? 'Attendance' : 'Exam marks'} are not included in the ${schoolPackage.packageName} package.` });
    return;
  }

  let persistedRecord = record as Record<string, unknown>;
  if (collection === 'examRecords') {
    const examRecord = record as Partial<ExamRecord>;
    const totalScore = examRecord.totalScore;
    const expectedGrade = typeof examRecord.totalScore === 'number'
      ? totalScore! >= 75 ? 'A'
        : totalScore! >= 65 ? 'B'
          : totalScore! >= 45 ? 'C'
            : totalScore! >= 30 ? 'D'
              : 'F'
      : null;
    const expectedPoints = expectedGrade === 'A' ? 1
      : expectedGrade === 'B' ? 2
        : expectedGrade === 'C' ? 3
          : expectedGrade === 'D' ? 4 : 5;
    const validExamTypes = ['Midterm 1', 'Terminal 1', 'Midterm 2', 'Annual / Mock'];
    if (typeof examRecord.id !== 'string' || !examRecord.id.trim()
      || typeof examRecord.studentId !== 'string' || !examRecord.studentId.trim()
      || typeof examRecord.classLevel !== 'string' || !examRecord.classLevel.trim()
      || typeof examRecord.stream !== 'string'
      || typeof examRecord.subjectCode !== 'string'
      || typeof examRecord.subjectName !== 'string' || !examRecord.subjectName.trim()
      || typeof examRecord.term !== 'string' || !examRecord.term.trim()
      || !validExamTypes.includes(examRecord.examType || '')
      || !Number.isInteger(examRecord.year)
      || !Number.isInteger(examRecord.continuousAssessment) || examRecord.continuousAssessment! < 0 || examRecord.continuousAssessment! > 30
      || !Number.isInteger(examRecord.finalExamScore) || examRecord.finalExamScore! < 0 || examRecord.finalExamScore! > 70
      || !Number.isFinite(totalScore) || totalScore !== examRecord.continuousAssessment! + examRecord.finalExamScore!
      || examRecord.grade !== expectedGrade || examRecord.points !== expectedPoints
      || !['Draft', 'Pending Approval', 'Rejected', 'Published'].includes(examRecord.status || '')) {
      response.status(400).json({ error: 'The exam record has invalid assessment, score, grade, or status values.' });
      return;
    }

    if (['teacher', 'academic_master'].includes(membership.role) && !['Draft', 'Pending Approval'].includes(examRecord.status)) {
      response.status(403).json({ error: 'Teachers can save drafts or submit marks for academic master approval; they cannot publish or reject marks.' });
      return;
    }
  }

  let activityActor = membership.user.email || membership.user.id;
  if (['teacher', 'academic_master'].includes(membership.role)) {
    const { data: staffRecords } = await membership.client
      .from('school_records')
      .select('payload')
      .eq('school_id', membership.schoolId)
      .eq('collection', 'staff');
    const staffMember = (staffRecords || [])
      .map(row => row.payload)
      .find(payload => typeof payload?.email === 'string'
        && payload.email.trim().toLowerCase() === membership.user.email?.trim().toLowerCase());
    if (!staffMember) {
      response.status(403).json({ error: 'No teaching assignment record was found for this account.' });
      return;
    }

    activityActor = typeof staffMember.fullName === 'string' && membership.user.email
      ? `${staffMember.fullName} (${membership.user.email})`
      : typeof staffMember.fullName === 'string'
        ? staffMember.fullName
        : activityActor;
    const teachingAssignments = Array.isArray(staffMember.teachingAssignments)
      ? staffMember.teachingAssignments.filter((assignment: unknown): assignment is { className: string; subjectName: string } =>
          Boolean(assignment)
          && typeof assignment === 'object'
          && typeof (assignment as { className?: unknown }).className === 'string'
          && typeof (assignment as { subjectName?: unknown }).subjectName === 'string'
        )
      : [];
    const assignedClasses = teachingAssignments.length
      ? Array.from(new Set(teachingAssignments.map(assignment => assignment.className.trim()).filter(Boolean)))
      : Array.isArray(staffMember.assignedClasses)
      ? staffMember.assignedClasses.map((value: unknown) => String(value).trim()).filter(Boolean)
      : [];
    const teachingSubjects = teachingAssignments.length
      ? Array.from(new Set(teachingAssignments.map(assignment => assignment.subjectName.trim()).filter(Boolean)))
      : Array.isArray(staffMember.teachingSubjects)
      ? staffMember.teachingSubjects.map((value: unknown) => String(value).trim()).filter(Boolean)
      : [];
    const classTeacherClasses = Array.isArray(staffMember.classTeacherClasses)
      ? staffMember.classTeacherClasses.map((value: unknown) => String(value).trim()).filter(Boolean)
      : [];
    const normalizeClass = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
    const teachingAssignmentMatchesClass = (assigned: string, classLevel: string, stream: string) => {
      const normalizedAssigned = normalizeClass(assigned);
      const normalizedLevel = normalizeClass(classLevel);
      const normalizedFullClass = normalizeClass(`${classLevel} ${stream}`.trim());
      return normalizedAssigned === normalizedLevel
        || normalizedAssigned === normalizedFullClass
        || Boolean(normalizedLevel && normalizedAssigned.startsWith(`${normalizedLevel} `));
    };
    const fullClass = `${record.classLevel || ''} ${record.stream || ''}`.trim();
    const classAllowedForTeaching = assignedClasses.some((assigned: string) =>
      teachingAssignmentMatchesClass(assigned, record.classLevel || '', record.stream || '')
    );
    const classAllowedForClassTeacher = collection === 'attendanceRecords'
      && classTeacherClasses.some(assigned =>
        normalizeClass(assigned) === normalizeClass(record.classLevel || '')
        || normalizeClass(assigned) === normalizeClass(fullClass)
      );
    const classAllowed = classAllowedForTeaching || classAllowedForClassTeacher;
    if (!classAllowed) {
      response.status(403).json({ error: 'This class is not assigned to this account.' });
      return;
    }

    if (collection === 'examRecords') {
      const examRecord = record as Partial<ExamRecord>;
      const subjectName = typeof examRecord.subjectName === 'string' ? examRecord.subjectName : '';
      const hasSpecificAssignments = teachingAssignments.length > 0;
      const subjectAllowed = hasSpecificAssignments
        ? teachingAssignments.some(assignment => {
            const assignedClass = assignment.className.trim();
            const assignedSubject = assignment.subjectName.trim();
            const assignedClassMatches = teachingAssignmentMatchesClass(
              assignedClass,
              examRecord.classLevel || '',
              examRecord.stream || ''
            );
            return assignedClassMatches
              && subjectName.toLowerCase().startsWith(assignedSubject.toLowerCase());
          })
        : teachingSubjects.some((subject: string) =>
            subjectName.toLowerCase().startsWith(subject.toLowerCase())
          );
      if (!subjectAllowed) {
        response.status(403).json({ error: 'This subject is not assigned to this account.' });
        return;
      }

      const { data: studentRow, error: studentError } = await membership.client
        .from('school_records')
        .select('payload')
        .eq('school_id', membership.schoolId)
        .eq('collection', 'students')
        .eq('record_id', examRecord.studentId)
        .maybeSingle();
      if (studentError) {
        response.status(502).json({ error: 'The student record could not be verified before saving marks.' });
        return;
      }
      const studentPayload = studentRow?.payload;
      if (!studentPayload
        || typeof studentPayload.classLevel !== 'string'
        || !sameClassLocation(
          studentPayload.classLevel,
          typeof studentPayload.stream === 'string' ? studentPayload.stream : '',
          examRecord.classLevel,
          examRecord.stream
        )) {
        response.status(403).json({ error: 'This student is not registered in the selected class and stream.' });
        return;
      }

      const { data: existingRecord, error: existingRecordError } = await membership.client
        .from('school_records')
        .select('payload')
        .eq('school_id', membership.schoolId)
        .eq('collection', 'examRecords')
        .eq('record_id', examRecord.id)
        .maybeSingle();
      if (existingRecordError) {
        response.status(502).json({ error: 'The existing exam record could not be checked before saving.' });
        return;
      }
      if (existingRecord?.payload?.status === 'Published') {
        response.status(403).json({ error: 'Published marks are locked. Ask the academic master to reopen the submission.' });
        return;
      }
      if (typeof existingRecord?.payload?.submittedById === 'string'
        && existingRecord.payload.submittedById !== membership.user.id) {
        response.status(403).json({ error: 'This exam record was submitted by another teacher.' });
        return;
      }

      persistedRecord = {
        ...record,
        submissionId: getExamSubmissionId(examRecord as ExamRecord, membership.user.id),
        submittedById: membership.user.id,
        enteredBy: typeof staffMember.fullName === 'string'
          ? staffMember.fullName
          : membership.user.email || 'Teacher',
        ...(examRecord.status === 'Pending Approval'
          ? { reviewedBy: undefined, reviewedAt: undefined, reviewNotes: undefined }
          : {})
      };
    }
  }

  if (collection === 'examRecords') {
    const { data: schoolRow, error: schoolError } = await membership.client
      .from('schools')
      .select('profile')
      .eq('id', membership.schoolId)
      .maybeSingle();
    if (schoolError || !schoolRow) {
      response.status(502).json({ error: 'The school subject settings could not be verified before saving marks.' });
      return;
    }
    const profile = schoolRow.profile && typeof schoolRow.profile === 'object'
      ? schoolRow.profile as Record<string, unknown>
      : {};
    const offeredSubjects = Array.isArray(profile.availableSubjects)
      ? profile.availableSubjects.filter((subject): subject is string => typeof subject === 'string')
      : null;
    const requestedSubject = typeof record.subjectName === 'string' ? record.subjectName.trim() : '';
    if (offeredSubjects && !offeredSubjects.some(subject =>
      requestedSubject.toLowerCase().startsWith(subject.trim().toLowerCase())
    )) {
      response.status(403).json({ error: 'This subject is not currently offered by the school.' });
      return;
    }
  }

  const recordId = typeof persistedRecord.id === 'string' ? persistedRecord.id : '';
  if (!recordId) {
    response.status(400).json({ error: 'Record id is required.' });
    return;
  }

  const activityTime = new Date();
  const activityRecord = persistedRecord as Record<string, unknown>;
  const className = [activityRecord.classLevel, activityRecord.stream]
    .filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
    .join(' ');
  const studentName = typeof activityRecord.studentName === 'string'
    && activityRecord.studentName.trim()
    && !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(activityRecord.studentName.trim())
      ? activityRecord.studentName.trim()
      : 'A student';
  const subjectName = typeof activityRecord.subjectName === 'string'
    && activityRecord.subjectName.trim()
    && !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(activityRecord.subjectName.trim())
      ? activityRecord.subjectName.trim()
      : 'their subject';
  const assessmentDetails = [activityRecord.term, activityRecord.examType, activityRecord.year]
    .filter(value => value !== undefined && value !== null && String(value).trim())
    .join(', ');
  const activityAction = collection === 'attendanceRecords'
    ? ['teacher', 'academic_master'].includes(membership.role) ? 'Teacher attendance recorded' : 'Attendance recorded'
    : ['teacher', 'academic_master'].includes(membership.role)
      ? activityRecord.status === 'Pending Approval'       ? 'Teacher marks submitted for approval' : 'Teacher marks draft saved'
      : 'Exam marks saved';
  const activityDetails = collection === 'attendanceRecords'
    ? `Attendance recorded for ${studentName} - ${className || 'their class'} (${String(activityRecord.date || 'date not set')}).`
    : `Marks saved for ${studentName}: ${subjectName} - ${className || 'their class'}${assessmentDetails ? ` (${assessmentDetails})` : ''}.`;
  const auditId = crypto.randomUUID();
  const { error } = await membership.client
    .from('school_records')
    .upsert([
      {
        school_id: membership.schoolId,
        collection,
        record_id: recordId,
        payload: persistedRecord,
        updated_at: activityTime.toISOString()
      },
      {
        school_id: membership.schoolId,
        collection: 'auditLogs',
        record_id: `academic-write-${auditId}`,
        payload: {
          id: `audit_${auditId}`,
          action: activityAction,
          details: activityDetails,
          actor: activityActor,
          time: activityTime.toLocaleString()
        },
        updated_at: activityTime.toISOString()
      }
    ], { onConflict: 'school_id,collection,record_id' });
  if (error) {
    response.status(502).json({ error: 'The academic record could not be saved.' });
    return;
  }
  response.status(204).send();
});

app.get('/api/teacher/assignment', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to load teaching assignments.' });
    return;
  }
  const schoolId = typeof request.query.schoolId === 'string' ? request.query.schoolId.trim() : '';
  if (!schoolId) {
    response.status(400).json({ error: 'schoolId is required.' });
    return;
  }
  const client = adminSupabaseClient();
  if (!client) {
    response.status(503).json({ error: 'Supabase is not configured.' });
    return;
  }
  const { data: membership, error: membershipError } = await client
    .from('school_members')
    .select('role')
    .eq('auth_user_id', user.id)
    .eq('school_id', schoolId)
    .maybeSingle();
  if (membershipError || !membership || !['admin', 'owner', 'academic_master'].includes(membership.role)) {
    response.status(403).json({ error: 'You do not have permission to load teaching assignments.' });
    return;
  }
  const schoolPackage = await loadSchoolPackageEntitlements(client, schoolId);
  if (!schoolPackage?.subscriptionActive) {
    response.status(403).json({ error: 'The school subscription is inactive.' });
    return;
  }
  const { data: staffRecords, error: staffError } = await client
    .from('school_records')
    .select('payload')
    .eq('school_id', schoolId)
    .eq('collection', 'staff');
  if (staffError) {
    response.status(502).json({ error: 'Teaching assignments could not be loaded.' });
    return;
  }
  const staffMember = (staffRecords || [])
    .map(row => row.payload)
    .find(payload => typeof payload?.email === 'string'
      && payload.email.trim().toLowerCase() === user.email?.trim().toLowerCase());
  if (!staffMember) {
    response.status(404).json({ error: 'No staff profile is linked to this login.' });
    return;
  }
  response.json({ staff: staffMember });
});

app.post('/api/academic/exam-review', async (request: Request, response: Response) => {
  const membership = await authenticatedSchoolMembership(request, ['academic_master']);
  if (!membership) {
    response.status(403).json({ error: 'Only the school academic master can review teacher mark submissions.' });
    return;
  }
  const schoolPackage = await loadSchoolPackageEntitlements(membership.client, membership.schoolId);
  if (!schoolPackage) {
    response.status(502).json({ error: 'The school package could not be verified before reviewing exam marks.' });
    return;
  }
  if (!schoolPackage.entitlements.entitlements.includes('examMarks')) {
    response.status(403).json({ error: `Exam marks are not included in the ${schoolPackage.packageName} package.` });
    return;
  }

  const submissionId = typeof request.body?.submissionId === 'string'
    ? request.body.submissionId
    : '';
  const decision = request.body?.decision;
  const reviewNotes = typeof request.body?.notes === 'string' ? request.body.notes.trim() : '';
  if (!submissionId || submissionId.length > 2000
    || !['approve', 'reject'].includes(decision)
    || reviewNotes.length > 1000
    || (decision === 'reject' && !reviewNotes)) {
    response.status(400).json({ error: 'Choose approve or reject. Rejections require a reason of 1,000 characters or fewer.' });
    return;
  }

  const { data: pendingRows, error: pendingError } = await membership.client
    .from('school_records')
    .select('record_id, payload')
    .eq('school_id', membership.schoolId)
    .eq('collection', 'examRecords');
  if (pendingError) {
    response.status(502).json({ error: 'Pending exam submissions could not be loaded.' });
    return;
  }

  const records = (pendingRows || []).filter(row =>
    row.payload?.status === 'Pending Approval'
    && row.payload?.submissionId === submissionId
  );
  if (!records.length) {
    response.status(404).json({ error: 'This submission is no longer awaiting review. Refresh the review queue.' });
    return;
  }

  const reviewedAt = new Date().toISOString();
  const reviewer = membership.user.email || membership.user.id;
  const reviewedRecords = records.map(row => {
    const payload = {
      ...row.payload,
      status: decision === 'approve' ? 'Published' : 'Rejected',
      reviewedBy: reviewer,
      reviewedAt,
      reviewNotes: reviewNotes || undefined
    };
    return {
      school_id: membership.schoolId,
      collection: 'examRecords',
      record_id: row.record_id,
      payload,
      updated_at: reviewedAt
    };
  });
  const auditRecord = {
    school_id: membership.schoolId,
    collection: 'auditLogs',
    record_id: `exam-review-${crypto.randomUUID()}`,
    payload: {
      id: `audit_${crypto.randomUUID()}`,
      action: decision === 'approve' ? 'Exam marks approved' : 'Exam marks rejected',
      details: formatExamReviewAuditDetails(
        records.length,
        decision,
        records[0].payload as Partial<ExamRecord>
      ),
      actor: reviewer,
      time: reviewedAt
    },
    updated_at: reviewedAt
  };
  const { error: saveError } = await membership.client
    .from('school_records')
    .upsert([...reviewedRecords, auditRecord], { onConflict: 'school_id,collection,record_id' });
  if (saveError) {
    response.status(502).json({ error: 'The academic review could not be saved.' });
    return;
  }

  response.json({
    records: reviewedRecords.map(row => row.payload)
  });
});

app.post('/api/images/direct-upload', async (request, response) => {
  if (!cloudflareAccountId || !cloudflareImagesToken) {
    response.status(503).json({ error: 'Cloudflare Images is not configured.' });
    return;
  }
  if (!(await authenticatedUser(request))) {
    response.status(401).json({ error: 'Sign in before uploading a photo.' });
    return;
  }
  try {
    const upload = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cloudflareAccountId}/images/v2/direct_upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cloudflareImagesToken}` },
      body: new FormData()
    });
    const result = await upload.json() as { success?: boolean; result?: { uploadURL?: string; id?: string }; errors?: { message?: string }[] };
    if (!upload.ok || !result.success || !result.result?.uploadURL || !result.result.id) {
      response.status(502).json({ error: result.errors?.[0]?.message || 'Could not create an image upload URL.' });
      return;
    }
    response.json({ uploadURL: result.result.uploadURL, id: result.result.id });
  } catch {
    response.status(502).json({ error: 'Cloudflare Images could not be reached.' });
  }
});

app.post('/api/staff/accounts', async (request, response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in before creating staff accounts.' });
    return;
  }
  if (!supabaseUrl || !supabaseSecretKey) {
    response.status(503).json({ error: 'Server authentication provider is not configured.' });
    return;
  }

  const schoolId = typeof request.body?.schoolId === 'string' ? request.body.schoolId.trim() : '';
  const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
  const password = typeof request.body?.password === 'string' ? request.body.password : '';
  const fullName = typeof request.body?.fullName === 'string' ? request.body.fullName.trim() : '';
  const role = typeof request.body?.role === 'string' ? request.body.role.trim() : '';
  const customRoleName = typeof request.body?.customRoleName === 'string'
    ? request.body.customRoleName.trim()
    : '';

  if (!schoolId || !email || password.length < 8 || !fullName || !role) {
    response.status(400).json({ error: 'School, name, email, password, and role are required.' });
    return;
  }

  const allowedRoles = ['admin', 'academic_master', 'teacher', 'bursar', 'receptionist', 'librarian'];
  const normalizedRole = normalizeSchoolSystemRole(role);
  if (!normalizedRole || !allowedRoles.includes(normalizedRole)) {
    response.status(400).json({ error: 'Invalid staff system role.' });
    return;
  }
  const adminClient = createClient(supabaseUrl, supabaseSecretKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: membership, error: membershipError } = await adminClient
    .from('school_members')
    .select('role')
    .eq('school_id', schoolId)
    .eq('auth_user_id', user.id)
    .maybeSingle();

  if (membershipError || !membership || !['owner', 'admin'].includes(membership.role)) {
    response.status(403).json({ error: 'Only a school owner or administrator can create staff accounts.' });
    return;
  }

  const [schoolPackage, membersResult] = await Promise.all([
    loadSchoolPackageEntitlements(adminClient, schoolId),
    adminClient
      .from('school_members')
      .select('role')
      .eq('school_id', schoolId)
  ]);
  if (!schoolPackage) {
    response.status(502).json({ error: 'The school package could not be verified before checking seat limits.' });
    return;
  }
  if (!schoolPackage.subscriptionActive) {
    response.status(403).json({ error: 'The school subscription is inactive; renew it before creating staff accounts.' });
    return;
  }
  const { packageName, entitlements: packageEntitlements } = schoolPackage;

  const { data: members, error: membersError } = membersResult;
  if (membersError) {
    response.status(503).json({ error: 'Could not verify the school seat limit.' });
    return;
  }

  const adminRoles = new Set(['owner', 'admin']);
  const staffRoles = new Set(['academic_master', 'teacher', 'bursar', 'receptionist', 'librarian']);
  const adminSeatCount = (members || []).filter(member => adminRoles.has(member.role)).length;
  const staffSeatCount = (members || []).filter(member => staffRoles.has(member.role)).length;

  if (normalizedRole === 'admin' && packageEntitlements.adminSeats !== null && adminSeatCount >= packageEntitlements.adminSeats) {
    response.status(403).json({
      error: `${packageName} permits ${packageEntitlements.adminSeats} admin seat${packageEntitlements.adminSeats === 1 ? '' : 's'}; the seat limit is reached.`
    });
    return;
  }
  if (staffRoles.has(normalizedRole) && packageEntitlements.staffSeats !== null && staffSeatCount >= packageEntitlements.staffSeats) {
    response.status(403).json({
      error: `${packageName} permits ${packageEntitlements.staffSeats} staff seats; the seat limit is reached.`
    });
    return;
  }

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      role: normalizedRole,
      full_name: fullName,
      custom_role_name: customRoleName || null,
      school_system_role: normalizedRole
    }
  });

  if (createError || !created.user) {
    response.status(createError?.status === 429 ? 429 : 400).json({
      error: createError?.status === 429
        ? 'Too many account requests. Wait a few minutes, then try again.'
        : createError?.message || 'Could not create the staff account.'
    });
    return;
  }

  const { error: linkError } = await adminClient
    .from('school_members')
    .upsert(
      { school_id: schoolId, auth_user_id: created.user.id, role: normalizedRole },
      { onConflict: 'school_id,auth_user_id' }
    );

  if (linkError) {
    console.error('Could not link staff Auth user to school membership:', {
      schoolId,
      authUserId: created.user.id,
      role: normalizedRole,
      code: linkError.code,
      message: linkError.message,
      details: linkError.details,
      hint: linkError.hint
    });

    const { data: linkedMembership, error: verifyError } = await adminClient
      .from('school_members')
      .select('role')
      .eq('school_id', schoolId)
      .eq('auth_user_id', created.user.id)
      .maybeSingle();
    if (verifyError || linkedMembership?.role !== normalizedRole) {
      const { error: cleanupError } = await adminClient.auth.admin.deleteUser(created.user.id);
      if (cleanupError) {
        console.error('Could not remove unlinked staff Auth user:', {
          authUserId: created.user.id,
          code: cleanupError.status,
          message: cleanupError.message
        });
      }

      response.status(502).json({
        error: cleanupError
          ? `School membership failed (${linkError.code || 'unknown'}: ${linkError.message}); the temporary account could not be removed. Check server logs before retrying.`
          : `School membership failed (${linkError.code || 'unknown'}: ${linkError.message}); the temporary account was removed.`
      });
      return;
    }
  }

  response.status(201).json({
    authUserId: created.user.id,
    email,
    role: normalizedRole,
    customRoleName: customRoleName || null
  });
});

app.post('/api/student-portal/accounts', async (request, response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in before creating a student portal account.' });
    return;
  }
  if (!supabaseUrl || !supabaseSecretKey) {
    response.status(503).json({ error: 'Server authentication provider is not configured.' });
    return;
  }

  const schoolId = typeof request.body?.schoolId === 'string' ? request.body.schoolId.trim() : '';
  const studentId = typeof request.body?.studentId === 'string' ? request.body.studentId.trim() : '';
  if (!schoolId || !studentId) {
    response.status(400).json({ error: 'School and student identifiers are required.' });
    return;
  }

  const adminClient = createClient(supabaseUrl, supabaseSecretKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: membership, error: membershipError } = await adminClient
    .from('school_members')
    .select('role')
    .eq('school_id', schoolId)
    .eq('auth_user_id', user.id)
    .maybeSingle();
  if (membershipError || !membership || !['owner', 'admin', 'receptionist'].includes(membership.role)) {
    response.status(403).json({ error: 'Only a school owner, administrator, or receptionist can activate student portal accounts.' });
    return;
  }
  const [schoolPackage, studentResult] = await Promise.all([
    loadSchoolPackageEntitlements(adminClient, schoolId),
    adminClient
      .from('school_records')
      .select('payload')
      .eq('school_id', schoolId)
      .eq('collection', 'students')
      .eq('record_id', studentId)
      .maybeSingle()
  ]);
  if (!schoolPackage?.subscriptionActive) {
    response.status(403).json({ error: 'The school subscription is inactive; renew it before activating portal accounts.' });
    return;
  }

  const { data: studentRecord, error: studentError } = studentResult;
  if (studentError || !studentRecord?.payload) {
    response.status(404).json({ error: 'Registered student not found in this school.' });
    return;
  }
  const student = studentRecord.payload as Record<string, unknown>;
  const surname = typeof student.lastName === 'string' ? student.lastName : '';
  const firstName = typeof student.firstName === 'string' ? student.firstName : '';

  const usernameBase = buildPortalUsername(firstName);
  const [existingResult, matchingUsernamesResult] = await Promise.all([
    adminClient
      .from('student_portal_accounts')
      .select('auth_user_id, internal_email')
      .eq('school_id', schoolId)
      .eq('student_id', studentId)
      .maybeSingle(),
    adminClient
      .from('student_portal_accounts')
      .select('auth_user_id, portal_username')
      .like('portal_username', `${usernameBase}%`)
  ]);
  const { data: existing, error: existingError } = existingResult;
  const { data: matchingUsernames, error: matchingUsernamesError } = matchingUsernamesResult;
  if (existingError) {
    response.status(502).json({ error: 'Could not load the existing student portal account.' });
    return;
  }
  if (matchingUsernamesError) {
    response.status(502).json({ error: 'Could not verify an available student portal username.' });
    return;
  }
  const usernameOwners = new Map((matchingUsernames || []).map(account => [account.portal_username, account.auth_user_id]));
  let portalUsername = '';
  for (let suffix = 1; suffix <= 1000; suffix += 1) {
    const candidate = buildPortalUsername(firstName, suffix === 1 ? undefined : suffix);
    const usernameOwner = usernameOwners.get(candidate);
    if (!usernameOwner || usernameOwner === existing?.auth_user_id) {
      portalUsername = candidate;
      break;
    }
  }
  if (!portalUsername) {
    response.status(409).json({ error: 'Could not assign a unique first-name portal username. Contact support.' });
    return;
  }
  const internalEmail = existing?.internal_email || buildPortalInternalEmail(crypto.randomUUID());
  const initialPassword = generatePortalTemporaryPassword();

  let authUserId = existing?.auth_user_id as string | undefined;
  if (authUserId) {
    const { data: existingAuthData, error: existingAuthError } = await adminClient.auth.admin.getUserById(authUserId);
    if (existingAuthError || !existingAuthData.user) {
      response.status(502).json({ error: 'The existing portal account could not be loaded for activation.' });
      return;
    }
    const { error: passwordError } = await adminClient.auth.admin.updateUserById(authUserId, {
      password: initialPassword,
      email_confirm: true,
      app_metadata: {
        ...existingAuthData.user.app_metadata,
        portal_password_change_required: true
      },
      user_metadata: {
        ...existingAuthData.user.user_metadata,
        role: 'student',
        portal_shared_role: 'student_parent',
        full_name: `${firstName} ${surname}`.trim(),
        school_id: schoolId,
        student_id: studentId,
        must_change_password: true
      }
    });
    if (passwordError) {
      response.status(400).json({ error: passwordError.message || 'Could not activate the existing portal account.' });
      return;
    }
  } else {
    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email: internalEmail,
      password: initialPassword,
      email_confirm: true,
      app_metadata: {
        portal_password_change_required: true
      },
      user_metadata: {
        role: 'student',
        portal_shared_role: 'student_parent',
        full_name: `${firstName} ${surname}`.trim(),
        school_id: schoolId,
        student_id: studentId,
        must_change_password: true
      }
    });
    if (createError || !created.user) {
      response.status(createError?.status === 429 ? 429 : 400).json({
        error: createError?.message || 'Could not create the student/guardian account.'
      });
      return;
    }
    authUserId = created.user.id;
  }

  const { error: membershipWriteError } = await adminClient
    .from('school_members')
    .upsert(
      { school_id: schoolId, auth_user_id: authUserId, role: 'student' },
      { onConflict: 'school_id,auth_user_id' }
    );
  if (membershipWriteError) {
    if (!existing) await adminClient.auth.admin.deleteUser(authUserId);
    response.status(400).json({ error: 'The portal account was created but could not be linked to the school.' });
    return;
  }

  const { error: mappingError } = await adminClient
    .from('student_portal_accounts')
    .upsert({
      school_id: schoolId,
      student_id: studentId,
      auth_user_id: authUserId,
      portal_username: portalUsername,
      internal_email: internalEmail,
      status: 'active',
      must_change_password: true,
      updated_at: new Date().toISOString()
    }, { onConflict: 'school_id,student_id' });
  if (mappingError) {
    if (!existing) await adminClient.auth.admin.deleteUser(authUserId);
    response.status(400).json({ error: 'The account was created but could not be mapped to the student.' });
    return;
  }

  response.status(201).json({
    authUserId,
    portalUsername,
    initialPassword,
    temporaryPassword: initialPassword,
    mustChangePassword: true,
    role: 'student',
    sharedRoles: ['student', 'parent']
  });
});

app.post('/api/auth/portal/login', async (request, response) => {
  if (!supabaseUrl || !supabasePublishableKey || !supabaseSecretKey) {
    response.status(503).json({ error: 'Portal authentication is not configured.' });
    return;
  }
  const portalUsername = typeof request.body?.portalUsername === 'string'
    ? normalizePortalText(request.body.portalUsername)
    : '';
  const password = typeof request.body?.password === 'string' ? request.body.password : '';
  if (!portalUsername || !password) {
    response.status(400).json({ error: 'Portal username and password are required.' });
    return;
  }

  const adminClient = createClient(supabaseUrl, supabaseSecretKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: mapping, error: mappingError } = await adminClient
    .from('student_portal_accounts')
    .select('school_id, student_id, internal_email, status, must_change_password')
    .eq('portal_username', portalUsername)
    .eq('status', 'active')
    .maybeSingle();
  if (mappingError) {
    response.status(502).json({ error: 'Portal account could not be verified.' });
    return;
  }
  if (!mapping) {
    await recordPortalSignInFailure(request);
    response.status(401).json({ error: 'The portal username or password is incorrect.' });
    return;
  }

  const authClient = createClient(supabaseUrl, supabasePublishableKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data, error } = await authClient.auth.signInWithPassword({
    email: mapping.internal_email,
    password
  });
  if (error || !data.session || !data.user) {
    if (error?.message.toLowerCase().includes('invalid login credentials') || !error) {
      await recordPortalSignInFailure(request);
      try {
        await recordSchoolPortalSignInFailure(adminClient, mapping.school_id);
      } catch (auditError) {
        console.error('Could not save rejected portal sign-in activity.', {
          error: sanitizeOperationalError(auditError instanceof Error ? auditError.message : String(auditError))
        });
      }
    }
    response.status(401).json({ error: 'The portal username or password is incorrect.' });
    return;
  }

  response.json({
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresAt: data.session.expires_at,
    user: data.user,
    schoolId: mapping.school_id,
    studentId: mapping.student_id,
    mustChangePassword: requiresPortalPasswordChange(data.user.app_metadata),
    role: 'student',
    sharedRoles: ['student', 'parent']
  });
});

app.post('/api/student-portal/fee-invoices/reconcile', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to load student invoices.' });
    return;
  }
  const client = adminSupabaseClient();
  if (!client) {
    response.status(503).json({ error: 'Student billing is not configured on the server.' });
    return;
  }

  const { data: portalAccount, error: portalError } = await client
    .from('student_portal_accounts')
    .select('school_id, student_id, status')
    .eq('auth_user_id', user.id)
    .maybeSingle();
  if (portalError) {
    response.status(502).json({ error: 'Your student portal account could not be verified.' });
    return;
  }
  if (!portalAccount || portalAccount.status !== 'active') {
    response.status(403).json({ error: 'An active student portal account is required to load invoices.' });
    return;
  }

  const { data: membership, error: membershipError } = await client
    .from('school_members')
    .select('role')
    .eq('school_id', portalAccount.school_id)
    .eq('auth_user_id', user.id)
    .maybeSingle();
  if (membershipError) {
    response.status(502).json({ error: 'Your school portal access could not be verified.' });
    return;
  }
  if (!membership || !['student', 'parent'].includes(membership.role)) {
    response.status(403).json({ error: 'A student or guardian portal role is required.' });
    return;
  }
  const schoolPackage = await loadSchoolPackageEntitlements(client, portalAccount.school_id);
  if (!schoolPackage?.subscriptionActive) {
    response.status(403).json({ error: 'The school subscription is inactive.' });
    return;
  }

  const [schoolResult, studentResult, feeResult, invoiceResult] = await Promise.all([
    client.from('schools').select('profile').eq('id', portalAccount.school_id).maybeSingle(),
    client.from('school_records').select('payload')
      .eq('school_id', portalAccount.school_id).eq('collection', 'students')
      .eq('record_id', portalAccount.student_id).maybeSingle(),
    client.from('school_records').select('payload')
      .eq('school_id', portalAccount.school_id).eq('collection', 'feeStructure'),
    client.from('school_records').select('payload')
      .eq('school_id', portalAccount.school_id).eq('collection', 'invoices')
      .eq('payload->>studentId', portalAccount.student_id)
  ]);
  if (schoolResult.error || !schoolResult.data
    || studentResult.error || !studentResult.data?.payload
    || feeResult.error || invoiceResult.error) {
    console.error('Student portal invoices could not be loaded for reconciliation.', {
      errors: [schoolResult.error, studentResult.error, feeResult.error, invoiceResult.error]
        .filter((error): error is NonNullable<typeof error> => Boolean(error))
        .map(error => ({ code: error.code, message: error.message }))
    });
    response.status(502).json({ error: 'Student billing records could not be loaded.' });
    return;
  }

  const student = studentResult.data.payload as Student;
  const feeItems = (feeResult.data || []).map(row => row.payload as FeeStructureItem);
  const currentInvoices = (invoiceResult.data || [])
    .map(row => row.payload as Invoice)
    .filter(invoice => invoice.studentId === portalAccount.student_id);
  const profile = schoolResult.data.profile && typeof schoolResult.data.profile === 'object'
    ? schoolResult.data.profile as { academicTerms?: Parameters<typeof getAcademicTerms>[0] }
    : {};
  const year = new Date().getFullYear();
  const reconciledInvoices = reconcileAnnualStudentInvoices(
    [student],
    feeItems,
    getAcademicTerms(profile.academicTerms),
    year,
    currentInvoices
  );
  const studentInvoices = reconciledInvoices.filter(invoice => invoice.studentId === portalAccount.student_id);
  const billingWarning = studentInvoices.length
    ? undefined
    : student.status?.trim().toLowerCase() !== 'active'
      ? 'Automatic billing is paused because the student record is not marked Active. Ask the school office to check the student status.'
      : feeItems.length === 0
        ? 'The school has no saved fee items yet. Ask the bursar to check the fee structure.'
        : `No invoice matches this student's class (${student.classLevel}) and category (${student.category}). Ask the bursar to confirm a mandatory fee has a positive amount for this class and applies to this student.`;
  const updatedStudent = studentInvoices.length
    ? (() => {
        const totalFeesInvoiced = studentInvoices.reduce((total, invoice) => total + invoice.amountTzs, 0);
        const totalFeesPaid = studentInvoices.reduce((total, invoice) => total + invoice.paidAmountTzs, 0);
        const balanceDue = Math.max(0, totalFeesInvoiced - totalFeesPaid);
        return {
          ...student,
          totalFeesInvoiced,
          totalFeesPaid,
          balanceDue,
          feeStatus: balanceDue === 0 ? 'Cleared' as const : totalFeesPaid > 0 ? 'Partial' as const : 'Arrears' as const
        };
      })()
    : student;
  const changedInvoices = studentInvoices.filter(invoice => {
    const previous = currentInvoices.find(existing => existing.id === invoice.id);
    return !previous || JSON.stringify(previous) !== JSON.stringify(invoice);
  });
  const studentChanged = updatedStudent.totalFeesInvoiced !== student.totalFeesInvoiced
    || updatedStudent.totalFeesPaid !== student.totalFeesPaid
    || updatedStudent.balanceDue !== student.balanceDue
    || updatedStudent.feeStatus !== student.feeStatus;
  const updatedAt = new Date().toISOString();
  const records = [
    ...changedInvoices.map(invoice => ({
      school_id: portalAccount.school_id,
      collection: 'invoices',
      record_id: invoice.id,
      payload: invoice,
      updated_at: updatedAt
    })),
    ...(studentChanged ? [{
      school_id: portalAccount.school_id,
      collection: 'students',
      record_id: updatedStudent.id,
      payload: updatedStudent,
      updated_at: updatedAt
    }] : [])
  ];
  if (records.length) {
    const { error } = await client
      .from('school_records')
      .upsert(records, { onConflict: 'school_id,collection,record_id' });
    if (error) {
      console.error('Student portal invoice reconciliation could not save records.', {
        code: error.code,
        message: error.message
      });
      response.status(502).json({ error: 'Student invoices and balances could not be saved.' });
      return;
    }
  }

  response.json({ invoices: studentInvoices, student: updatedStudent, billingWarning });
});

app.get('/api/auth/school-membership', async (request: Request, response: Response) => {
  if (!supabaseUrl || !supabasePublishableKey) {
    response.status(503).json({ error: 'School authentication is not configured on the server.' });
    return;
  }

  const token = request.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) {
    response.status(401).json({ error: 'A signed-in session is required.' });
    return;
  }

  let authUserId: string | null = null;
  try {
    const authClient = createClient(supabaseUrl, supabasePublishableKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const { data, error } = await authClient.auth.getUser(token);
    if (error) {
      const status = 'status' in error && typeof error.status === 'number' ? error.status : undefined;
      if (status === 401 || status === 403) {
        response.status(401).json({ error: 'Your sign-in session has expired. Please sign in again.' });
      } else {
        console.error('Could not verify school sign-in session:', error);
        response.status(502).json({ error: 'Could not verify your session with the school database. Please retry.' });
      }
      return;
    }
    authUserId = data.user?.id || null;
  } catch (error) {
    console.error('Could not reach Supabase to verify school sign-in:', error);
    response.status(502).json({ error: 'Could not reach the school database to verify your sign-in. Please retry.' });
    return;
  }

  if (!authUserId) {
    response.status(401).json({ error: 'Your sign-in session is invalid. Please sign in again.' });
    return;
  }

  try {
    const membershipUrl = new URL('/rest/v1/school_members', supabaseUrl);
    membershipUrl.searchParams.set('select', 'school_id,role');
    membershipUrl.searchParams.set('auth_user_id', `eq.${authUserId}`);
    membershipUrl.searchParams.set('limit', '2');
    const membershipResponse = await fetch(membershipUrl, {
      headers: {
        apikey: supabasePublishableKey,
        Authorization: `Bearer ${token}`,
        Accept: 'application/json'
      },
      signal: AbortSignal.timeout(12_000)
    });
    if (!membershipResponse.ok) {
      console.error('Could not load school membership:', membershipResponse.status);
      response.status(502).json({ error: 'Could not load your school access. Please retry.' });
      return;
    }
    const resolution = resolveSchoolMemberships(await membershipResponse.json());
    if (resolution.kind === 'none') {
      response.json({ membership: null });
      return;
    }
    if (resolution.kind === 'ambiguous') {
      response.status(409).json({
        error: 'This account is linked to more than one school. Sign in with a school-specific account to prevent cross-school data access.'
      });
      return;
    }
    if (resolution.kind === 'invalid') {
      response.status(502).json({ error: 'The school database returned an invalid membership record.' });
      return;
    }
    response.json({ membership: resolution.membership });
  } catch (error) {
    console.error('Could not reach Supabase to load school membership:', error);
    response.status(502).json({ error: 'Could not reach the school database to load your access. Please retry.' });
  }
});

app.post('/api/auth/portal/change-password', async (request, response) => {
  const user = await authenticatedUser(request, true);
  if (!user) {
    response.status(401).json({ error: 'Sign in before changing the portal password.' });
    return;
  }
  if (!supabaseUrl || !supabaseSecretKey) {
    response.status(503).json({ error: 'Portal authentication is not configured.' });
    return;
  }
  const newPassword = typeof request.body?.newPassword === 'string' ? request.body.newPassword : '';
  if (newPassword.length < 8 || newPassword.length > 128) {
    response.status(400).json({ error: 'Choose a password containing 8 to 128 characters.' });
    return;
  }
  const adminClient = createClient(supabaseUrl, supabaseSecretKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: mapping, error: mappingError } = await adminClient
    .from('student_portal_accounts')
    .select('auth_user_id, school_id')
    .eq('auth_user_id', user.id)
    .eq('status', 'active')
    .maybeSingle();
  if (mappingError || !mapping) {
    response.status(403).json({ error: 'Only a student/guardian portal account can change this password.' });
    return;
  }
  const { error: mappingUpdateError } = await adminClient
    .from('student_portal_accounts')
    .update({ must_change_password: false, updated_at: new Date().toISOString() })
    .eq('auth_user_id', user.id);
  if (mappingUpdateError) {
    response.status(502).json({ error: 'The temporary-password status could not be updated. Retry the password change.' });
    return;
  }
  const { error: passwordError } = await adminClient.auth.admin.updateUserById(user.id, {
    password: newPassword,
    app_metadata: { ...user.app_metadata, portal_password_change_required: false },
    user_metadata: { ...user.user_metadata, must_change_password: false }
  });
  if (passwordError) {
    response.status(400).json({ error: passwordError.message || 'Could not change the password.' });
    return;
  }
  let auditWarning: string | undefined;
  try {
    await recordSchoolSecurityActivity(
      adminClient,
      mapping.school_id,
      user,
      SCHOOL_SECURITY_EVENTS.password_changed
    );
  } catch {
    auditWarning = 'The password was changed, but its security activity could not be saved.';
  }
  response.json({ success: true, auditWarning });
});

app.get('/api/data', async (request: Request, response: Response) => {
  if (!(await authenticatedUser(request))) {
    response.status(401).json({ error: 'Sign in to access school data.' });
    return;
  }
  const schoolId = typeof request.query.schoolId === 'string' ? request.query.schoolId.trim() : '';
  if (!schoolId) {
    response.status(400).json({ error: 'schoolId is required.' });
    return;
  }
  const membership = await authenticatedSchoolMembership(request, [
    'owner', 'admin', 'academic_master', 'teacher', 'bursar',
    'receptionist', 'librarian', 'parent', 'student', 'inspector'
  ], schoolId);
  if (!membership) {
    response.status(403).json({ error: 'You do not have active access to this school.' });
    return;
  }
  const snapshot = loadDataSnapshot();
  if (!snapshot || snapshot.school.id !== schoolId) {
    response.status(404).json({ error: 'No school data is available for this account.' });
    return;
  }
  response.json({ snapshot });
});

app.put('/api/data', async (request: Request, response: Response) => {
  if (!(await authenticatedUser(request))) {
    response.status(401).json({ error: 'Sign in to update school data.' });
    return;
  }
  const schoolId = typeof request.body?.school?.id === 'string' ? request.body.school.id : '';
  if (!schoolId) {
    response.status(403).json({ error: 'A valid school account is required.' });
    return;
  }
  const membership = await authenticatedSchoolMembership(request, ['owner', 'admin'], schoolId);
  if (!membership) {
    response.status(403).json({ error: 'You do not have active access to update this school.' });
    return;
  }
  try {
    saveDataSnapshot(request.body);
    response.status(204).send();
  } catch (error) {
    response.status(400).json({ error: error instanceof Error ? error.message : 'The data snapshot is invalid.' });
  }
});

app.post('/api/payments/configure', async (request: Request, response: Response) => {
  const membership = await authenticatedSchoolMembership(request);
  if (!membership) {
    response.status(403).json({ error: 'Only an owner, administrator, or bursar for this school can configure payments.' });
    return;
  }
  const schoolPackage = await loadSchoolPackageEntitlements(membership.client, membership.schoolId);
  if (!schoolPackage) {
    response.status(502).json({ error: 'The school package could not be verified before configuring online payments.' });
    return;
  }
  if (typeof request.body?.provider === 'string' && request.body.provider !== 'manual' && !schoolPackage.entitlements.entitlements.includes('onlinePayments')) {
    response.status(403).json({ error: `Online payments are not included in the ${schoolPackage.packageName} package.` });
    return;
  }
  const schoolId = membership.schoolId;
  const merchantId = typeof request.body?.merchantId === 'string' ? request.body.merchantId.trim() : '';
  const apiKey = typeof request.body?.apiKey === 'string' ? request.body.apiKey.trim() : '';
  const provider = typeof request.body?.provider === 'string' ? request.body.provider.trim().toLowerCase() : 'clickpesa';

  if (!schoolId || !merchantId || !apiKey) {
    response.status(400).json({ error: 'schoolId, merchantId, and apiKey are required.' });
    return;
  }
  if (!['clickpesa', 'azampay', 'selcom', 'manual'].includes(provider)) {
    response.status(400).json({ error: 'Unsupported payment provider.' });
    return;
  }

  if (!encryptionKey) {
    response.status(503).json({ error: 'Set SIMS_ENCRYPTION_KEY before storing payment credentials.' });
    return;
  }

  if (schoolId.length > 120 || merchantId.length > 120 || apiKey.length > 500) {
    response.status(400).json({ error: 'Payment configuration values are too long.' });
    return;
  }

  setPaymentConfig(schoolId, merchantId, encryptSecret(`${provider}:${apiKey}`));
  await membership.client
    .from('payment_configs')
    .upsert({
      school_id: schoolId,
      merchant_id: merchantId,
      encrypted_api_key: encryptSecret(`${provider}:${apiKey}`),
      provider,
      active: true,
      updated_at: new Date().toISOString()
    }, { onConflict: 'school_id' });
  response.status(204).send();
});

app.get('/api/payments/configured/:schoolId', async (request: Request, response: Response) => {
  const schoolId = request.params.schoolId.trim();
  const membership = await authenticatedSchoolMembership(request, undefined, schoolId);
  if (!membership) {
    response.status(403).json({ error: 'You do not belong to this school.' });
    return;
  }
  const schoolPackage = await loadSchoolPackageEntitlements(membership.client, schoolId);
  if (!schoolPackage) {
    response.status(502).json({ error: 'The school package could not be verified.' });
    return;
  }
  if (!schoolPackage.entitlements.entitlements.includes('onlinePayments')) {
    response.status(403).json({ error: `Online payments are not included in the ${schoolPackage.packageName} package.` });
    return;
  }
  const { data: paymentConfig } = await membership.client
    .from('payment_configs')
    .select('merchant_id, active')
    .eq('school_id', schoolId)
    .maybeSingle();
  response.json({ configured: Boolean(paymentConfig?.active || getPaymentConfig(schoolId)) });
});

app.post('/api/payments/test', async (request: Request, response: Response) => {
  const membership = await authenticatedSchoolMembership(request);
  if (!membership) {
    response.status(403).json({ error: 'Only an authorized administrator or bursar can test payment configuration.' });
    return;
  }
  const schoolPackage = await loadSchoolPackageEntitlements(membership.client, membership.schoolId);
  if (!schoolPackage) {
    response.status(502).json({ error: 'The school package could not be verified before testing payments.' });
    return;
  }
  if (!schoolPackage.entitlements.entitlements.includes('onlinePayments')) {
    response.status(403).json({ error: `Online payments are not included in the ${schoolPackage.packageName} package.` });
    return;
  }

  const configured = await loadSchoolPaymentConfig(membership.client, membership.schoolId);
  if (!configured) {
    response.status(409).json({ error: 'Payment provider is not configured for this school.' });
    return;
  }

  const encryptedSecret = configured.apiKey;
  const decryptedSecret = decryptSecret(encryptedSecret);
  const separatorIndex = decryptedSecret.indexOf(':');
  const provider = separatorIndex >= 0 ? decryptedSecret.slice(0, separatorIndex) : configured.provider;
  const apiKey = separatorIndex >= 0 ? decryptedSecret.slice(separatorIndex + 1) : decryptedSecret;

  if (!configured.merchantId || !apiKey) {
    response.status(400).json({ error: 'Payment merchant ID or API key is incomplete.' });
    return;
  }

  const testUrl = process.env.CLICKPESA_TEST_URL;
  if (provider !== 'clickpesa' || !testUrl) {
    response.status(202).json({
      verified: false,
      provider,
      status: 'saved',
      message: provider === 'clickpesa'
        ? 'Credentials are saved. Set CLICKPESA_TEST_URL to verify live API authentication.'
        : 'Credentials are saved. Live verification is not implemented for this provider.'
    });
    return;
  }

  try {
    const testResponse = await fetch(testUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'X-Client-Id': process.env.CLICKPESA_CLIENT_ID || ''
      },
      body: JSON.stringify({ merchant_id: configured.merchantId })
    });
    if (!testResponse.ok) {
      response.status(502).json({
        verified: false,
        provider,
        status: 'failed',
        message: 'The payment gateway rejected the saved credentials.'
      });
      return;
    }
    response.json({
      verified: true,
      provider,
      status: 'verified',
      message: 'Payment gateway connection verified.'
    });
  } catch {
    response.status(502).json({
      verified: false,
      provider,
      status: 'failed',
      message: 'The payment gateway could not be reached.'
    });
  }
});

app.get('/api/payments/history/:schoolId', async (request: Request, response: Response) => {
  const schoolId = request.params.schoolId.trim();
  try {
    const membership = await authenticatedSchoolMembership(request, ['owner', 'admin', 'bursar'], schoolId, true);
    if (!membership) {
      response.status(403).json({ error: 'Only an authorized owner, administrator, or bursar can view payment history.' });
      return;
    }
    const history = await loadPlatformSubscriptionPayments(schoolId);
    response.json({ payments: history });
  } catch (error) {
    console.error('Subscription payment history request failed.', {
      schoolId,
      error: error instanceof Error ? error.message : 'Unknown payment history error.'
    });
    response.status(502).json({ error: error instanceof Error ? error.message : 'Payment history could not be loaded.' });
  }
});

app.get('/api/payments/overview', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user || !isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }
  try {
    const payments = await loadPlatformSubscriptionPayments();
    response.json({
      payments,
      totals: {
        pending: payments.filter(payment => payment.status === 'pending').length,
        paid: payments.filter(payment => payment.status === 'paid').length,
        failed: payments.filter(payment => payment.status === 'failed').length,
        paidAmount: payments.filter(payment => payment.status === 'paid').reduce((sum, payment) => sum + payment.amount, 0)
      }
    });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'Subscription payments could not be loaded.' });
  }
});

app.get('/api/system-owner/gateways', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to manage platform gateways.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }
  try {
    const config = await loadPlatformGatewayConfig();
    response.json({ settings: publicGatewaySettings(config) });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'Gateway settings could not be loaded.' });
  }
});

app.put('/api/system-owner/gateways', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to manage platform gateways.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }
  if (!encryptionKey) {
    response.status(503).json({ error: 'Set SIMS_ENCRYPTION_KEY on the server before saving gateway credentials.' });
    return;
  }

  try {
    const current = await loadPlatformGatewayConfig();
    const next = { ...defaultPlatformGatewayConfig(), ...current };
    const body = request.body && typeof request.body === 'object' ? request.body as Record<string, unknown> : {};
    let paymentTest: PaymentConnectionTestResult | undefined;

    if (body.payment && typeof body.payment === 'object') {
      const payment = body.payment as Record<string, unknown>;
      const provider = payment.provider ?? next.payment_provider;
      if (!isPaymentProvider(provider)) throw new Error('Select a supported payment gateway.');
      if (provider === 'selcom') throw new Error('Selcom is unavailable until its merchant-specific credentials and API details are documented.');
      const environment = payment.environment;
      if (environment !== 'sandbox' && environment !== 'live') throw new Error('Choose Sandbox or Live mode.');
      if (provider === 'clickpesa' && environment !== 'live') {
        throw new Error('ClickPesa has no sandbox environment. Select Live; the test only requests an API token.');
      }

      const inputKeys = provider === 'clickpesa'
        ? ['clientId', 'apiKey']
        : provider === 'pesapal'
          ? ['consumerKey', 'consumerSecret']
          : provider === 'malipo'
            ? ['apiKey', 'secretKey']
            : ['appName', 'clientId', 'clientSecret'];
      const suppliedCredentials: PaymentCredentials = {};
      for (const key of inputKeys) {
        const value = typeof payment[key] === 'string' ? (payment[key] as string).trim() : '';
        if (value.length > 2000) throw new Error('Gateway credentials must be 2,000 characters or fewer.');
        if (value) suppliedCredentials[key] = value;
      }
      const priorCredentials = provider === next.payment_provider
        ? getSavedPlatformPaymentCredentials(current)
        : {};
      const credentials = { ...priorCredentials, ...suppliedCredentials };
      const requiredKeys = provider === 'clickpesa'
        ? ['clientId', 'apiKey']
        : provider === 'pesapal'
          ? ['consumerKey', 'consumerSecret']
          : provider === 'malipo'
            ? ['apiKey', 'secretKey']
            : ['appName', 'clientId', 'clientSecret'];
      if (requiredKeys.some(key => !credentials[key])) {
        throw new Error(`Enter the required ${provider === 'malipo' ? 'Malipo by Tunzaa' : provider} credentials before saving.`);
      }

      const merchantId = typeof payment.merchantId === 'string' ? payment.merchantId.trim() : next.payment_merchant_id;
      const clientId = typeof payment.clientId === 'string' ? payment.clientId.trim() : next.payment_client_id;
      const checkoutUrl = payment.checkoutUrl === undefined || payment.checkoutUrl === ''
        ? next.payment_checkout_url
        : normalizedHttpsUrl(payment.checkoutUrl, 'Checkout URL');
      const webhookUrl = payment.webhookUrl === undefined || payment.webhookUrl === ''
        ? next.payment_webhook_url
        : normalizedHttpsUrl(payment.webhookUrl, 'Webhook URL', true);
      const webhookSecret = typeof payment.webhookSecret === 'string' ? payment.webhookSecret.trim() : '';
      if (merchantId.length > 120 || clientId.length > 300 || webhookSecret.length > 2000) {
        throw new Error('Gateway settings exceed the allowed field lengths.');
      }

      const encryptedCredentials = encryptPlatformSecret(JSON.stringify(credentials));
      const testResult = await testPlatformPaymentConnection(provider, environment, credentials);
      paymentTest = testResult;
      next.payment_provider = provider;
      next.payment_environment = environment;
      next.payment_connection_status = testResult.unsupported
        ? 'unsupported'
        : testResult.verified ? 'connected' : 'disconnected';
      next.payment_last_tested_at = new Date().toISOString();
      next.payment_merchant_id = merchantId;
      next.payment_api_key_encrypted = encryptedCredentials;
      next.payment_client_id = clientId;
      next.payment_checkout_url = checkoutUrl;
      next.payment_webhook_url = webhookUrl;
      next.payment_webhook_secret_encrypted = webhookSecret
        ? encryptPlatformSecret(webhookSecret)
        : next.payment_webhook_secret_encrypted;
    }

    if (body.sms && typeof body.sms === 'object') {
      const sms = body.sms as Record<string, unknown>;
      const provider = sms.provider ?? next.sms_provider;
      if (!isSmsProvider(provider)) throw new Error('Select one of the supported SMS providers.');

      const sameProvider = provider === next.sms_provider;
      const sender = typeof sms.senderId === 'string' ? sms.senderId.trim() : sameProvider ? next.sms_sender_id : '';
      if (!sender || sender.length > 50) {
        throw new Error('Enter a valid SMS sender ID within the allowed length.');
      }
      if (provider === 'newhope' && sender.length > 11) {
        throw new Error('NewHope sender IDs must be no more than 11 characters.');
      }

      const credentials: SmsProviderCredentials = sameProvider
        ? smsCredentialsFromEncrypted(next.sms_api_key_encrypted, provider)
        : {};
      const credentialFields: (keyof SmsProviderCredentials)[] = [
        'apiKey',
        'secretKey',
        'username',
        'accountSid',
        'authToken'
      ];
      for (const field of credentialFields) {
        if (typeof sms[field] === 'string') {
          const value = (sms[field] as string).trim();
          if (value.length > 2000) throw new Error('SMS provider credentials exceed the allowed field length.');
          if (value) credentials[field] = value;
        }
      }
      const missingCredentials = missingSmsCredentials(provider, credentials);
      if (missingCredentials.length > 0) {
        throw new Error(`Enter the required ${smsProviderLabel(provider)} credentials before saving this gateway.`);
      }

      next.sms_provider = provider;
      next.sms_sender_id = sender;
      next.sms_api_base_url = smsProviderBaseUrls[provider];
      next.sms_api_key_encrypted = encryptPlatformSecret(JSON.stringify(credentials));
    }

    if (body.whatsapp && typeof body.whatsapp === 'object') {
      const whatsapp = body.whatsapp as Record<string, unknown>;
      const currentWhatsApp = whatsappConfigFromEncrypted(next.whatsapp_config_encrypted);
      const phoneNumberId = typeof whatsapp.phoneNumberId === 'string'
        ? whatsapp.phoneNumberId.trim()
        : currentWhatsApp?.phoneNumberId || '';
      const businessAccountId = typeof whatsapp.businessAccountId === 'string'
        ? whatsapp.businessAccountId.trim()
        : currentWhatsApp?.businessAccountId || '';
      const accessToken = typeof whatsapp.accessToken === 'string' && whatsapp.accessToken.trim()
        ? whatsapp.accessToken.trim()
        : currentWhatsApp?.accessToken || '';
      const templateName = typeof whatsapp.templateName === 'string'
        ? whatsapp.templateName.trim()
        : currentWhatsApp?.templateName || '';
      const templateLanguage = typeof whatsapp.templateLanguage === 'string'
        ? whatsapp.templateLanguage.trim()
        : currentWhatsApp?.templateLanguage || '';
      if (!/^\d{5,30}$/.test(phoneNumberId) || !/^\d{5,30}$/.test(businessAccountId)) {
        throw new Error('Enter valid numeric WhatsApp phone number and Business Account IDs.');
      }
      if (!accessToken || accessToken.length > 5000) {
        throw new Error('Enter a WhatsApp access token within the allowed length.');
      }
      if (!/^[a-z0-9_]{1,512}$/.test(templateName)) {
        throw new Error('Enter the approved WhatsApp utility template name.');
      }
      if (!/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(templateLanguage)) {
        throw new Error('Enter a valid template language code such as en or en_US.');
      }
      next.whatsapp_config_encrypted = encryptPlatformSecret(JSON.stringify({
        phoneNumberId,
        businessAccountId,
        accessToken,
        templateName,
        templateLanguage
      }));
    }

    if (!body.payment && !body.sms && !body.whatsapp) {
      response.status(400).json({ error: 'Include payment, SMS, or WhatsApp gateway settings to save.' });
      return;
    }

    const configToSave: Omit<PlatformGatewayConfig, 'updated_at'> = {
      payment_provider: next.payment_provider,
      payment_environment: next.payment_environment,
      payment_connection_status: next.payment_connection_status,
      payment_last_tested_at: next.payment_last_tested_at,
      payment_merchant_id: next.payment_merchant_id,
      payment_api_key_encrypted: next.payment_api_key_encrypted,
      payment_client_id: next.payment_client_id,
      payment_checkout_url: next.payment_checkout_url,
      payment_webhook_url: next.payment_webhook_url,
      payment_webhook_secret_encrypted: next.payment_webhook_secret_encrypted,
      sms_provider: next.sms_provider,
      sms_api_key_encrypted: next.sms_api_key_encrypted,
      sms_sender_id: next.sms_sender_id,
      sms_api_base_url: next.sms_api_base_url,
      whatsapp_config_encrypted: next.whatsapp_config_encrypted
    };
    await savePlatformGatewayConfig(configToSave);
    let auditWarning: string | undefined;
    try {
      await recordPlatformAudit(
        { id: user.id, email: user.email },
        body.payment ? 'Platform payment gateway updated' : body.sms ? 'Platform SMS gateway updated' : 'Platform WhatsApp gateway updated',
        body.payment
          ? `${configToSave.payment_provider} ${configToSave.payment_environment} settings saved; connection ${configToSave.payment_connection_status}.`
          : body.sms
            ? `${smsProviderLabel(configToSave.sms_provider)} school SMS gateway settings changed.`
            : 'Meta WhatsApp Cloud API settings changed.'
      );
    } catch (error) {
      auditWarning = error instanceof Error ? error.message : 'The platform audit event could not be saved.';
    }
    response.json({
      settings: publicGatewaySettings({ ...configToSave, updated_at: new Date().toISOString() }),
      auditWarning,
      paymentTest
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gateway settings could not be saved.';
    response.status(message.includes('could not be loaded') || message.includes('could not be saved') ? 502 : 400).json({ error: message });
  }
});

app.post('/api/system-owner/gateways/test', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to test platform gateways.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }
  if ((request.body?.gateway === 'sms' || request.body?.gateway === 'whatsapp') && isRateLimited(request.ip)) {
    response.status(429).json({ error: 'Too many messaging test requests. Try again shortly.' });
    return;
  }
  if (!['payment', 'sms', 'whatsapp'].includes(request.body?.gateway)) {
    response.status(400).json({ error: 'Select a supported gateway to test.' });
    return;
  }

  try {
    const config = await loadPlatformGatewayConfig();
    if (request.body.gateway === 'payment') {
      if (!config?.payment_api_key_encrypted) {
        response.status(409).json({ error: 'Save payment gateway credentials before testing.' });
        return;
      }
      const credentials = getSavedPlatformPaymentCredentials(config);
      const testResult = await testPlatformPaymentConnection(
        config.payment_provider,
        config.payment_environment,
        credentials
      );
      const updatedConfig = {
        ...config,
        payment_connection_status: testResult.unsupported
          ? 'unsupported' as const
          : testResult.verified ? 'connected' as const : 'disconnected' as const,
        payment_last_tested_at: new Date().toISOString()
      };
      await savePlatformGatewayConfig(updatedConfig);
      await recordPlatformAudit(
        { id: user.id, email: user.email },
        `${config.payment_provider} connection tested`,
        `${config.payment_provider} ${config.payment_environment} connection test ${testResult.verified ? 'succeeded' : 'failed'}.`
      );
      response.json({
        settings: publicGatewaySettings(updatedConfig),
        verified: testResult.verified,
        message: testResult.message
      });
      return;
    }

    if (request.body.gateway === 'whatsapp') {
      if (request.body?.consentConfirmed !== true) {
        response.status(400).json({ error: 'Confirm that the WhatsApp test recipient opted in.' });
        return;
      }
      const contact = normalizeContacts(request.body?.contact);
      if (contact.length !== 1) {
        response.status(400).json({ error: 'Enter one valid Tanzania mobile number for the WhatsApp test.' });
        return;
      }
      const whatsappConfig = whatsappConfigFromEncrypted(config?.whatsapp_config_encrypted || '');
      if (!whatsappConfig?.accessToken || !whatsappConfig.phoneNumberId || !whatsappConfig.templateName) {
        response.status(409).json({ error: 'Save WhatsApp Cloud API settings before sending a test message.' });
        return;
      }
      const result = await sendWhatsAppTemplate(
        whatsappConfig,
        contact[0],
        'TSMS Platform',
        'This is a test of the school WhatsApp notification gateway.'
      );
      await recordPlatformAudit(
        { id: user.id, email: user.email },
        'Meta WhatsApp test message sent',
        `${result.accepted ? 'Meta accepted' : 'Meta rejected'} an owner-initiated test template to one opted-in recipient.`
      );
      response.status(result.accepted ? 202 : 502).json({
        verified: result.accepted,
        provider: 'Meta WhatsApp Cloud API',
        message: result.accepted
          ? 'Meta accepted the WhatsApp test template.'
          : `Meta rejected the WhatsApp test template: ${result.error || 'Unknown provider error.'}`,
        providerHttpStatus: result.httpStatus
      });
      return;
    }

    const contact = normalizeContacts(request.body?.contact);
    if (contact.length !== 1) {
      response.status(400).json({ error: 'Enter one valid Tanzania mobile number for the test SMS.' });
      return;
    }
    const gateway = await resolveSmsGateway();
    if (!gateway.configured) {
      response.status(409).json({ error: 'Save the selected SMS provider credentials before sending a test SMS.' });
      return;
    }
    const submission = await sendSmsThroughProvider(
      gateway.provider,
      gateway.credentials,
      gateway.senderId,
      'TSMS gateway test. Your school SMS gateway is ready.',
      contact
    );
    const verified = submission.status !== 'failed';
    await recordPlatformAudit(
      { id: user.id, email: user.email },
      `${smsProviderLabel(gateway.provider)} test SMS sent`,
      `${verified ? 'Provider accepted' : 'Provider rejected'} an owner-initiated test SMS to one recipient.`
    );
    response.status(verified ? 202 : 502).json({
      verified,
      provider: smsProviderLabel(gateway.provider),
      message: verified
        ? `${smsProviderLabel(gateway.provider)} accepted the test SMS.`
        : submission.error
          ? `${smsProviderLabel(gateway.provider)} rejected the test SMS: ${submission.error}`
          : `${smsProviderLabel(gateway.provider)} rejected the test SMS.`,
      providerHttpStatus: submission.httpStatus
    });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'Gateway test could not be completed.' });
  }
});

app.post('/api/system-errors/report', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in before reporting a system error.' });
    return;
  }
  if (isRateLimited(`client-error:${user.id}`)) {
    response.status(429).json({ error: 'Too many error reports. Try again shortly.' });
    return;
  }

  const message = request.body?.message;
  if (typeof message !== 'string' || !message.trim() || message.length > 2000) {
    response.status(400).json({ error: 'Provide a valid error summary.' });
    return;
  }
  const screenInput = request.body?.screen;
  const screen = typeof screenInput === 'string' && /^[a-z][a-z0-9_-]{0,79}$/i.test(screenInput)
    ? screenInput
    : 'unknown';
  const requestId = crypto.randomUUID();

  await recordSystemErrorEvent({
    id: requestId,
    source: 'browser',
    request_id: requestId,
    method: 'CLIENT',
    endpoint: `screen:${screen}`,
    status_code: undefined,
    summary: sanitizeOperationalError(message),
    screen,
    actor_user_id: user.id,
    created_at: new Date().toISOString()
  });
  response.status(202).json({ accepted: true, requestId });
});

app.get('/api/system-owner/system-logs', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to view system logs.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }

  const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  let persistedEvents: Record<string, unknown>[] = [];
  let persistenceWarning = '';
  const client = adminSupabaseClient();
  if (client) {
    try {
      const { data, error } = await client
        .from('system_error_events')
        .select('id, source, request_id, method, endpoint, status_code, summary, screen, actor_user_id, created_at')
        .gte('created_at', cutoff)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) {
        persistenceWarning = 'Persistent system logs are unavailable; showing only recent in-process errors. Apply the system-error-events migration and check Supabase connectivity.';
      } else {
        persistedEvents = (data || []) as Record<string, unknown>[];
      }
    } catch {
      persistenceWarning = 'Persistent system logs are unavailable; showing only recent in-process errors.';
    }
  } else {
    try {
      persistedEvents = listSystemErrorEvents(100)
        .filter(event => event.created_at >= cutoff) as unknown as Record<string, unknown>[];
    } catch {
      persistenceWarning = 'Local system logs could not be loaded.';
    }
  }

  const uniqueEvents = new Map<string, Record<string, unknown>>();
  [...persistedEvents, ...recentSystemErrorEvents]
    .filter(event => String(event.created_at || '') >= cutoff)
    .forEach(event => uniqueEvents.set(String(event.id), event));
  const events = [...uniqueEvents.values()]
    .sort((left, right) => String(right.created_at).localeCompare(String(left.created_at)))
    .slice(0, 100)
    .map(systemErrorEventResponse);
  response.json({ events, persistenceWarning });
});

app.get('/api/system-owner/audit', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to view the platform audit trail.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }
  const client = adminSupabaseClient();
  if (!client) {
    response.json({ events: listPlatformAuditEvents().map(event => auditEventResponse(event as unknown as Record<string, unknown>)) });
    return;
  }
  const { data, error } = await client
    .from('platform_audit_events')
    .select('id, actor_user_id, actor_email, action, details, created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    response.status(502).json({ error: 'The platform audit trail could not be loaded.' });
    return;
  }
  response.json({ events: (data || []).map(event => auditEventResponse(event)) });
});

app.get('/api/subscription/packages', async (_request: Request, response: Response) => {
  try {
    response.json({ plans: await loadPlatformPackagePlans() });
  } catch (error) {
    response.status(502).json({
      error: error instanceof Error ? error.message : 'Package prices could not be loaded.'
    });
  }
});

app.get('/api/support/contact', async (_request: Request, response: Response) => {
  try {
    response.json({ contact: await loadPlatformSupportContact() });
  } catch (error) {
    response.status(502).json({
      error: error instanceof Error ? error.message : 'Support contact details could not be loaded.'
    });
  }
});

app.put('/api/system-owner/support-contact', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to update platform support details.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }

  const contact = parseSupportContactSettings(request.body?.contact);
  if (!contact) {
    response.status(400).json({ error: 'Enter valid support contact details and use an HTTPS website URL.' });
    return;
  }
  if (!hasSupportContactMethod(contact)) {
    response.status(400).json({ error: 'Add at least one support email, phone number, or WhatsApp number.' });
    return;
  }

  try {
    await savePlatformSupportContact(contact);
    let auditWarning: string | undefined;
    try {
      await recordPlatformAudit(
        { id: user.id, email: user.email },
        'Platform support contact updated',
        `Updated public support details for ${contact.organizationName}`
      );
    } catch (error) {
      auditWarning = error instanceof Error ? error.message : 'The platform audit event could not be saved.';
    }
    response.json({ contact, auditWarning });
  } catch (error) {
    response.status(502).json({
      error: error instanceof Error ? error.message : 'Platform support details could not be saved.'
    });
  }
});

app.put('/api/system-owner/package-plans', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to update platform packages.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }

  const plans = parsePackagePlanSettings(request.body?.plans);
  if (!plans) {
    response.status(400).json({ error: 'Provide each package once with a unique name and a valid monthly price.' });
    return;
  }

  try {
    await savePlatformPackagePlans(plans);
    let auditWarning: string | undefined;
    try {
      await recordPlatformAudit(
        { id: user.id, email: user.email },
        'Platform package pricing updated',
        plans.map(plan => `${plan.key} renamed ${plan.displayName} at TZS ${plan.monthlyPrice.toLocaleString()} per month`).join('; ')
      );
    } catch (error) {
      auditWarning = error instanceof Error ? error.message : 'The platform audit event could not be saved.';
    }
    response.json({ plans, auditWarning });
  } catch (error) {
    response.status(502).json({
      error: error instanceof Error ? error.message : 'Platform package settings could not be saved.'
    });
  }
});

app.get('/api/system-owner/schools', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to view registered schools.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }

  const client = adminSupabaseClient();
  if (!client) {
    response.status(503).json({ error: 'Supabase is not configured.' });
    return;
  }

  const { data: schoolRows, error: schoolError } = await client
    .from('schools')
    .select('id, profile, created_at, updated_at')
    .order('created_at', { ascending: false });
  if (schoolError) {
    response.status(502).json({ error: 'Registered schools could not be loaded.' });
    return;
  }

  const { data: memberRows } = await client
    .from('school_members')
    .select('school_id, auth_user_id, role');

  const ownersBySchool = new Map<string, { authUserId: string; role: string }[]>();
  for (const member of memberRows || []) {
    const members = ownersBySchool.get(member.school_id) || [];
    members.push({ authUserId: member.auth_user_id, role: member.role });
    ownersBySchool.set(member.school_id, members);
  }

  const schools = (schoolRows || []).map(row => {
    const profile = row.profile && typeof row.profile === 'object'
      ? row.profile as Record<string, unknown>
      : {};
    const name = typeof profile.name === 'string' ? profile.name : row.id;
    const region = typeof profile.region === 'string' ? profile.region : '';
    const statusValue = typeof profile.status === 'string' ? profile.status : 'Pending Approval';
    const packageName = ['Starter', 'Growth', 'Enterprise'].includes(String(profile.packageName))
      ? String(profile.packageName) as 'Starter' | 'Growth' | 'Enterprise'
      : 'Growth';
    const billingCycle = profile.billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const monthlyFee = Number(profile.monthlyFee) || ({ Starter: 50000, Growth: 95000, Enterprise: 180000 }[packageName]);
    const schoolStatus = ['Active', 'Pending Approval', 'Trial', 'Expired', 'Suspended'].includes(statusValue)
      ? statusValue
      : 'Pending Approval';
    const billedAmount = schoolStatus === 'Trial'
      ? 0
      : billingCycle === 'yearly'
        ? Math.round(monthlyFee * 12 * 0.9)
        : monthlyFee;
    const members = ownersBySchool.get(row.id) || [];

    return {
      id: row.id,
      name,
      region,
      packageName,
      monthlyFee,
      billingCycle,
      billedAmount,
      status: schoolStatus,
      registeredOn: String(row.created_at).slice(0, 10),
      trialEndsOn: typeof profile.trialEndsAt === 'string' ? profile.trialEndsAt.slice(0, 10) : undefined,
      subscriptionEndsOn: typeof profile.subscriptionEndsAt === 'string' ? profile.subscriptionEndsAt : undefined,
      subscriptionStatus: typeof profile.subscriptionStatus === 'string' ? profile.subscriptionStatus : undefined,
      contactName: typeof profile.headOfSchool === 'string' ? profile.headOfSchool : '',
      contactEmail: typeof profile.headEmail === 'string' ? profile.headEmail : '',
      assistantName: typeof profile.assistantName === 'string' ? profile.assistantName : '',
      assistantEmail: typeof profile.assistantEmail === 'string' ? profile.assistantEmail : '',
      memberCount: members.length,
      administratorIds: members.filter(member => member.role === 'owner' || member.role === 'admin').map(member => member.authUserId)
    };
  });

  response.json({ schools });
});

app.get('/api/system-owner/schools/:schoolId/administrators', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to view school administrator accounts.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }

  const client = adminSupabaseClient();
  if (!client) {
    response.status(503).json({ error: 'Supabase is not configured.' });
    return;
  }

  const schoolId = request.params.schoolId.trim();
  const { data: school, error: schoolError } = await client
    .from('schools')
    .select('id')
    .eq('id', schoolId)
    .maybeSingle();
  if (schoolError) {
    response.status(502).json({ error: 'The school account could not be verified.' });
    return;
  }
  if (!school) {
    response.status(404).json({ error: 'School account not found.' });
    return;
  }

  const { data: members, error: membersError } = await client
    .from('school_members')
    .select('auth_user_id, role')
    .eq('school_id', schoolId)
    .in('role', ['owner', 'admin']);
  if (membersError) {
    response.status(502).json({ error: 'School administrator accounts could not be loaded.' });
    return;
  }

  const administrators: { id: string; email: string; name: string; role: 'owner' | 'admin' }[] = [];
  for (const member of members || []) {
    const { data: account, error: accountError } = await client.auth.admin.getUserById(member.auth_user_id);
    if (accountError) {
      response.status(502).json({ error: 'A school administrator account could not be verified.' });
      return;
    }
    if (!account.user || hasSystemOwnerRole(account.user.app_metadata) || !account.user.email) continue;
    administrators.push({
      id: account.user.id,
      email: account.user.email,
      name: typeof account.user.user_metadata?.full_name === 'string'
        ? account.user.user_metadata.full_name
        : account.user.email.split('@')[0],
      role: member.role as 'owner' | 'admin'
    });
  }

  response.json({ administrators });
});

app.post('/api/system-owner/schools/:schoolId/admin-password-reset', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to reset a school administrator password.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }

  const client = adminSupabaseClient();
  if (!client) {
    response.status(503).json({ error: 'Supabase is not configured.' });
    return;
  }

  const schoolId = request.params.schoolId.trim();
  const adminUserId = typeof request.body?.adminUserId === 'string' ? request.body.adminUserId.trim() : '';
  if (!schoolId || !adminUserId) {
    response.status(400).json({ error: 'Choose a school administrator account to reset.' });
    return;
  }

  const { data: membership, error: membershipError } = await client
    .from('school_members')
    .select('role')
    .eq('school_id', schoolId)
    .eq('auth_user_id', adminUserId)
    .in('role', ['owner', 'admin'])
    .maybeSingle();
  if (membershipError) {
    response.status(502).json({ error: 'The selected administrator could not be verified.' });
    return;
  }
  if (!membership) {
    response.status(404).json({ error: 'The selected account is not an administrator of this school.' });
    return;
  }

  const { data: targetAccount, error: targetAccountError } = await client.auth.admin.getUserById(adminUserId);
  if (targetAccountError || !targetAccount.user) {
    response.status(502).json({ error: 'The selected administrator account could not be loaded.' });
    return;
  }
  if (hasSystemOwnerRole(targetAccount.user.app_metadata)) {
    response.status(403).json({ error: 'System Owner accounts cannot be reset as school administrators.' });
    return;
  }
  if (!targetAccount.user.email) {
    response.status(409).json({ error: 'The selected administrator has no email address for password recovery.' });
    return;
  }

  if (!supabaseUrl || !supabasePublishableKey) {
    response.status(503).json({ error: 'Supabase password recovery is not configured.' });
    return;
  }
  if (!frontendOrigin) {
    response.status(503).json({ error: 'Set FRONTEND_ORIGIN before sending administrator recovery links.' });
    return;
  }
  const recoveryClient = createClient(supabaseUrl, supabasePublishableKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  let redirectTo: string;
  try {
    redirectTo = new URL('/?password_recovery=1', frontendOrigin).toString();
  } catch {
    response.status(503).json({ error: 'FRONTEND_ORIGIN must be a valid application URL to send password recovery links.' });
    return;
  }
  const { error: recoveryError } = await recoveryClient.auth.resetPasswordForEmail(
    targetAccount.user.email,
    { redirectTo }
  );
  if (recoveryError) {
    response.status(502).json({ error: 'The recovery email could not be sent. Check Supabase Auth email delivery and the allowed redirect URL.' });
    return;
  }

  let auditWarning: string | undefined;
  try {
    await recordPlatformAudit(
      { id: user.id, email: user.email },
      'School administrator password recovery requested',
      `Recovery email requested for ${membership.role} account ${adminUserId} at school ${schoolId}.`
    );
  } catch (error) {
    auditWarning = error instanceof Error ? error.message : 'The password reset audit event could not be saved.';
  }

  response.json({ success: true, email: targetAccount.user.email, auditWarning });
});

app.put('/api/system-owner/schools/:schoolId', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to update school accounts.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }

  const client = adminSupabaseClient();
  if (!client) {
    response.status(503).json({ error: 'Supabase is not configured.' });
    return;
  }

  const schoolId = request.params.schoolId.trim();
  const { packageName, billingCycle, status } = request.body || {};
  const monthlyFee = Number(request.body?.monthlyFee);
  const profileFields = ['contactName', 'contactEmail', 'assistantName', 'assistantEmail'] as const;
  const fieldsAreValid = profileFields.every(field =>
    typeof request.body?.[field] === 'string' && request.body[field].length <= 200
  );

  if (!schoolId || !['Starter', 'Growth', 'Enterprise'].includes(packageName)
    || !['monthly', 'yearly'].includes(billingCycle)
    || !['Active', 'Pending Approval', 'Trial', 'Expired', 'Suspended'].includes(status)
    || !Number.isSafeInteger(monthlyFee) || monthlyFee <= 0 || !fieldsAreValid) {
    response.status(400).json({ error: 'Enter a valid package, billing cycle, status, monthly fee, and contact details.' });
    return;
  }

  const { data: schoolRow, error: loadError } = await client
    .from('schools')
    .select('id, profile')
    .eq('id', schoolId)
    .maybeSingle();
  if (loadError) {
    response.status(502).json({ error: 'The school account could not be loaded for editing.' });
    return;
  }
  if (!schoolRow) {
    response.status(404).json({ error: 'School account not found.' });
    return;
  }

  const currentProfile = schoolRow.profile && typeof schoolRow.profile === 'object' && !Array.isArray(schoolRow.profile)
    ? schoolRow.profile as Record<string, unknown>
    : {};
  const nextProfile = {
    ...currentProfile,
    packageName,
    monthlyFee,
    billingCycle,
    status,
    subscriptionStatus: status === 'Suspended' ? 'Suspended' : 'Active',
    headOfSchool: request.body.contactName.trim(),
    headEmail: request.body.contactEmail.trim(),
    assistantName: request.body.assistantName.trim(),
    assistantEmail: request.body.assistantEmail.trim()
  };
  const { error: updateError } = await client
    .from('schools')
    .update({ profile: nextProfile, updated_at: new Date().toISOString() })
    .eq('id', schoolId);
  if (updateError) {
    response.status(502).json({ error: 'School account changes could not be saved.' });
    return;
  }

  let auditWarning: string | undefined;
  try {
    await recordPlatformAudit(
      { id: user.id, email: user.email },
      'School account updated',
      `${schoolId} changed from ${String(currentProfile.packageName || 'Growth')} to ${packageName} (${billingCycle}, TZS ${monthlyFee.toLocaleString()}); status set to ${status}.`
    );
  } catch (error) {
    auditWarning = error instanceof Error ? error.message : 'The platform audit event could not be saved.';
  }

  response.json({ success: true, auditWarning });
});

app.post('/api/payments/confirm', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to confirm a payment.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }
  const paymentId = typeof request.body?.paymentId === 'string' ? request.body.paymentId.trim() : '';
  try {
    const payment = await loadPlatformSubscriptionPayment(paymentId);
    if (!payment) {
      response.status(404).json({ error: 'Payment record not found.' });
      return;
    }
    if (payment.status !== 'pending') {
      response.status(409).json({ error: 'Only pending payments can be manually confirmed.' });
      return;
    }
    const confirmed = await applyVerifiedSubscriptionPayment(payment, 'manual-owner-confirmation');
    await recordPlatformAudit(
      { id: user.id, email: user.email },
      'Subscription payment confirmed',
      `${paymentId} for school ${payment.schoolId} (${payment.packageName}, TZS ${payment.amount.toLocaleString()}) was manually confirmed.`
    );
    response.json({ payment: confirmed.payment });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'Payment could not be confirmed.' });
  }
});

app.get('/api/subscriptions/reminders', async (request, response) => {
  const user = await authenticatedUser(request);
  if (!user || !isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }
  try {
    const payments = await loadPlatformSubscriptionPayments();
    response.json({ reminders: payments.filter(payment => payment.status === 'pending').map(payment => ({ ...payment, reminder: 'Payment is pending confirmation.' })) });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'Subscription reminders could not be loaded.' });
  }
});

app.get('/api/payments/receipt/:paymentId', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to view a payment receipt.' });
    return;
  }
  try {
    const payment = await loadPlatformSubscriptionPayment(request.params.paymentId);
    if (!payment || payment.status !== 'paid') {
      response.status(404).json({ error: 'A paid payment receipt was not found.' });
      return;
    }
    if (!isSystemOwner(user)) {
      const membership = await authenticatedSchoolMembership(request, ['owner', 'admin', 'bursar'], payment.schoolId, true);
      if (!membership) {
        response.status(403).json({ error: 'You do not belong to this payment school.' });
        return;
      }
    }
    response.json({ receipt: { receiptNumber: `TSMS-${payment.id.slice(-8).toUpperCase()}`, ...payment } });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'Payment receipt could not be loaded.' });
  }
});

app.get('/api/owner/backup', async (request, response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Sign in to download a backup.' });
    return;
  }
  if (!isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }

  const backup = createDatabaseBackup();
  const filename = `tsms-backup-${new Date().toISOString().slice(0, 10)}.json`;
  response.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  response.setHeader('Content-Type', 'application/json');
  response.json({
    formatVersion: backup.formatVersion,
    createdAt: backup.createdAt,
    generatedBy: 'system-owner',
    snapshots: backup.snapshots,
    subscriptionPayments: backup.subscriptionPayments
  });
});

app.post('/api/owner/restore', async (request, response) => {
  const user = await authenticatedUser(request);
  if (!user || !isSystemOwner(user)) {
    response.status(403).json({ error: 'System owner access required.' });
    return;
  }
  if (request.body?.confirm !== 'RESTORE') {
    response.status(400).json({ error: 'Set confirm to RESTORE to replace local data.' });
    return;
  }
  try {
    restoreDatabaseBackup(request.body.backup);
    response.status(204).send();
  } catch (error) {
    response.status(400).json({ error: error instanceof Error ? error.message : 'The backup could not be restored.' });
  }
});

app.post('/api/payments/checkout', async (request: Request, response: Response) => {
  const membership = await authenticatedSchoolMembership(request, undefined, undefined, true);
  if (!membership) {
    response.status(403).json({ error: 'You do not belong to this school or cannot make payments.' });
    return;
  }
  const schoolId = typeof request.body?.schoolId === 'string' ? request.body.schoolId.trim() : '';
  const packageName = typeof request.body?.packageName === 'string' ? request.body.packageName.trim() : '';
  const billingCycle = request.body?.billingCycle;

  if (schoolId !== membership.schoolId) {
    response.status(403).json({ error: 'Payment belongs to another school.' });
    return;
  }
  if (!PACKAGE_KEYS.includes(packageName as PackageName)
    || (billingCycle !== 'monthly' && billingCycle !== 'yearly')) {
    response.status(400).json({ error: 'Choose a valid subscription package and billing cycle.' });
    return;
  }

  let packagePlans: PackagePlanSetting[];
  try {
    packagePlans = await loadPlatformPackagePlans();
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'Package prices could not be loaded.' });
    return;
  }
  const monthlyPrices: Partial<Record<PackageName, number>> = {};
  packagePlans.forEach(plan => {
    monthlyPrices[plan.key] = plan.monthlyPrice;
  });
  const amount = getSubscriptionPrice(packageName, billingCycle, monthlyPrices);
  if (!amount) {
    response.status(400).json({ error: 'The selected subscription price could not be calculated.' });
    return;
  }
  const packageDisplayName = packagePlans.find(plan => plan.key === packageName)?.displayName || packageName;
  let gatewayConfig: PlatformGatewayConfig | undefined;
  try {
    gatewayConfig = await loadPlatformGatewayConfig();
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'Platform payment settings could not be loaded.' });
    return;
  }
  if (!gatewayConfig?.payment_api_key_encrypted) {
    response.status(409).json({ error: 'The platform subscription payment gateway is not configured.' });
    return;
  }
  const provider = gatewayConfig.payment_provider;
  if (provider === 'azampay' || provider === 'selcom') {
    response.status(409).json({ error: `${getPaymentProviderName(provider)} subscription checkout is not available yet. Choose ClickPesa, Pesapal, or Malipo by Tunzaa.` });
    return;
  }

  let credentials: PaymentCredentials;
  let token: string;
  let publicOrigin = '';
  try {
    credentials = getSavedPlatformPaymentCredentials(gatewayConfig);
    token = await getPlatformGatewayToken(provider, gatewayConfig.payment_environment, credentials);
    if (provider === 'clickpesa' || provider === 'pesapal') publicOrigin = getPlatformPublicOrigin();
  } catch (error) {
    response.status(503).json({ error: error instanceof Error ? error.message : 'Payment gateway authentication failed.' });
    return;
  }

  const { data: schoolData, error: schoolLoadError } = await membership.client
    .from('schools')
    .select('profile')
    .eq('id', schoolId)
    .maybeSingle();
  if (schoolLoadError || !schoolData) {
    response.status(502).json({ error: 'School billing contact details could not be loaded.' });
    return;
  }
  const profile = schoolData.profile && typeof schoolData.profile === 'object'
    ? schoolData.profile as Record<string, unknown>
    : {};
  const email = membership.user.email
    || (typeof profile.headEmail === 'string' ? profile.headEmail.trim() : '');
  const customerName = typeof membership.user.user_metadata?.full_name === 'string'
    ? membership.user.user_metadata.full_name
    : typeof profile.headOfSchool === 'string'
      ? profile.headOfSchool
      : typeof profile.name === 'string' ? profile.name : schoolId;
  const suppliedPhone = typeof request.body?.phoneNumber === 'string' ? request.body.phoneNumber : '';
  const phone = normalizeContacts(suppliedPhone)[0] || '';
  if (provider === 'malipo' && !phone) {
    response.status(400).json({ error: 'Enter a valid Tanzania mobile number for the Malipo payment prompt.' });
    return;
  }
  if (provider === 'pesapal' && !email && !phone) {
    response.status(400).json({ error: 'Pesapal requires a school billing email address or phone number.' });
    return;
  }

  const payment: SubscriptionPayment = {
    id: `pay${crypto.randomBytes(8).toString('hex')}`,
    schoolId,
    packageName,
    provider,
    billingCycle,
    amount,
    currency: 'TZS',
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  try {
    await persistPlatformSubscriptionPayment(payment);
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'Subscription payment could not be recorded.' });
    return;
  }

  try {
    if (provider === 'clickpesa') {
      const callbackUrl = new URL('/api/payments/webhook', publicOrigin).toString();
      const providerResponse = await fetch(`${getProviderApiBase(provider, gatewayConfig.payment_environment)}/checkout-link/generate-checkout-url`, {
        method: 'POST',
        headers: {
          Authorization: getProviderAuthorizationHeader(provider, token),
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          totalPrice: String(payment.amount),
          orderReference: payment.id,
          orderCurrency: payment.currency,
          customerName,
          ...(email ? { customerEmail: email } : {}),
          ...(phone ? { customerPhone: phone } : {}),
          description: `${packageDisplayName} ${payment.billingCycle} subscription`,
          callbackUrl
        }),
        signal: AbortSignal.timeout(20_000)
      });
      const providerBody = await providerResponse.json().catch(() => ({})) as Record<string, unknown>;
      if (!providerResponse.ok || typeof providerBody.checkoutLink !== 'string') {
        payment.status = 'failed';
        await persistPlatformSubscriptionPaymentUpdate(payment);
        response.status(502).json({ error: 'ClickPesa could not create the hosted checkout. Confirm Hosted Checkout is enabled for its platform application.' });
        return;
      }
      response.status(201).json({
        payment,
        provider,
        checkoutUrl: providerBody.checkoutLink,
        message: 'Hosted checkout is ready. Package access will update after ClickPesa confirms payment.'
      });
      return;
    }

    if (provider === 'pesapal') {
      const callbackUrl = new URL(`/api/payments/pesapal/return?reference=${encodeURIComponent(payment.id)}`, publicOrigin).toString();
      const notificationUrl = new URL('/api/payments/pesapal/ipn', publicOrigin).toString();
      const notificationId = await getPesapalIpnId(gatewayConfig.payment_environment, token, notificationUrl);
      const baseUrl = getProviderApiBase(provider, gatewayConfig.payment_environment);
      const splitName = customerName.trim().split(/\s+/);
      const providerResponse = await fetch(`${baseUrl}/Transactions/SubmitOrderRequest`, {
        method: 'POST',
        headers: {
          Authorization: getProviderAuthorizationHeader(provider, token),
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          id: payment.id,
          currency: payment.currency,
          amount: payment.amount,
          description: `${packageDisplayName} ${payment.billingCycle} subscription`,
          callback_url: callbackUrl,
          notification_id: notificationId,
          billing_address: {
            ...(email ? { email_address: email } : {}),
            ...(phone ? { phone_number: phone } : {}),
            country_code: 'TZ',
            first_name: splitName[0] || 'School',
            ...(splitName.length > 1 ? { last_name: splitName.slice(1).join(' ') } : {})
          }
        }),
        signal: AbortSignal.timeout(20_000)
      });
      const providerBody = await providerResponse.json().catch(() => ({})) as Record<string, unknown>;
      if (!providerResponse.ok || providerBody.status !== '200'
        || typeof providerBody.order_tracking_id !== 'string' || typeof providerBody.redirect_url !== 'string') {
        payment.status = 'failed';
        await persistPlatformSubscriptionPaymentUpdate(payment);
        response.status(502).json({ error: 'Pesapal could not create this checkout order.' });
        return;
      }
      payment.providerReference = providerBody.order_tracking_id;
      await persistPlatformSubscriptionPaymentUpdate(payment);
      response.status(201).json({
        payment,
        provider,
        checkoutUrl: providerBody.redirect_url,
        message: 'Pesapal checkout is ready. Package access will update after Pesapal confirms payment.'
      });
      return;
    }

    const providerResponse = await fetch(`${getProviderApiBase(provider, gatewayConfig.payment_environment)}/payments/initiate-payment`, {
      method: 'POST',
      headers: {
        Authorization: getProviderAuthorizationHeader(provider, token),
        'X-Environment': gatewayConfig.payment_environment,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        customer_msisdn: phone,
        amount: String(payment.amount),
        reference: payment.id
      }),
      signal: AbortSignal.timeout(20_000)
    });
    const providerBody = await providerResponse.json().catch(() => ({})) as Record<string, unknown>;
    if (!providerResponse.ok || providerBody.success !== true || typeof providerBody.transactionID !== 'string') {
      payment.status = 'failed';
      await persistPlatformSubscriptionPaymentUpdate(payment);
      response.status(502).json({ error: 'Malipo could not start the mobile-money payment prompt.' });
      return;
    }
    payment.providerReference = providerBody.transactionID;
    await persistPlatformSubscriptionPaymentUpdate(payment);
    response.status(201).json({
      payment,
      provider,
      message: `Payment prompt sent to ${phone}. Complete it on your phone; package access will update after Malipo confirms payment.`
    });
  } catch (error) {
    response.status(502).json({
      error: error instanceof Error ? error.message : 'The subscription checkout could not be started. Check payment history before retrying.'
    });
  }
});

app.get('/api/payments/status/:paymentId', async (request: Request, response: Response) => {
  try {
    let payment = await loadPlatformSubscriptionPayment(request.params.paymentId);
    if (!payment) {
      response.status(404).json({ error: 'Subscription payment was not found.' });
      return;
    }
    const membership = await authenticatedSchoolMembership(request, ['owner', 'admin', 'bursar'], payment.schoolId, true);
    if (!membership) {
      response.status(403).json({ error: 'You cannot view this school payment.' });
      return;
    }
    payment = await refreshSubscriptionPaymentStatus(payment);
    response.json({ payment });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'Payment status could not be refreshed.' });
  }
});

app.get('/api/payments/pesapal/ipn', async (request: Request, response: Response) => {
  const trackingId = typeof request.query.OrderTrackingId === 'string' ? request.query.OrderTrackingId : '';
  const merchantReference = typeof request.query.OrderMerchantReference === 'string' ? request.query.OrderMerchantReference : '';
  const notificationType = typeof request.query.OrderNotificationType === 'string' ? request.query.OrderNotificationType : '';
  try {
    const payment = merchantReference ? await loadPlatformSubscriptionPayment(merchantReference) : undefined;
    if (!payment || payment.provider !== 'pesapal' || !trackingId
      || (payment.providerReference && payment.providerReference !== trackingId)) {
      response.status(404).json({ error: 'Pesapal payment notification did not match a pending subscription.' });
      return;
    }
    if (!payment.providerReference) {
      payment.providerReference = trackingId;
      await persistPlatformSubscriptionPaymentUpdate(payment);
    }
    await refreshSubscriptionPaymentStatus(payment);
    response.json({
      orderNotificationType: notificationType,
      orderTrackingId: trackingId,
      orderMerchantReference: merchantReference,
      status: 200
    });
  } catch {
    response.status(500).json({
      orderNotificationType: notificationType,
      orderTrackingId: trackingId,
      orderMerchantReference: merchantReference,
      status: 500
    });
  }
});

app.get('/api/payments/pesapal/return', async (request: Request, response: Response) => {
  const paymentId = typeof request.query.reference === 'string' ? request.query.reference : '';
  const trackingId = typeof request.query.OrderTrackingId === 'string' ? request.query.OrderTrackingId : '';
  try {
    const payment = paymentId ? await loadPlatformSubscriptionPayment(paymentId) : undefined;
    if (!payment || payment.provider !== 'pesapal' || !trackingId
      || (payment.providerReference && payment.providerReference !== trackingId)) {
      response.status(400).send('This Pesapal return does not match a subscription payment.');
      return;
    }
    if (!payment.providerReference) {
      payment.providerReference = trackingId;
      await persistPlatformSubscriptionPaymentUpdate(payment);
    }
    const updatedPayment = await refreshSubscriptionPaymentStatus(payment);
    const status = updatedPayment.status === 'paid' ? 'paid' : updatedPayment.status === 'failed' ? 'failed' : 'pending';
    response.redirect(303, `${getPlatformPublicOrigin()}/?subscriptionPayment=${encodeURIComponent(payment.id)}&subscriptionStatus=${status}`);
  } catch {
    response.status(502).send('Pesapal payment status could not be verified yet. Return to the app and refresh payment history.');
  }
});

app.post('/api/billing/reconcile', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Your sign-in session is missing or expired. Sign in again to reconcile billing.' });
    return;
  }
  const schoolId = typeof request.body?.schoolId === 'string' ? request.body.schoolId.trim() : '';
  if (!schoolId) {
    response.status(400).json({ error: 'schoolId is required to reconcile billing.' });
    return;
  }
  const client = adminSupabaseClient();
  if (!client) {
    response.status(503).json({ error: 'Billing reconciliation is unavailable because the server database key is not configured.' });
    return;
  }
  const { data: schoolMembership, error: membershipError } = await client
    .from('school_members')
    .select('role')
    .eq('school_id', schoolId)
    .eq('auth_user_id', user.id)
    .maybeSingle();
  if (membershipError) {
    console.error('Billing reconciliation could not verify school membership.', {
      code: membershipError.code,
      message: membershipError.message
    });
    response.status(502).json({ error: 'Your school billing permissions could not be verified.' });
    return;
  }
  if (!schoolMembership) {
    response.status(403).json({ error: 'Your signed-in account is not a member of this school.' });
    return;
  }
  const role = typeof schoolMembership.role === 'string' ? schoolMembership.role.trim().toLowerCase() : '';
  if (!['owner', 'admin', 'bursar'].includes(role)) {
    response.status(403).json({ error: 'Only an owner, administrator, or bursar can reconcile school billing.' });
    return;
  }
  const membership = { user, schoolId, role, client };

  const [schoolResult, studentResult, feeResult, invoiceResult] = await Promise.all([
    membership.client.from('schools').select('profile').eq('id', membership.schoolId).maybeSingle(),
    membership.client.from('school_records').select('record_id, payload')
      .eq('school_id', membership.schoolId).eq('collection', 'students'),
    membership.client.from('school_records').select('record_id, payload')
      .eq('school_id', membership.schoolId).eq('collection', 'feeStructure'),
    membership.client.from('school_records').select('record_id, payload')
      .eq('school_id', membership.schoolId).eq('collection', 'invoices')
  ]);
  if (schoolResult.error || !schoolResult.data
    || studentResult.error || feeResult.error || invoiceResult.error) {
    console.error('Automatic billing reconciliation could not load school records.', {
      errors: [schoolResult.error, studentResult.error, feeResult.error, invoiceResult.error]
        .filter((error): error is NonNullable<typeof error> => Boolean(error))
        .map(error => ({ code: error.code, message: error.message }))
    });
    response.status(502).json({ error: 'School billing records could not be loaded for reconciliation.' });
    return;
  }

  const students = (studentResult.data || []).map(row => row.payload as Student);
  const feeItems = (feeResult.data || []).map(row => row.payload as FeeStructureItem);
  const currentInvoices = (invoiceResult.data || []).map(row => row.payload as Invoice);
  const profile = schoolResult.data.profile && typeof schoolResult.data.profile === 'object'
    ? schoolResult.data.profile as { academicTerms?: Parameters<typeof getAcademicTerms>[0] }
    : {};
  const year = new Date().getFullYear();
  const reconciledInvoices = reconcileAnnualStudentInvoices(
    students,
    feeItems,
    getAcademicTerms(profile.academicTerms),
    year,
    currentInvoices
  );
  const changedInvoices = reconciledInvoices.filter(invoice => {
    const previous = currentInvoices.find(existing => existing.id === invoice.id);
    return !previous || JSON.stringify(previous) !== JSON.stringify(invoice);
  });

  const updatedStudents = students.map(student =>
    summarizeStudentFeesFromInvoices(student, reconciledInvoices)
  );
  const changedStudents = updatedStudents.filter(student => {
    const previous = students.find(existing => existing.id === student.id);
    return previous && (
      previous.totalFeesInvoiced !== student.totalFeesInvoiced
      || previous.totalFeesPaid !== student.totalFeesPaid
      || previous.balanceDue !== student.balanceDue
      || previous.feeStatus !== student.feeStatus
    );
  });
  const now = new Date().toISOString();
  const records = [
    ...changedInvoices.map(invoice => ({
      school_id: membership.schoolId,
      collection: 'invoices',
      record_id: invoice.id,
      payload: invoice,
      updated_at: now
    })),
    ...changedStudents.map(student => ({
      school_id: membership.schoolId,
      collection: 'students',
      record_id: student.id,
      payload: student,
      updated_at: now
    }))
  ];
  if (records.length) {
    for (let offset = 0; offset < records.length; offset += 100) {
      const { error } = await membership.client
        .from('school_records')
        .upsert(records.slice(offset, offset + 100), { onConflict: 'school_id,collection,record_id' });
      if (error) {
        console.error('Automatic billing reconciliation could not save school records.', {
          code: error.code,
          message: error.message
        });
        response.status(502).json({ error: 'Automatic invoices and student balances could not be saved.' });
        return;
      }
    }
  }
  response.json({ invoices: changedInvoices, students: changedStudents });
});

app.post('/api/payments/manual', async (request: Request, response: Response) => {
  const user = await authenticatedUser(request);
  if (!user) {
    response.status(401).json({ error: 'Your sign-in session is missing or expired. Sign in again before recording a payment.' });
    return;
  }
  const schoolId = typeof request.body?.schoolId === 'string' ? request.body.schoolId.trim() : '';
  if (!schoolId) {
    response.status(400).json({ error: 'schoolId is required to record a payment.' });
    return;
  }
  const client = adminSupabaseClient();
  if (!client) {
    response.status(503).json({ error: 'Recording school payments is unavailable because the server database key is not configured.' });
    return;
  }
  const token = request.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token || !supabaseUrl || !supabasePublishableKey) {
    response.status(401).json({ error: 'Your sign-in session is missing or expired. Sign in again before recording a payment.' });
    return;
  }
  const membershipClient = createClient(supabaseUrl, supabasePublishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data: schoolMembership, error: membershipError } = await membershipClient
    .from('school_members')
    .select('role')
    .eq('school_id', schoolId)
    .eq('auth_user_id', user.id)
    .maybeSingle();
  if (membershipError) {
    console.error('Manual payment could not verify school membership.', {
      code: membershipError.code,
      message: membershipError.message
    });
    response.status(502).json({ error: 'Your school payment permissions could not be verified.' });
    return;
  }
  if (!schoolMembership) {
    response.status(403).json({ error: 'Your signed-in account is not a member of this school.' });
    return;
  }
  const role = typeof schoolMembership.role === 'string' ? schoolMembership.role.trim().toLowerCase() : '';
  if (!['owner', 'admin', 'bursar'].includes(role)) {
    response.status(403).json({
      error: `Your signed-in school role (${role || 'unrecognized'}) does not have payment access. An owner, administrator, or bursar role is required.`
    });
    return;
  }
  const membership = { user, schoolId, role, client };

  const invoiceId = typeof request.body?.invoiceId === 'string' ? request.body.invoiceId.trim() : '';
  const amountTzs = request.body?.amountTzs;
  const paymentMethod = request.body?.paymentMethod;
  const transactionReference = typeof request.body?.transactionReference === 'string'
    ? request.body.transactionReference.trim()
    : '';
  const payerName = typeof request.body?.payerName === 'string' ? request.body.payerName.trim() : '';
  const payerPhone = typeof request.body?.payerPhone === 'string' ? request.body.payerPhone.trim() : '';
  const allowedMethods = ['Cash', 'Bank Transfer', 'Mobile Money'];
  if (!invoiceId || !Number.isSafeInteger(amountTzs) || amountTzs <= 0
    || !allowedMethods.includes(paymentMethod)
    || transactionReference.length > 120 || payerName.length > 120 || payerPhone.length > 40) {
    response.status(400).json({ error: 'Enter a positive whole amount, payment method, and valid receipt details.' });
    return;
  }

  const { data: invoiceRow, error: invoiceError } = await membership.client
    .from('school_records')
    .select('payload')
    .eq('school_id', membership.schoolId)
    .eq('collection', 'invoices')
    .eq('record_id', invoiceId)
    .maybeSingle();
  if (invoiceError || !invoiceRow?.payload) {
    response.status(404).json({ error: 'The invoice could not be found.' });
    return;
  }

  const invoice = invoiceRow.payload as Invoice;
  if (!Number.isSafeInteger(invoice.balanceTzs) || amountTzs > invoice.balanceTzs) {
    response.status(409).json({ error: 'Payment amount cannot exceed the current invoice balance.' });
    return;
  }
  const { data: studentRow, error: studentError } = await membership.client
    .from('school_records')
    .select('payload')
    .eq('school_id', membership.schoolId)
    .eq('collection', 'students')
    .eq('record_id', invoice.studentId)
    .maybeSingle();
  if (studentError || !studentRow?.payload) {
    response.status(404).json({ error: 'The student linked to this invoice could not be found.' });
    return;
  }

  const now = new Date();
  const updatedInvoice = applyPaymentToInvoice(invoice, amountTzs, now.toISOString().slice(0, 10));
  const student = studentRow.payload as Student;
  const { data: invoiceRows, error: invoiceListError } = await membership.client
    .from('school_records')
    .select('payload')
    .eq('school_id', membership.schoolId)
    .eq('collection', 'invoices')
    .contains('payload', { studentId: student.id });
  if (invoiceListError) {
    console.error('Manual payment could not load student invoices for balance reconciliation.', {
      code: invoiceListError.code,
      message: invoiceListError.message
    });
    response.status(502).json({ error: 'The student fee balance could not be recalculated after payment.' });
    return;
  }
  const studentInvoices = (invoiceRows || [])
    .map(row => row.payload as Invoice)
    .filter(studentInvoice => studentInvoice.studentId === student.id)
    .map(studentInvoice => studentInvoice.id === updatedInvoice.id ? updatedInvoice : studentInvoice);
  if (!studentInvoices.some(studentInvoice => studentInvoice.id === updatedInvoice.id)) {
    studentInvoices.push(updatedInvoice);
  }
  const updatedStudent = summarizeStudentFeesFromInvoices(student, studentInvoices);
  const paymentId = `manual_${crypto.randomUUID()}`;
  const receiptNumber = `REC-${now.getFullYear()}-${paymentId.slice(-8).toUpperCase()}`;
  const transaction: PaymentTransaction = {
    id: paymentId,
    receiptNumber,
    invoiceId,
    studentId: student.id,
    studentName: `${student.firstName} ${student.middleName} ${student.lastName}`.trim(),
    admissionNumber: student.admissionNumber,
    classLevel: student.classLevel,
    amountTzs,
    paymentMethod,
    transactionReference: transactionReference || receiptNumber,
    gepgControlNumber: invoice.gepgControlNumber || '',
    date: now.toISOString().slice(0, 10),
    payerName: payerName || student.guardianName,
    payerPhone: payerPhone || student.guardianPhone,
    status: 'Verified',
    collectedBy: membership.user.email || membership.user.id,
    remarks: ''
  };

  const { error: saveError } = await membership.client
    .from('school_records')
    .upsert([
      {
        school_id: membership.schoolId,
        collection: 'invoices',
        record_id: invoiceId,
        payload: updatedInvoice,
        updated_at: now.toISOString()
      },
      {
        school_id: membership.schoolId,
        collection: 'students',
        record_id: student.id,
        payload: updatedStudent,
        updated_at: now.toISOString()
      },
      {
        school_id: membership.schoolId,
        collection: 'transactions',
        record_id: paymentId,
        payload: transaction,
        updated_at: now.toISOString()
      }
    ], { onConflict: 'school_id,collection,record_id' });
  if (saveError) {
    response.status(502).json({ error: 'The payment and receipt could not be saved.' });
    return;
  }
  response.status(201).json({ invoice: updatedInvoice, student: updatedStudent, transaction });
});

app.post('/api/payments/fee-checkout', async (request: Request, response: Response) => {
  const membership = await authenticatedSchoolMembership(request, ['owner', 'admin', 'bursar', 'teacher', 'receptionist', 'parent', 'student']);
  if (!membership) {
    response.status(403).json({ error: 'You do not belong to this school.' });
    return;
  }
  const schoolPackage = await loadSchoolPackageEntitlements(membership.client, membership.schoolId);
  if (!schoolPackage) {
    response.status(502).json({ error: 'The school package could not be verified before checkout.' });
    return;
  }
  if (!schoolPackage.entitlements.entitlements.includes('onlinePayments')) {
    response.status(403).json({ error: `Online payments are not included in the ${schoolPackage.packageName} package.` });
    return;
  }

  const invoiceId = typeof request.body?.invoiceId === 'string' ? request.body.invoiceId.trim() : '';
  if (!invoiceId) {
    response.status(400).json({ error: 'invoiceId is required.' });
    return;
  }

  const { data: invoiceRecord, error: invoiceError } = await membership.client
    .from('school_records')
    .select('payload')
    .eq('school_id', membership.schoolId)
    .eq('collection', 'invoices')
    .eq('record_id', invoiceId)
    .maybeSingle();
  if (invoiceError || !invoiceRecord?.payload) {
    response.status(404).json({ error: 'Invoice not found for this school.' });
    return;
  }

  const invoice = invoiceRecord.payload as {
    id: string;
    studentId: string;
    amountTzs: number;
    balanceTzs: number;
    status: string;
  };
  if (membership.role === 'student' || membership.role === 'parent') {
    const { data: portalAccount, error: portalAccountError } = await membership.client
      .from('student_portal_accounts')
      .select('student_id, status')
      .eq('school_id', membership.schoolId)
      .eq('auth_user_id', membership.user.id)
      .maybeSingle();
    if (portalAccountError) {
      response.status(502).json({ error: 'Your student portal account could not be verified.' });
      return;
    }
    if (!portalAccount || portalAccount.status !== 'active') {
      response.status(403).json({ error: 'An active student portal account is required to pay school fees.' });
      return;
    }
    if (invoice.studentId !== portalAccount.student_id) {
      response.status(403).json({ error: 'You can only pay invoices linked to your student portal account.' });
      return;
    }
  }
  const amount = Number(invoice.balanceTzs);
  if (invoice.status === 'Paid' || !Number.isFinite(amount) || amount <= 0) {
    response.status(409).json({ error: 'This invoice has no unpaid balance.' });
    return;
  }

  const storedConfig = await loadSchoolPaymentConfig(membership.client, membership.schoolId);
  if (!storedConfig) {
    response.status(409).json({ error: 'Your school has not configured an online payment provider.' });
    return;
  }

  const intentId = `fee_${crypto.randomUUID()}`;
  const secretValue = decryptSecret(storedConfig.apiKey);
  const separatorIndex = secretValue.indexOf(':');
  const provider = separatorIndex >= 0 ? secretValue.slice(0, separatorIndex) : 'clickpesa';
  const apiKey = separatorIndex >= 0 ? secretValue.slice(separatorIndex + 1) : secretValue;

  const { error: intentError } = await membership.client
    .from('fee_payment_intents')
    .insert({
      id: intentId,
      school_id: membership.schoolId,
      invoice_id: invoiceId,
      student_id: invoice.studentId,
      amount,
      currency: 'TZS',
      status: 'pending',
      provider
    });
  if (intentError) {
    response.status(502).json({ error: 'The payment request could not be recorded.' });
    return;
  }

  const checkoutUrl = process.env.CLICKPESA_CHECKOUT_URL;
  if (provider !== 'clickpesa' || !checkoutUrl) {
    response.status(202).json({
      intentId,
      amount,
      status: 'pending',
      message: 'Payment request created. Live checkout is not currently available.'
    });
    return;
  }

  try {
    const providerResponse = await fetch(checkoutUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'X-Client-Id': process.env.CLICKPESA_CLIENT_ID || ''
      },
      body: JSON.stringify({
        merchant_id: storedConfig.merchantId,
        amount,
        currency: 'TZS',
        reference: intentId,
        description: `School fee invoice ${invoiceId}`,
        callback_url: process.env.CLICKPESA_WEBHOOK_URL || ''
      })
    });
    const providerBody = await providerResponse.json().catch(() => ({}));
    if (!providerResponse.ok) {
      await membership.client.from('fee_payment_intents').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', intentId);
      response.status(502).json({ error: 'The payment provider rejected the checkout.' });
      return;
    }
    const redirectUrl = providerBody?.checkout_url || providerBody?.payment_url;
    await membership.client.from('fee_payment_intents').update({ checkout_url: redirectUrl || null, updated_at: new Date().toISOString() }).eq('id', intentId);
    response.status(201).json({ intentId, amount, checkoutUrl: redirectUrl, status: 'pending' });
  } catch {
    await membership.client.from('fee_payment_intents').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', intentId);
    response.status(502).json({ error: 'The payment provider could not be reached.' });
  }
});

app.post('/api/payments/webhook', async (request: Request, response: Response) => {
  const rawBody = Buffer.isBuffer(request.body) ? request.body : Buffer.from(JSON.stringify(request.body || {}));
  let payload: {
    reference?: string;
    status?: string;
    provider_reference?: string;
    data?: Record<string, unknown>;
  };
  try {
    payload = JSON.parse(rawBody.toString('utf8')) as typeof payload;
  } catch {
    response.status(400).json({ error: 'Payment webhook body is not valid JSON.' });
    return;
  }

  if (payload.reference?.startsWith('fee_')) {
    if (!supabaseUrl || !supabaseSecretKey) {
      response.status(503).json({ error: 'Fee payment webhook processing is not configured.' });
      return;
    }
    const signature = request.header('x-clickpesa-signature') || '';
    let platformConfig: PlatformGatewayConfig | undefined;
    try {
      platformConfig = await loadPlatformGatewayConfig();
    } catch {
      response.status(502).json({ error: 'Platform webhook settings could not be loaded.' });
      return;
    }
    let webhookSecret = process.env.CLICKPESA_WEBHOOK_SECRET || process.env.CLICKPESA_CHECKSUM_SECRET;
    try {
      if (platformConfig?.payment_webhook_secret_encrypted) {
        webhookSecret = decryptPlatformSecret(platformConfig.payment_webhook_secret_encrypted);
      }
    } catch {
      response.status(503).json({ error: 'Platform webhook credentials are unavailable.' });
      return;
    }
    if (!webhookSecret) {
      response.status(503).json({ error: 'Fee payment webhook signing secret is not configured.' });
      return;
    }
    if (!verifyHmacSha256Signature(rawBody, signature, webhookSecret)) {
      response.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }
    const client = createClient(supabaseUrl, supabaseSecretKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const { data: intent, error: intentError } = await client
      .from('fee_payment_intents')
      .select('*')
      .eq('id', payload.reference)
      .maybeSingle();
    if (intentError || !intent) {
      response.status(404).json({ error: 'Fee payment reference not found.' });
      return;
    }

    const paid = payload.status === 'paid' || payload.status === 'successful' || payload.status === 'success';
    const failed = payload.status === 'failed' || payload.status === 'cancelled';
    if (!paid && !failed) {
      response.status(204).send();
      return;
    }

    const alreadyPaid = intent.status === 'paid';
    const nextStatus = paid ? 'paid' : payload.status === 'cancelled' ? 'cancelled' : 'failed';
    const { error: intentUpdateError } = await client
      .from('fee_payment_intents')
      .update({
        status: nextStatus,
        provider_reference: payload.provider_reference || null,
        updated_at: new Date().toISOString(),
        paid_at: paid ? new Date().toISOString() : null
      })
      .eq('id', intent.id);
    if (intentUpdateError) {
      response.status(502).json({ error: 'Payment status could not be updated.' });
      return;
    }

    if (paid && !alreadyPaid) {
      const { data: invoiceRecord } = await client
        .from('school_records')
        .select('payload')
        .eq('school_id', intent.school_id)
        .eq('collection', 'invoices')
        .eq('record_id', intent.invoice_id)
        .maybeSingle();
      if (invoiceRecord?.payload) {
        const invoice = invoiceRecord.payload as Invoice;
        let updatedInvoice: Invoice;
        try {
          updatedInvoice = applyPaymentToInvoice(invoice, Number(intent.amount));
        } catch {
          response.status(409).json({ error: 'The confirmed payment exceeds the invoice balance.' });
          return;
        }
        await client
          .from('school_records')
          .upsert({
            school_id: intent.school_id,
            collection: 'invoices',
            record_id: intent.invoice_id,
            payload: updatedInvoice,
            updated_at: new Date().toISOString()
          }, { onConflict: 'school_id,collection,record_id' });
      }

      const { data: studentRecord } = await client
        .from('school_records')
        .select('payload')
        .eq('school_id', intent.school_id)
        .eq('collection', 'students')
        .eq('record_id', intent.student_id)
        .maybeSingle();
      if (studentRecord?.payload) {
        const student = studentRecord.payload as Record<string, unknown> & {
          totalFeesInvoiced?: number;
          totalFeesPaid?: number;
          balanceDue?: number;
        };
        const totalPaid = Number(student.totalFeesPaid || 0) + Number(intent.amount);
        const balanceDue = Math.max(0, Number(student.totalFeesInvoiced || 0) - totalPaid);
        await client
          .from('school_records')
          .upsert({
            school_id: intent.school_id,
            collection: 'students',
            record_id: intent.student_id,
            payload: {
              ...student,
              totalFeesPaid: totalPaid,
              balanceDue,
              feeStatus: balanceDue === 0 ? 'Cleared' : 'Partial'
            },
            updated_at: new Date().toISOString()
          }, { onConflict: 'school_id,collection,record_id' });
      }

      const transactionId = `txn_${intent.id}`;
      await client
        .from('school_records')
        .upsert({
          school_id: intent.school_id,
          collection: 'transactions',
          record_id: transactionId,
          payload: {
            id: transactionId,
            receiptNumber: `REC-${intent.id.slice(-8).toUpperCase()}`,
            invoiceId: intent.invoice_id,
            studentId: intent.student_id,
            amountTzs: Number(intent.amount),
            paymentMethod: 'Online Payment',
            transactionReference: payload.provider_reference || intent.id,
            date: new Date().toISOString(),
            payerName: 'Student / Guardian',
            payerPhone: '',
            status: 'Verified',
            collectedBy: 'Online payment',
            remarks: 'Paid through school payment provider'
          },
          updated_at: new Date().toISOString()
        }, { onConflict: 'school_id,collection,record_id' });
    }

    response.status(204).send();
    return;
  }

  try {
    const paymentReference = typeof payload.data?.orderReference === 'string'
      ? payload.data.orderReference
      : payload.reference;
    const payment = paymentReference ? await loadPlatformSubscriptionPayment(paymentReference) : undefined;
    if (!payment || payment.provider !== 'clickpesa') {
      response.status(404).json({ error: 'Payment reference not found.' });
      return;
    }
    await refreshSubscriptionPaymentStatus(payment);
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'ClickPesa payment status could not be verified.' });
    return;
  }
  response.status(204).send();
});

app.post('/api/sms/send', async (request: Request, response: Response) => {
  if (isRateLimited(request.ip)) {
    response.status(429).json({ error: 'Too many SMS requests. Try again shortly.' });
    return;
  }

  const membership = await authenticatedSchoolMembership(request, ['owner', 'admin', 'teacher', 'bursar', 'receptionist']);
  if (!membership) {
    response.status(401).json({ error: 'Sign in to a school account before sending SMS.' });
    return;
  }
  if (!['owner', 'admin', 'bursar', 'receptionist'].includes(membership.role)) {
    response.status(403).json({ error: 'Teachers cannot send school SMS messages.' });
    return;
  }

  const schoolPackage = await loadSchoolPackageEntitlements(membership.client, membership.schoolId);
  if (!schoolPackage) {
    response.status(502).json({ error: 'The school package could not be verified before sending SMS.' });
    return;
  }
  const { packageName, entitlements: packageEntitlements } = schoolPackage;
  if (!packageEntitlements.entitlements.includes('sms')) {
    response.status(403).json({ error: `SMS is not included in the ${packageName} package.` });
    return;
  }

  if (!encryptionKey) {
    response.status(503).json({ error: 'Set SIMS_ENCRYPTION_KEY to enable encrypted SMS history and retries.' });
    return;
  }

  let gateway: Awaited<ReturnType<typeof resolveSmsGateway>>;
  try {
    gateway = await resolveSmsGateway();
  } catch (error) {
    response.status(503).json({ error: error instanceof Error ? error.message : 'SMS gateway credentials are unavailable.' });
    return;
  }
  if (!gateway.configured) {
    response.status(503).json({ error: 'SMS gateway is not configured by the platform owner.' });
    return;
  }

  const message = typeof request.body?.message === 'string' ? request.body.message.trim() : '';
  const contacts = normalizeContacts(request.body?.contacts);

  if (!message || message.length > 640) {
    response.status(400).json({ error: 'Message is required and must be 640 characters or fewer.' });
    return;
  }

  if (contacts.length === 0 || contacts.length > 100) {
    response.status(400).json({ error: 'Provide between 1 and 100 valid Tanzania contacts.' });
    return;
  }

  try {
    const result = await sendTrackedSms(
      membership.client,
      membership.schoolId,
      membership.user.id,
      message,
      contacts,
      gateway.provider,
      gateway.credentials,
      gateway.senderId,
      packageEntitlements.smsQuota
    );
    response.status(result.statusCode).json(result.body);
  } catch (error) {
    response.status(502).json({
      error: error instanceof Error ? error.message : 'SMS could not be recorded or sent.'
    });
  }
});

app.post('/api/whatsapp/send', async (request: Request, response: Response) => {
  if (isRateLimited(request.ip)) {
    response.status(429).json({ error: 'Too many WhatsApp requests. Try again shortly.' });
    return;
  }

  const membership = await authenticatedSchoolMembership(request, ['owner', 'admin', 'teacher', 'bursar', 'receptionist']);
  if (!membership) {
    response.status(401).json({ error: 'Sign in to a school account before sending WhatsApp messages.' });
    return;
  }
  if (!['owner', 'admin', 'bursar', 'receptionist'].includes(membership.role)) {
    response.status(403).json({ error: 'Teachers cannot send school WhatsApp messages.' });
    return;
  }

  const { data: school, error: schoolError } = await membership.client
    .from('schools')
    .select('profile, created_at')
    .eq('id', membership.schoolId)
    .maybeSingle();
  if (schoolError || !school) {
    response.status(502).json({ error: 'School profile could not be loaded for WhatsApp messaging.' });
    return;
  }
  const schoolProfile = school.profile as { name?: unknown; packageName?: unknown } | null;
  const schoolEntitlements = getSchoolPackageEntitlements(schoolProfile, school.created_at);
  if (!schoolEntitlements.entitlements.includes('whatsapp')) {
    response.status(403).json({ error: 'WhatsApp messaging is not included in this school plan.' });
    return;
  }
  if (request.body?.consentConfirmed !== true) {
    response.status(400).json({ error: 'Confirm that every WhatsApp recipient opted in to receive school messages.' });
    return;
  }

  const message = typeof request.body?.message === 'string' ? request.body.message.trim() : '';
  const contacts = normalizeContacts(request.body?.contacts);
  if (!message || message.length > 1024) {
    response.status(400).json({ error: 'Message is required and must be 1024 characters or fewer.' });
    return;
  }
  if (contacts.length === 0 || contacts.length > 100) {
    response.status(400).json({ error: 'Provide between 1 and 100 valid Tanzania contacts.' });
    return;
  }
  if (schoolEntitlements.whatsappRecipientLimit !== null && contacts.length > schoolEntitlements.whatsappRecipientLimit) {
    response.status(403).json({
      error: `The trial WhatsApp preview supports up to ${schoolEntitlements.whatsappRecipientLimit} recipients per message.`
    });
    return;
  }

  let whatsappConfig: WhatsAppGatewayConfig | undefined;
  try {
    const config = await loadPlatformGatewayConfig();
    whatsappConfig = whatsappConfigFromEncrypted(config?.whatsapp_config_encrypted || '');
  } catch (error) {
    response.status(503).json({ error: error instanceof Error ? error.message : 'WhatsApp gateway credentials are unavailable.' });
    return;
  }
  if (!whatsappConfig?.accessToken || !whatsappConfig.phoneNumberId || !whatsappConfig.templateName) {
    response.status(503).json({ error: 'WhatsApp gateway is not configured by the platform owner.' });
    return;
  }

  let acceptedRecipients = 0;
  const failures: string[] = [];
  const schoolName = typeof schoolProfile?.name === 'string' && schoolProfile.name.trim()
    ? schoolProfile.name.trim()
    : 'School';
  for (const contact of contacts) {
    try {
      const result = await sendWhatsAppTemplate(whatsappConfig, contact, schoolName, message);
      if (result.accepted) acceptedRecipients += 1;
      else failures.push(result.error || 'Meta rejected a message.');
    } catch (error) {
      failures.push(error instanceof Error ? error.message : 'A WhatsApp message could not be submitted.');
    }
  }

  const failedRecipients = contacts.length - acceptedRecipients;
  response.status(acceptedRecipients > 0 ? 202 : 502).json({
    provider: 'Meta WhatsApp Cloud API',
    status: failedRecipients === 0 ? 'accepted' : acceptedRecipients > 0 ? 'partial' : 'failed',
    acceptedRecipients,
    failedRecipients,
    details: failures.length > 0 ? [...new Set(failures)].join(' ') : undefined,
    message: 'Accepted means Meta received the request; it does not confirm delivery.'
  });
});

app.get('/api/sms/history/:schoolId', async (request: Request, response: Response) => {
  const schoolId = request.params.schoolId.trim();
  const membership = await authenticatedSchoolMembership(request, ['owner', 'admin', 'bursar', 'receptionist'], schoolId);
  if (!membership) {
    response.status(403).json({ error: 'You are not authorized to view SMS history.' });
    return;
  }
  const schoolPackage = await loadSchoolPackageEntitlements(membership.client, schoolId);
  if (!schoolPackage) {
    response.status(502).json({ error: 'The school package could not be verified before loading SMS history.' });
    return;
  }
  const { packageName, entitlements: packageEntitlements } = schoolPackage;
  if (!packageEntitlements.entitlements.includes('sms')) {
    response.status(403).json({ error: `SMS is not included in the ${packageName} package.` });
    return;
  }
  const usageMonth = new Date().toISOString().slice(0, 7);
  const [messageResult, usageResult] = await Promise.all([
    membership.client
      .from('school_sms_messages')
      .select('id, created_by, provider_batch_id, recipient_count, status, error_message, retry_of, created_at')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false })
      .limit(50),
    membership.client
      .from('school_sms_usage')
      .select('sent_count')
      .eq('school_id', schoolId)
      .eq('usage_month', usageMonth)
      .maybeSingle()
  ]);
  if (messageResult.error || usageResult.error) {
    response.status(502).json({ error: 'SMS history or quota usage could not be loaded.' });
    return;
  }
  response.json({
    messages: (messageResult.data || []).map(record => smsMessageResponse(record)),
    usage: {
      used: Number(usageResult.data?.sent_count || 0),
      quota: packageEntitlements.smsQuota,
      month: usageMonth
    }
  });
});

app.post('/api/sms/retry/:smsId', async (request: Request, response: Response) => {
  if (isRateLimited(request.ip)) {
    response.status(429).json({ error: 'Too many SMS requests. Try again shortly.' });
    return;
  }
  const schoolId = typeof request.body?.schoolId === 'string' ? request.body.schoolId.trim() : '';
  const membership = await authenticatedSchoolMembership(request, ['owner', 'admin', 'bursar', 'receptionist'], schoolId);
  if (!membership) {
    response.status(403).json({ error: 'You are not authorized to retry this SMS.' });
    return;
  }
  if (!encryptionKey) {
    response.status(503).json({ error: 'SIMS_ENCRYPTION_KEY is required to retry encrypted SMS.' });
    return;
  }
  const { data: previous, error: previousError } = await membership.client
    .from('school_sms_messages')
    .select('id, status, encrypted_payload')
    .eq('school_id', schoolId)
    .eq('id', request.params.smsId)
    .maybeSingle();
  if (previousError) {
    response.status(502).json({ error: 'The SMS record could not be loaded.' });
    return;
  }
  if (!previous) {
    response.status(404).json({ error: 'SMS record not found for this school.' });
    return;
  }
  if (previous.status !== 'failed') {
    response.status(409).json({ error: 'Only failed SMS batches can be retried.' });
    return;
  }

  try {
    const payload = JSON.parse(decryptPlatformSecret(previous.encrypted_payload)) as { message?: unknown; contacts?: unknown };
    const message = typeof payload.message === 'string' ? payload.message : '';
    const contacts = Array.isArray(payload.contacts) && payload.contacts.every(contact => typeof contact === 'string')
      ? payload.contacts as string[]
      : [];
    if (!message || contacts.length === 0 || contacts.length > 100) {
      response.status(409).json({ error: 'The saved retry details are invalid.' });
      return;
    }

    const schoolPackage = await loadSchoolPackageEntitlements(membership.client, schoolId);
    if (!schoolPackage) {
      response.status(502).json({ error: 'The school package could not be verified before retrying SMS.' });
      return;
    }
    const { packageName, entitlements: packageEntitlements } = schoolPackage;
    if (!packageEntitlements.entitlements.includes('sms')) {
      response.status(403).json({ error: `SMS is not included in the ${packageName} package.` });
      return;
    }
    const gateway = await resolveSmsGateway();
    if (!gateway.configured) {
      response.status(503).json({ error: 'SMS gateway is not configured by the platform owner.' });
      return;
    }
    const result = await sendTrackedSms(
      membership.client,
      schoolId,
      membership.user.id,
      message,
      contacts,
      gateway.provider,
      gateway.credentials,
      gateway.senderId,
      packageEntitlements.smsQuota,
      previous.id
    );
    response.status(result.statusCode).json(result.body);
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'The SMS retry could not be completed.' });
  }
});

app.get('/api/sms/stats/:batchId', async (request: Request, response: Response) => {
  const schoolId = typeof request.query.schoolId === 'string' ? request.query.schoolId.trim() : '';
  if (!schoolId) {
    response.status(400).json({ error: 'schoolId is required.' });
    return;
  }
  const membership = await authenticatedSchoolMembership(request, ['owner', 'admin', 'bursar', 'receptionist'], schoolId);
  if (!membership) {
    response.status(403).json({ error: 'You are not authorized to view SMS statistics.' });
    return;
  }
  const schoolPackage = await loadSchoolPackageEntitlements(membership.client, schoolId);
  if (!schoolPackage) {
    response.status(502).json({ error: 'The school package could not be verified before loading SMS statistics.' });
    return;
  }
  if (!schoolPackage.entitlements.entitlements.includes('sms')) {
    response.status(403).json({ error: `SMS is not included in the ${schoolPackage.packageName} package.` });
    return;
  }
  if (!/^[-_a-zA-Z0-9]+$/.test(request.params.batchId)) {
    response.status(400).json({ error: 'Invalid batch ID.' });
    return;
  }

  try {
    const { data: smsRecord, error: smsRecordError } = await membership.client
      .from('school_sms_messages')
      .select('id, status, encrypted_payload')
      .eq('school_id', schoolId)
      .eq('provider_batch_id', request.params.batchId)
      .maybeSingle();
    if (smsRecordError) {
      response.status(502).json({ error: 'The SMS delivery record could not be loaded.' });
      return;
    }
    if (!smsRecord) {
      response.status(404).json({ error: 'SMS batch not found for this school.' });
      return;
    }
    const gateway = await resolveSmsGateway();
    if (!gateway.configured) {
      response.status(503).json({ error: 'SMS provider is not configured by the platform owner.' });
      return;
    }
    let messageProvider: SmsProvider = 'meseji';
    try {
      const payload = JSON.parse(decryptPlatformSecret(smsRecord.encrypted_payload)) as { provider?: unknown };
      if (isSmsProvider(payload.provider)) messageProvider = payload.provider;
    } catch (error) {
      response.status(502).json({ error: error instanceof Error ? error.message : 'SMS provider history could not be read.' });
      return;
    }
    if (messageProvider !== 'meseji' || gateway.provider !== 'meseji') {
      response.json({ smsId: smsRecord.id, status: smsRecord.status, batch_id: request.params.batchId });
      return;
    }
    const providerResponse = await fetch(`${mesejiBaseUrl}/sms/stats/${encodeURIComponent(request.params.batchId)}`, {
      headers: { 'x-api-key': gateway.credentials.apiKey || '' }
    });
    const providerBody = await providerResponse.json().catch(() => ({})) as Record<string, unknown>;
    if (!providerResponse.ok) {
      response.status(502).json({ error: 'Meseji delivery status could not be loaded.' });
      return;
    }
    const status = normalizeSmsStatus(providerStatusFrom(providerBody), smsRecord.status);
    const { error: updateError } = await membership.client
      .from('school_sms_messages')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('school_id', schoolId)
      .eq('id', smsRecord.id);
    if (updateError) {
      response.status(502).json({ error: 'Delivery status was retrieved but could not be saved.' });
      return;
    }
    response.json({ ...providerBody, smsId: smsRecord.id, status });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : 'Meseji could not be reached.' });
  }
});

// Render runs the API and the built SPA in one Web Service. API routes above
// remain explicit; all other production paths load the client application.
const clientBuildPath = path.resolve(process.cwd(), 'dist');
if (process.env.NODE_ENV === 'production' && fs.existsSync(clientBuildPath)) {
  app.use(express.static(clientBuildPath, { index: false, maxAge: '1h' }));
  app.get('*', (request, response) => {
    if (request.path.startsWith('/api/')) {
      response.status(404).json({ error: 'API route not found.' });
      return;
    }
    response.sendFile(path.join(clientBuildPath, 'index.html'));
  });
}

app.listen(port, '0.0.0.0', () => {
  console.log(`TSMS API listening on port ${port}`);
});
