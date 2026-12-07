import multer from 'multer';
import { getEnv } from '../config/env.js';

export function createUploadMiddleware() {
  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: getEnv().MAX_FILE_SIZE_BYTES,
      files: 1,
    },
  });
}
