/**
 * Password-recovery token pepper resolution (C1.1).
 *
 * Policy:
 * - Explicit `DCMP_PASSWORD_RECOVERY_PEPPER` (or injected config value) always wins.
 * - Never fall back to JWT refresh secrets (separate secret domain).
 * - Never use the literal `dev` pepper outside `test` / `development`.
 * - `production`, `staging`, undefined, and unknown NODE_ENV values fail closed
 *   when no explicit pepper is configured.
 *
 * Callers must never log the returned pepper.
 */

export class PasswordRecoveryPepperError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PasswordRecoveryPepperError';
  }
}

/** Distinct from refresh-token material; test-only default. */
export const TEST_PASSWORD_RECOVERY_PEPPER = 'dcmp-test-only-password-recovery-pepper';

/** Distinct local-dev default; never used when NODE_ENV is production/staging/unknown. */
export const DEVELOPMENT_PASSWORD_RECOVERY_PEPPER =
  'dcmp-local-dev-password-recovery-pepper-not-for-prod';

export function resolvePasswordRecoveryPepper(input: {
  env?: NodeJS.ProcessEnv;
  configPepper?: string | null;
}): string {
  const env = input.env ?? process.env;
  const explicit =
    (env.DCMP_PASSWORD_RECOVERY_PEPPER && env.DCMP_PASSWORD_RECOVERY_PEPPER.trim()) ||
    (input.configPepper && String(input.configPepper).trim()) ||
    '';

  if (explicit) {
    return explicit;
  }

  const nodeEnv = env.NODE_ENV;

  if (nodeEnv === 'test') {
    return TEST_PASSWORD_RECOVERY_PEPPER;
  }

  if (nodeEnv === 'development') {
    return DEVELOPMENT_PASSWORD_RECOVERY_PEPPER;
  }

  throw new PasswordRecoveryPepperError(
    'DCMP_PASSWORD_RECOVERY_PEPPER is required when NODE_ENV is not test or development',
  );
}
