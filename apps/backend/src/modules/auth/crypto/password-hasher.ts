import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

/** Existing DCMP password format: scrypt$<saltHex>$<hashHex> */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [algo, salt, hash] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const next = scryptSync(password, salt, 32).toString('hex');
  try {
    return timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(next, 'hex'));
  } catch {
    return false;
  }
}

/** OpenAPI ResetPasswordRequest minLength: 12 (stricter than login min 8). */
export const RESET_PASSWORD_MIN_LENGTH = 12;

export function assertPasswordPolicy(
  password: string,
  minLength = RESET_PASSWORD_MIN_LENGTH,
): void {
  if (typeof password !== 'string' || password.length < minLength) {
    throw new Error(`PASSWORD_TOO_SHORT:${minLength}`);
  }
}
