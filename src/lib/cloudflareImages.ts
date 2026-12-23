import { apiFetch } from './api';

type UploadTicket = { uploadURL: string; id: string };

export const uploadProfileImage = async (file: File): Promise<string> => {
  if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
    throw new Error('Choose an image no larger than 5 MB.');
  }

  const ticketResponse = await apiFetch('/api/images/direct-upload', { method: 'POST' });
  const ticket = await ticketResponse.json().catch(() => ({})) as Partial<UploadTicket> & { error?: string };
  if (!ticketResponse.ok || !ticket.uploadURL || !ticket.id) throw new Error(ticket.error || 'Photo upload is unavailable.');

  const form = new FormData();
  form.append('file', file);
  const uploadResponse = await fetch(ticket.uploadURL, { method: 'POST', body: form });
  if (!uploadResponse.ok) throw new Error('Cloudflare rejected the image upload.');

  return `https://imagedelivery.net/${import.meta.env.VITE_CLOUDFLARE_IMAGES_HASH}/${ticket.id}/public`;
};
