import crypto from 'crypto';

function getHmacSalt(): string {
  const salt = (process.env.SERVER_SECRET_SALT || '').trim();
  if (!salt) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SERVER_SECRET_SALT environment variable is required in production.');
    }
    return 'local-development-only-hmac-salt-change-in-env';
  }
  return salt;
}

export function generateHMAC(studentId: string, courseId: string): string {
  const data = `${studentId}:${courseId}`;
  return crypto.createHmac('sha256', getHmacSalt()).update(data).digest('hex');
}

export function verifyHMAC(studentId: string, courseId: string, hash: string): boolean {
  if (!/^[a-fA-F0-9]+$/.test(hash)) {
    return false;
  }
  const expectedHash = generateHMAC(studentId, courseId);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  const actualBuf = Buffer.from(hash, 'hex');
  if (expectedBuf.length === 0 || expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}
