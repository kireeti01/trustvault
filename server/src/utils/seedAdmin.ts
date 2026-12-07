import { Role } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { hashPassword } from './crypto.js';

async function seedAdmin() {
  const email = (process.env.ADMIN_SEED_EMAIL || 'admin@trustvault.local').trim().toLowerCase();
  const fullName = (process.env.ADMIN_SEED_NAME || 'Security Administrator').trim();
  const password = process.env.ADMIN_SEED_PASSWORD;

  if (!password || password.length < 10) {
    throw new Error('ADMIN_SEED_PASSWORD must be set (minimum 10 characters) to seed an admin user');
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  const passwordHash = await hashPassword(password);

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { role: Role.ADMIN, passwordHash, fullName },
    });
    console.log(`[TrustVault] Updated existing admin account: ${email}`);
  } else {
    await prisma.user.create({
      data: {
        email,
        fullName,
        passwordHash,
        role: Role.ADMIN,
      },
    });
    console.log(`[TrustVault] Created admin account: ${email}`);
  }
}

seedAdmin()
  .catch((err) => {
    console.error('[TrustVault] Admin seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
