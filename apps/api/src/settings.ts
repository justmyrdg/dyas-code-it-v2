import { prisma } from './prisma.js';

/** The platform settings row is a singleton — read-or-create it rather than assuming it exists. */
export function getPlatformSettings() {
  return prisma.platformSettings.upsert({
    where: { id: 'singleton' },
    update: {},
    create: { id: 'singleton' },
  });
}
