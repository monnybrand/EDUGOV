import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const rememberSessionKey = 'tsms-remember-session';

export const getRememberSessionPreference = (): boolean => {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(rememberSessionKey) !== 'false';
  } catch {
    return true;
  }
};

export const setRememberSessionPreference = (remember: boolean): void => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(rememberSessionKey, String(remember));
};

const authStorage = {
  getItem(key: string): string | null {
    if (typeof window === 'undefined') return null;
    const storage = getRememberSessionPreference() ? window.localStorage : window.sessionStorage;
    return storage.getItem(key);
  },
  setItem(key: string, value: string): void {
    if (typeof window === 'undefined') return;
    const remember = getRememberSessionPreference();
    const storage = remember ? window.localStorage : window.sessionStorage;
    const otherStorage = remember ? window.sessionStorage : window.localStorage;
    storage.setItem(key, value);
    otherStorage.removeItem(key);
  },
  removeItem(key: string): void {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
  }
};

export const supabase = url && publishableKey
  ? createClient(url, publishableKey, {
      auth: {
        storage: authStorage,
        persistSession: true,
        autoRefreshToken: true
      }
    })
  : null;
