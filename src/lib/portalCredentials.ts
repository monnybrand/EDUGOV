import { randomBytes } from 'node:crypto';

export const generatePortalTemporaryPassword = (): string =>
  randomBytes(6).toString('base64url');
