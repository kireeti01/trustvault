import path from 'node:path';
import { BadRequestError } from './errors.js';

export interface AllowedFileRule {
  canonicalMime: string;
  acceptedMimes: string[];
  extensions: string[];
}

export const ALLOWED_FILE_RULES: AllowedFileRule[] = [
  {
    canonicalMime: 'application/pdf',
    acceptedMimes: ['application/pdf'],
    extensions: ['.pdf'],
  },
  {
    canonicalMime: 'application/msword',
    acceptedMimes: ['application/msword'],
    extensions: ['.doc'],
  },
  {
    canonicalMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    acceptedMimes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/zip',
    ],
    extensions: ['.docx'],
  },
  {
    canonicalMime: 'text/plain',
    acceptedMimes: ['text/plain'],
    extensions: ['.txt'],
  },
  {
    canonicalMime: 'image/png',
    acceptedMimes: ['image/png'],
    extensions: ['.png'],
  },
  {
    canonicalMime: 'image/jpeg',
    acceptedMimes: ['image/jpeg', 'image/jpg', 'image/pjpeg'],
    extensions: ['.jpg', '.jpeg'],
  },
];

export function sanitizeFilename(rawName: string): string {
  // Strip any directory segments, null bytes, and control characters
  const base = path.basename(rawName.replace(/\0/g, '').trim());
  const cleaned = base.replace(/[^\w.\- ()\[\]]+/g, '_').replace(/\.{2,}/g, '.');
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return 'document';
  }
  return cleaned.slice(0, 200);
}

function matchesMagicBytes(ext: string, buffer: Buffer): boolean {
  if (buffer.length === 0) return false;

  switch (ext) {
    case '.pdf': {
      // %PDF-
      return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    }
    case '.png': {
      // 89 50 4E 47 0D 0A 1A 0A
      const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      return buffer.length >= 8 && buffer.subarray(0, 8).equals(sig);
    }
    case '.jpg':
    case '.jpeg': {
      // FF D8 FF
      return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    case '.doc': {
      // OLE Compound File D0 CF 11 E0 A1 B1 1A E1
      const sig = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
      return buffer.length >= 8 && buffer.subarray(0, 8).equals(sig);
    }
    case '.docx': {
      // ZIP local file header PK\x03\x04
      return (
        buffer.length >= 4 &&
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        buffer[2] === 0x03 &&
        buffer[3] === 0x04
      );
    }
    case '.txt': {
      // Reject binary files containing NUL bytes; require valid UTF-8 text
      const sample = buffer.subarray(0, Math.min(buffer.length, 8192));
      if (sample.includes(0x00)) return false;
      const decoded = sample.toString('utf8');
      // Check for replacement characters indicating invalid UTF-8 binary bytes
      if (decoded.includes('\uFFFD')) return false;
      return true;
    }
    default:
      return false;
  }
}

export interface ValidatedUploadFile {
  sanitizedFilename: string;
  extension: string;
  canonicalMimeType: string;
}

export function validateUploadedFile(
  originalName: string,
  declaredMimeType: string,
  buffer: Buffer,
  maxBytes: number
): ValidatedUploadFile {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestError('Uploaded file cannot be empty', undefined, 'EMPTY_FILE');
  }
  if (buffer.length > maxBytes) {
    throw new BadRequestError(
      `File exceeds maximum allowed size of ${Math.floor(maxBytes / (1024 * 1024))} MB`,
      undefined,
      'FILE_TOO_LARGE'
    );
  }

  const sanitizedFilename = sanitizeFilename(originalName);
  const ext = path.extname(sanitizedFilename).toLowerCase();

  const rule = ALLOWED_FILE_RULES.find((r) => r.extensions.includes(ext));
  if (!rule) {
    throw new BadRequestError(
      'Unsupported file extension. Allowed: PDF, DOC, DOCX, TXT, PNG, JPG',
      undefined,
      'INVALID_FILE_TYPE'
    );
  }

  const normalizedMime = declaredMimeType.toLowerCase().split(';')[0].trim();
  if (!rule.acceptedMimes.includes(normalizedMime)) {
    throw new BadRequestError(
      'File MIME type does not match the allowed type for this extension',
      undefined,
      'MIME_MISMATCH'
    );
  }

  if (!matchesMagicBytes(ext, buffer)) {
    throw new BadRequestError(
      'File contents do not match the declared file format',
      undefined,
      'INVALID_FILE_SIGNATURE'
    );
  }

  return {
    sanitizedFilename,
    extension: ext,
    canonicalMimeType: rule.canonicalMime,
  };
}
