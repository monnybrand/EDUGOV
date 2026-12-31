export const SCHOOL_SECURITY_EVENTS = {
  sign_in_succeeded: {
    action: 'Sign-in succeeded',
    details: 'Successful sign-in.'
  },
  password_changed: {
    action: 'Password changed',
    details: 'The account password was updated.'
  },
  session_expired: {
    action: 'Session expired',
    details: 'Signed out after 30 minutes of inactivity.'
  }
} as const;

export const PUBLIC_SECURITY_EVENTS = {
  failed_sign_in: {
    statusCode: 401,
    summary: 'Client-reported failed sign-in. No account identifier or credentials were recorded.'
  },
  confirmation_resent: {
    statusCode: 202,
    summary: 'Client-reported confirmation resend. No email address or credentials were recorded.'
  },
  session_expired: {
    statusCode: 401,
    summary: 'Client-reported session expiration. No account identifier or credentials were recorded.'
  }
} as const;

export type SchoolSecurityActivity = keyof typeof SCHOOL_SECURITY_EVENTS;
export type PublicSecurityActivity = keyof typeof PUBLIC_SECURITY_EVENTS;

export const getSchoolSecurityEvent = (value: unknown) =>
  typeof value === 'string' && Object.hasOwn(SCHOOL_SECURITY_EVENTS, value)
    ? SCHOOL_SECURITY_EVENTS[value as SchoolSecurityActivity]
    : undefined;

export const getPublicSecurityEvent = (value: unknown) =>
  typeof value === 'string' && Object.hasOwn(PUBLIC_SECURITY_EVENTS, value)
    ? PUBLIC_SECURITY_EVENTS[value as PublicSecurityActivity]
    : undefined;
