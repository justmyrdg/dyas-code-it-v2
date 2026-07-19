import nodemailer from 'nodemailer';
import { env } from './env.js';

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransporter() {
  if (!env.smtp.host) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  }
  return transporter;
}

/**
 * Sends an email, or — when SMTP isn't configured (the local-dev default) — logs it to the
 * console instead of throwing. Mirrors this app's other dev-safe defaults (DEV_LOGIN, SQLite
 * fallback): local development never requires real provider credentials.
 */
export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const t = getTransporter();
  if (!t) {
    console.log(`[mailer] SMTP not configured — would send to ${to}:\nSubject: ${subject}\n\n${text}\n`);
    return;
  }
  await t.sendMail({ from: env.smtp.from, to, subject, text });
}
