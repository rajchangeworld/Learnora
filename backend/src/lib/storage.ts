import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ApiError } from './ApiError.js';

/**
 * File storage behind an interface. LocalStorage writes to ./uploads and is
 * served at /uploads. Swap for an S3/R2 implementation in production.
 */
export interface StoredFile {
  url: string;
  name: string;
  size: number;
  mime: string;
}
export interface Storage {
  save(buffer: Buffer, originalName: string, mime: string): Promise<StoredFile>;
}

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? 'uploads');
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

const ALLOWED: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  'application/pdf': { ext: 'pdf', magic: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
  'image/png': { ext: 'png', magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/jpeg': { ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/webp': { ext: 'webp', magic: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
};

/** Detects the real type from the file's bytes; the browser-supplied type is not trusted. */
export function detectFileType(buffer: Buffer): { mime: string; ext: string } | null {
  for (const [mime, spec] of Object.entries(ALLOWED)) if (spec.magic(buffer)) return { mime, ext: spec.ext };
  return null;
}

class LocalStorage implements Storage {
  async save(buffer: Buffer, originalName: string): Promise<StoredFile> {
    const type = detectFileType(buffer);
    if (!type) throw ApiError.badRequest('Only PDF, PNG, JPEG and WebP files are allowed.');
    if (buffer.length > MAX_UPLOAD_BYTES) throw ApiError.badRequest('Files must be 20 MB or smaller.');
    await mkdir(UPLOAD_DIR, { recursive: true });
    const fileName = `${Date.now().toString(36)}-${randomBytes(12).toString('hex')}.${type.ext}`;
    await writeFile(path.join(UPLOAD_DIR, fileName), buffer, { flag: 'wx' });
    const safeName = originalName.replace(/[^\w.\- ]+/g, '_').slice(0, 200) || `file.${type.ext}`;
    return { url: `/uploads/${fileName}`, name: safeName, size: buffer.length, mime: type.mime };
  }
}

export const storage: Storage = new LocalStorage();
