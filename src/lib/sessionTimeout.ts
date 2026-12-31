export const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const SESSION_WARNING_LEAD_MS = 60 * 1000;

export const getInactivityStatus = (
  lastActivityAt: number,
  now: number
): { warning: boolean; expired: boolean } => {
  const idleFor = Math.max(0, now - lastActivityAt);
  const expired = idleFor >= SESSION_IDLE_TIMEOUT_MS;
  return {
    warning: !expired && idleFor >= SESSION_IDLE_TIMEOUT_MS - SESSION_WARNING_LEAD_MS,
    expired
  };
};
