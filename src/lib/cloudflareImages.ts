import { apiFetch } from './api';

type UploadTicket = { uploadURL: string; id: string };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 512;

const validateImageFile = (file: File): void => {
  if (!file.type.startsWith('image/') || file.size > MAX_IMAGE_BYTES) {
    throw new Error('Choose an image no larger than 5 MB.');
  }
};

const loadImageElement = async (file: File): Promise<{ image: HTMLImageElement; release: () => void }> => {
  const imageUrl = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('The selected image could not be decoded.'));
      image.src = imageUrl;
    });
    return { image, release: () => URL.revokeObjectURL(imageUrl) };
  } catch (error) {
    URL.revokeObjectURL(imageUrl);
    throw error;
  }
};

export const compressProfileImage = async (file: File): Promise<File> => {
  validateImageFile(file);

  let source: CanvasImageSource;
  let width: number;
  let height: number;
  let releaseSource = () => {};
  let bitmap: ImageBitmap | null = null;
  if (typeof createImageBitmap === 'function') {
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      bitmap = null;
    }
  }
  if (bitmap) {
    source = bitmap;
    width = bitmap.width;
    height = bitmap.height;
    releaseSource = () => bitmap?.close();
  } else {
    const decoded = await loadImageElement(file);
    source = decoded.image;
    width = decoded.image.naturalWidth;
    height = decoded.image.naturalHeight;
    releaseSource = decoded.release;
  }

  try {
    if (!width || !height) throw new Error('The selected image has invalid dimensions.');
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image compression is unavailable in this browser.');
    context.drawImage(source, 0, 0, canvas.width, canvas.height);

    const compressed = await new Promise<Blob | null>(resolve =>
      canvas.toBlob(resolve, 'image/webp', 0.78)
    );
    if (!compressed) throw new Error('The selected image could not be compressed.');

    const extension = compressed.type === 'image/webp' ? 'webp' : compressed.type.split('/')[1] || 'jpg';
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'profile-image';
    return new File([compressed], `${baseName}.${extension}`, { type: compressed.type });
  } finally {
    releaseSource();
  }
};

export const profileImageToDataUrl = async (file: File): Promise<string> => {
  const compressed = await compressProfileImage(file);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the compressed image.'));
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read the compressed image.'));
    reader.readAsDataURL(compressed);
  });
};

export const uploadProfileImage = async (file: File): Promise<string> => {
  const compressed = await compressProfileImage(file);

  const ticketResponse = await apiFetch('/api/images/direct-upload', { method: 'POST' });
  const ticket = await ticketResponse.json().catch(() => ({})) as Partial<UploadTicket> & { error?: string };
  if (!ticketResponse.ok || !ticket.uploadURL || !ticket.id) throw new Error(ticket.error || 'Photo upload is unavailable.');

  const form = new FormData();
  form.append('file', compressed);
  const uploadResponse = await fetch(ticket.uploadURL, { method: 'POST', body: form });
  if (!uploadResponse.ok) throw new Error('Cloudflare rejected the image upload.');

  return `https://imagedelivery.net/${import.meta.env.VITE_CLOUDFLARE_IMAGES_HASH}/${ticket.id}/public`;
};
