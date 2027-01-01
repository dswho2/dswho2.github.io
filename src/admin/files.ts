const MAX_IMAGE_SIDE = 1920; // pixels. The site never shows them larger
const IMAGE_QUALITY = 0.9;
const MAX_PDF_SIZE = 10_000_000;
/** What is left of an accent once it is split from its letter. */
const ACCENTS = /\p{M}/gu;
const EXTENSIONS: Record<string, string> = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' };

/** A file that can't be used, with a message that says why. */
export class FileError extends Error {}

export async function toBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  // In pieces, because a function only takes so many arguments.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function fingerprint(file: Blob): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  return [...digest.subarray(0, 4)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** 'Café app 2.0' becomes 'cafe-app-2-0'. */
export const slug = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(ACCENTS, '')
    .replace(/[’']/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

/**
 * Makes a picture ready for the repository: smaller, and drawn again, which drops what cameras add, such as the place
 * it was taken. The name is new for every picture, so an old one is never shown from a cache.
 */
export async function prepareImage(file: Blob, title: string): Promise<{ name: string; file: Blob }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new FileError('This picture can’t be opened. Try a PNG, JPEG or WebP.');
  }
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Browsers that can't write WebP make a PNG instead.
  const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', IMAGE_QUALITY));
  const extension = image && EXTENSIONS[image.type];
  if (!image || !extension) throw new FileError('This picture can’t be converted. Try a smaller one.');
  return { name: `${slug(title) || 'project'}-${await fingerprint(image)}.${extension}`, file: image };
}

/** Checks a resume and returns a file name that is safe to use in an address. */
export async function preparePdf(file: File): Promise<string> {
  if (file.size > MAX_PDF_SIZE) throw new FileError('Keep the file under 10 MB.');
  if ((await file.slice(0, 5).text()) !== '%PDF-') throw new FileError('Choose a PDF file.');
  const name = file.name
    .replace(/\.pdf$/i, '')
    .normalize('NFKD')
    .replace(ACCENTS, '')
    .replace(/[^\w.-]+/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '');
  return `${name || 'resume'}.pdf`;
}

export const formatSize = (bytes: number): string =>
  bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`;
