import { apiFetch } from './api';
import type { PublicSecurityActivity, SchoolSecurityActivity } from './securityActivityEvents';

export interface SecurityActivityEntry {
  id: string;
  action: string;
  details: string;
  actor: string;
  time: string;
}

const postSecurityActivity = async (
  path: string,
  event: string,
  schoolId?: string,
  signal?: AbortSignal
): Promise<SecurityActivityEntry | null> => {
  const response = await apiFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(schoolId ? { event, schoolId } : { event }),
    signal
  });
  const result = await response.json().catch(() => null) as {
    error?: string;
    entry?: SecurityActivityEntry;
  } | null;
  if (!response.ok) throw new Error(result?.error || 'The security activity could not be recorded.');
  return result?.entry || null;
};

export const reportSchoolSecurityActivity = (
  event: SchoolSecurityActivity,
  schoolId?: string,
  signal?: AbortSignal
): Promise<SecurityActivityEntry | null> => postSecurityActivity('/api/security/activity', event, schoolId, signal);

export const reportPublicSecurityActivity = async (event: PublicSecurityActivity): Promise<void> => {
  await postSecurityActivity('/api/security/auth-event', event);
};
