import { createHmac, timingSafeEqual } from 'node:crypto';
import QRCode from 'qrcode';
import { env } from './env.js';

/** HMAC-SHA256 over the certificate's immutable fields — tamper-evident, not just base64. */
export function signCertificate(studentId: string, classId: string, code: string, issuedAt: Date): string {
  return createHmac('sha256', env.jwtSecret)
    .update(`${studentId}:${classId}:${code}:${issuedAt.toISOString()}`)
    .digest('hex');
}

export function verifyCertificateSignature(
  studentId: string,
  classId: string,
  code: string,
  issuedAt: Date,
  hash: string,
): boolean {
  const expected = signCertificate(studentId, classId, code, issuedAt);
  const a = Buffer.from(expected);
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function certificateVerifyUrl(code: string): string {
  return `${env.webOrigin}/verify/${code}`;
}

/** PNG data URL for the certificate's verification QR code. */
export function certificateQrDataUrl(code: string): Promise<string> {
  return QRCode.toDataURL(certificateVerifyUrl(code), { margin: 1, width: 256 });
}
