import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.test') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

process.env.NODE_ENV = 'test';
if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}
process.env.STORAGE_PROVIDER = 'local';
process.env.LOCAL_STORAGE_DIR = './storage_private_test';
process.env.CSRF_SECRET = 'test-csrf-secret-key-for-vitest-integration-suite';
process.env.LOGIN_RATE_LIMIT_MAX = '500';
process.env.API_RATE_LIMIT_MAX = '2000';
