export type SupportContactSettings = {
  organizationName: string;
  email: string;
  phone: string;
  whatsapp: string;
  website: string;
  officeHours: string;
};

export const DEFAULT_SUPPORT_CONTACT: SupportContactSettings = {
  organizationName: 'TSMS Customer Support',
  email: '',
  phone: '',
  whatsapp: '',
  website: '',
  officeHours: ''
};

const isValidPhone = (value: string): boolean => {
  if (!value) return true;
  if (!/^\+?[\d().\s-]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
};

export const parseSupportContactSettings = (value: unknown): SupportContactSettings | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const fields = ['organizationName', 'email', 'phone', 'whatsapp', 'website', 'officeHours'];
  if (fields.some(field => typeof record[field] !== 'string')) return undefined;
  const organizationName = typeof record.organizationName === 'string' ? record.organizationName.trim() : '';
  const email = typeof record.email === 'string' ? record.email.trim() : '';
  const phone = typeof record.phone === 'string' ? record.phone.trim() : '';
  const rawWhatsapp = typeof record.whatsapp === 'string' ? record.whatsapp.trim() : '';
  const website = typeof record.website === 'string' ? record.website.trim() : '';
  const officeHours = typeof record.officeHours === 'string' ? record.officeHours.trim() : '';
  if (!organizationName || organizationName.length > 80
    || email.length > 254
    || (email && !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email))
    || phone.length > 32
    || !isValidPhone(phone)
    || rawWhatsapp.length > 32
    || (rawWhatsapp && !/^\+?[\d().\s-]+$/.test(rawWhatsapp))
    || website.length > 500
    || officeHours.length > 120) {
    return undefined;
  }

  const whatsapp = rawWhatsapp.replace(/\D/g, '');
  if (rawWhatsapp && (whatsapp.length < 8 || whatsapp.length > 15)) return undefined;

  if (website) {
    try {
      const url = new URL(website);
      if (url.protocol !== 'https:' || url.username || url.password) return undefined;
    } catch {
      return undefined;
    }
  }

  return { organizationName, email, phone, whatsapp, website, officeHours };
};

export const hasSupportContactMethod = (contact: SupportContactSettings): boolean =>
  Boolean(contact.email || contact.phone || contact.whatsapp);
