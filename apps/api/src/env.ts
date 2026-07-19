import { loadEnvFile } from 'node:process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Loaded explicitly (not left to Prisma's incidental .env auto-loading) so every var below
// — not just DATABASE_URL — is actually populated before this module reads process.env.
const envFilePath = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
if (existsSync(envFilePath)) {
  loadEnvFile(envFilePath);
}

const e = process.env;

export const env = {
  port: Number(e.PORT ?? 3000),
  webOrigin: e.WEB_ORIGIN ?? 'http://localhost:4200',
  /** The separate marketing frontend (landing/about/docs/etc.) — needs its own CORS allowance. */
  marketingOrigin: e.MARKETING_ORIGIN ?? 'http://localhost:4300',
  apiBaseUrl: e.API_BASE_URL ?? 'http://localhost:3000',
  jwtSecret: e.JWT_SECRET ?? 'dev-secret-change-me',
  github: {
    clientId: e.GITHUB_CLIENT_ID ?? '',
    clientSecret: e.GITHUB_CLIENT_SECRET ?? '',
  },
  google: {
    clientId: e.GOOGLE_CLIENT_ID ?? '',
    clientSecret: e.GOOGLE_CLIENT_SECRET ?? '',
  },
  stripe: {
    secretKey: e.STRIPE_SECRET_KEY ?? '',
    webhookSecret: e.STRIPE_WEBHOOK_SECRET ?? '',
    premiumPriceId: e.STRIPE_PREMIUM_PRICE_ID ?? '',
    /** Monthly price (USD) for the premium teacher tier, used to compute admin dashboard MRR */
    premiumPriceUsd: Number(e.PREMIUM_PRICE_USD ?? 29),
  },
  anthropicApiKey: e.ANTHROPIC_API_KEY ?? '',
  /** Dev login enabled when true (default in non-production) */
  devLogin: (e.DEV_LOGIN ?? (e.NODE_ENV === 'production' ? 'false' : 'true')) === 'true',
  smtp: {
    host: e.SMTP_HOST ?? '',
    port: Number(e.SMTP_PORT ?? 587),
    user: e.SMTP_USER ?? '',
    pass: e.SMTP_PASS ?? '',
    from: e.SMTP_FROM ?? 'DyasCodeIT <no-reply@dyascodeit.local>',
  },
  /** Controls what renders at "/" for logged-out visitors — unrelated to PlatformSettings.maintenanceMode. */
  landingMode: (e.LANDING_MODE ?? 'enabled') as 'enabled' | 'maintenance' | 'coming_soon',
};
