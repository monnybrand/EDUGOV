export const hasSystemOwnerRole = (appMetadata: unknown): boolean =>
  Boolean(
    appMetadata
    && typeof appMetadata === 'object'
    && !Array.isArray(appMetadata)
    && (appMetadata as Record<string, unknown>).role === 'system_owner'
  );

export const requiresPortalPasswordChange = (appMetadata: unknown): boolean =>
  Boolean(
    appMetadata
    && typeof appMetadata === 'object'
    && !Array.isArray(appMetadata)
    && (appMetadata as Record<string, unknown>).portal_password_change_required === true
  );
