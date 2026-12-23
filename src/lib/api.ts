import { supabase } from './supabase';

const configuredApiOrigin = import.meta.env.VITE_API_URL?.replace(/\/$/, '');

export const apiUrl = (path: string): string => `${configuredApiOrigin || ''}${path}`;

export const apiFetch = async (path: string, init?: RequestInit): Promise<Response> => {
  const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
  const headers = new Headers(init?.headers);
  if (data.session?.access_token) headers.set('Authorization', `Bearer ${data.session.access_token}`);
  return fetch(apiUrl(path), { ...init, headers });
};
