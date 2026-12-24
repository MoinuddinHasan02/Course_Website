import { SignJWT, jwtVerify } from 'jose';

const JWT_ISSUER = 'aejaz-training';

function getJwtSecretKey(): Uint8Array {
  const secret = (process.env.SERVER_SECRET_SALT || '').trim();
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SERVER_SECRET_SALT environment variable is required in production.');
    }
    return new TextEncoder().encode('local-development-only-jwt-secret-change-in-env');
  }
  return new TextEncoder().encode(secret);
}

export type Role = 'ADMIN' | 'STUDENT';

export interface SessionPayload {
  userId: string;
  email: string;
  name?: string | null;
  role: Role;
  expires: string;
}

export async function encrypt(payload: Record<string, unknown>) {
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(JWT_ISSUER)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getJwtSecretKey());
}

export async function decrypt(input: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(input, getJwtSecretKey(), {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
    });
    if (!payload.userId || !payload.email || !payload.role) {
      return null;
    }
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}
