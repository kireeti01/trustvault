import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env.js';
import { AppError, NotFoundError } from '../utils/errors.js';

export interface StorageProvider {
  uploadObject(storageKey: string, data: Buffer, mimeType: string): Promise<void>;
  downloadObject(storageKey: string): Promise<Buffer>;
  deleteObject(storageKey: string): Promise<void>;
}

class LocalPrivateStorageProvider implements StorageProvider {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(process.cwd(), baseDir);
  }

  private resolveSafePath(storageKey: string): string {
    const normalizedKey = storageKey.replace(/^\/+/, '');
    const targetPath = path.resolve(this.baseDir, normalizedKey);
    const relative = path.relative(this.baseDir, targetPath);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new AppError(400, 'INVALID_STORAGE_KEY', 'Invalid storage key path');
    }
    return targetPath;
  }

  async uploadObject(storageKey: string, data: Buffer): Promise<void> {
    const target = this.resolveSafePath(storageKey);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, data, { mode: 0o600 });
  }

  async downloadObject(storageKey: string): Promise<Buffer> {
    const target = this.resolveSafePath(storageKey);
    try {
      return await fs.readFile(target);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new NotFoundError('Stored document payload not found');
      }
      throw err;
    }
  }

  async deleteObject(storageKey: string): Promise<void> {
    const target = this.resolveSafePath(storageKey);
    try {
      await fs.unlink(target);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw err;
      }
    }
  }
}

class SupabasePrivateStorageProvider implements StorageProvider {
  private readonly client: SupabaseClient;
  private readonly bucket: string;

  constructor(url: string, serviceRoleKey: string, bucket: string) {
    this.client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    this.bucket = bucket;
  }

  async uploadObject(storageKey: string, data: Buffer, mimeType: string): Promise<void> {
    const { error } = await this.client.storage.from(this.bucket).upload(storageKey, data, {
      contentType: mimeType,
      upsert: false,
    });
    if (error) {
      throw new AppError(502, 'STORAGE_UPLOAD_FAILED', 'Failed to store document securely');
    }
  }

  async downloadObject(storageKey: string): Promise<Buffer> {
    const { data, error } = await this.client.storage.from(this.bucket).download(storageKey);
    if (error || !data) {
      throw new NotFoundError('Stored document payload not found');
    }
    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async deleteObject(storageKey: string): Promise<void> {
    const { error } = await this.client.storage.from(this.bucket).remove([storageKey]);
    if (error) {
      throw new AppError(502, 'STORAGE_DELETE_FAILED', 'Failed to remove document from storage');
    }
  }
}

let cachedProvider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (cachedProvider) return cachedProvider;

  const env = getEnv();
  if (env.STORAGE_PROVIDER === 'supabase') {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Supabase credentials missing for STORAGE_PROVIDER=supabase');
    }
    cachedProvider = new SupabasePrivateStorageProvider(
      env.SUPABASE_URL,
      env.SUPABASE_SERVICE_ROLE_KEY,
      env.SUPABASE_STORAGE_BUCKET
    );
  } else {
    cachedProvider = new LocalPrivateStorageProvider(env.LOCAL_STORAGE_DIR);
  }

  return cachedProvider;
}

export function generateUnpredictableStorageKey(extension: string): string {
  const cleanExt = extension.startsWith('.') ? extension.toLowerCase() : `.${extension.toLowerCase()}`;
  return `vault/${crypto.randomUUID()}/${crypto.randomBytes(16).toString('hex')}${cleanExt}`;
}

export function resetStorageProviderForTest(): void {
  cachedProvider = null;
}
