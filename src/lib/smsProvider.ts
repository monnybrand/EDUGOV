export type SmsProvider = 'meseji' | 'beem' | 'africas_talking' | 'twilio';

export type SmsProviderCredentials = {
  apiKey?: string;
  apiSecret?: string;
  username?: string;
  accountSid?: string;
  authToken?: string;
};

export type SmsProviderRequest = {
  url: string;
  headers: Record<string, string>;
  body: string;
};

export const isSmsProvider = (value: unknown): value is SmsProvider =>
  value === 'meseji' || value === 'beem' || value === 'africas_talking' || value === 'twilio';

export const smsProviderLabel = (provider: SmsProvider): string => ({
  meseji: 'Meseji',
  beem: 'Beem Africa',
  africas_talking: "Africa's Talking",
  twilio: 'Twilio'
})[provider];

export const missingSmsCredentials = (
  provider: SmsProvider,
  credentials: SmsProviderCredentials
): string[] => {
  const requiredFields: Record<SmsProvider, (keyof SmsProviderCredentials)[]> = {
    meseji: ['apiKey'],
    beem: ['apiKey', 'apiSecret'],
    africas_talking: ['apiKey', 'username'],
    twilio: ['accountSid', 'authToken']
  };
  return requiredFields[provider].filter(field => !credentials[field]?.trim());
};

const requiredCredential = (value: string | undefined, label: string): string => {
  if (!value?.trim()) throw new Error(`${label} is required for this SMS provider.`);
  return value.trim();
};

export const buildSmsProviderRequest = (
  provider: SmsProvider,
  credentials: SmsProviderCredentials,
  senderId: string,
  message: string,
  contacts: string[]
): SmsProviderRequest => {
  const sender = requiredCredential(senderId, 'Sender ID');
  if (contacts.length === 0) throw new Error('At least one SMS recipient is required.');

  if (provider === 'meseji') {
    return {
      url: 'https://meseji.co.tz/api/v1/sms/send',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': requiredCredential(credentials.apiKey, 'API key')
      },
      body: JSON.stringify({ sender_id: sender, message, contacts: contacts.join(',') })
    };
  }

  if (provider === 'beem') {
    const auth = Buffer.from(
      `${requiredCredential(credentials.apiKey, 'API key')}:${requiredCredential(credentials.apiSecret, 'API secret')}`
    ).toString('base64');
    return {
      url: 'https://apisms.beem.africa/v1/send',
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
      body: JSON.stringify({
        source_addr: sender,
        encoding: 0,
        schedule_time: '',
        message,
        recipients: contacts.map((contact, index) => ({ recipient_id: index + 1, dest_addr: contact }))
      })
    };
  }

  if (provider === 'africas_talking') {
    const body = new URLSearchParams({
      username: requiredCredential(credentials.username, 'Username'),
      to: contacts.join(','),
      message,
      from: sender
    });
    return {
      url: 'https://api.africastalking.com/version1/messaging',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        apiKey: requiredCredential(credentials.apiKey, 'API key')
      },
      body: body.toString()
    };
  }

  const accountSid = requiredCredential(credentials.accountSid, 'Account SID');
  if (!/^AC[0-9a-fA-F]{32}$/.test(accountSid)) {
    throw new Error('Twilio Account SID must be a valid AC-prefixed SID.');
  }
  if (contacts.length !== 1) {
    throw new Error('Twilio sends one recipient per request.');
  }
  const from = /^\+?\d+$/.test(sender) ? (sender.startsWith('+') ? sender : `+${sender}`) : sender;
  const body = new URLSearchParams({
    To: contacts[0].startsWith('+') ? contacts[0] : `+${contacts[0]}`,
    From: from,
    Body: message
  });
  return {
    url: `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    headers: {
      Authorization: `Basic ${Buffer.from(`${accountSid}:${requiredCredential(credentials.authToken, 'Auth token')}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: body.toString()
  };
};

const messageFields = ['message', 'description', 'detail', 'error_description', 'error', 'errors', 'code'];

const collectProviderMessages = (value: unknown, depth = 0): string[] => {
  if (depth > 4) return [];
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (Array.isArray(value)) return value.flatMap(item => collectProviderMessages(item, depth + 1));
  if (!value || typeof value !== 'object') return [];

  const record = value as Record<string, unknown>;
  return messageFields.flatMap(field => collectProviderMessages(record[field], depth + 1));
};

export const extractSmsProviderError = (body: unknown): string | undefined => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined;
  const record = body as Record<string, unknown>;
  const messages = [...new Set([
    ...collectProviderMessages(record.message),
    ...collectProviderMessages(record.error_description),
    ...collectProviderMessages(record.error),
    ...collectProviderMessages(record.code),
    ...collectProviderMessages(record.details),
    ...collectProviderMessages(record.errors),
    ...collectProviderMessages(record.SMSMessageData),
    ...collectProviderMessages(record.data),
    ...collectProviderMessages(record.result)
  ])];
  return messages.length ? messages.join('; ').slice(0, 600) : undefined;
};
