export const hasSystemOwnerRole = (appMetadata: unknown): boolean =>
  Boolean(
    appMetadata
    && typeof appMetadata === 'object'
    && !Array.isArray(appMetadata)
    && (appMetadata as Record<string, unknown>).role === 'system_owner'
  );
