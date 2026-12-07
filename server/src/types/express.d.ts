import { Role } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        fullName: string;
        email: string;
        role: Role;
        createdAt: Date;
      };
      session?: {
        id: string;
        expiresAt: Date;
        createdAt: Date;
      };
    }
  }
}

export {};
