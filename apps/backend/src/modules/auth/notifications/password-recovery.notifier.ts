export const PASSWORD_RECOVERY_NOTIFIER = Symbol('PASSWORD_RECOVERY_NOTIFIER');

export interface PasswordRecoveryNotificationRequest {
  email: string;
  organizationId: string;
  userId: string;
  /** Opaque recovery token — must never be logged by adapters. */
  recoveryToken: string;
  expiresAt: Date;
}

export interface PasswordRecoveryNotificationResult {
  /** True only when a real delivery channel accepted the message. */
  delivered: boolean;
  channel: 'none' | 'test_capture' | 'email';
  reason?: string;
}

/**
 * Delivery boundary for password-recovery messages.
 * Production must not claim delivery when no provider is configured.
 */
export interface PasswordRecoveryNotifier {
  sendPasswordRecovery(
    request: PasswordRecoveryNotificationRequest,
  ): Promise<PasswordRecoveryNotificationResult>;
}

/**
 * Default adapter when no email provider is configured.
 * Does not deliver; does not log the token.
 */
export class NoopPasswordRecoveryNotifier implements PasswordRecoveryNotifier {
  async sendPasswordRecovery(
    _request: PasswordRecoveryNotificationRequest,
  ): Promise<PasswordRecoveryNotificationResult> {
    return {
      delivered: false,
      channel: 'none',
      reason: 'no_email_provider_configured',
    };
  }
}

/**
 * TEST-ONLY capture adapter. Constructor refuses any NODE_ENV other than `test`.
 * Holds the latest token in-memory for assertions; never logs it.
 */
export class TestCapturePasswordRecoveryNotifier implements PasswordRecoveryNotifier {
  readonly deliveries: Array<{
    email: string;
    organizationId: string;
    userId: string;
    recoveryToken: string;
    expiresAt: Date;
  }> = [];

  constructor() {
    if (process.env.NODE_ENV !== 'test') {
      throw new Error('TestCapturePasswordRecoveryNotifier is forbidden outside NODE_ENV=test');
    }
  }

  async sendPasswordRecovery(
    request: PasswordRecoveryNotificationRequest,
  ): Promise<PasswordRecoveryNotificationResult> {
    this.deliveries.push({
      email: request.email,
      organizationId: request.organizationId,
      userId: request.userId,
      recoveryToken: request.recoveryToken,
      expiresAt: request.expiresAt,
    });
    return { delivered: true, channel: 'test_capture' };
  }

  lastToken(): string | undefined {
    return this.deliveries[this.deliveries.length - 1]?.recoveryToken;
  }

  clear(): void {
    this.deliveries.length = 0;
  }
}

/**
 * Resolve notifier for the current process.
 *
 * Hard rule: test capture is permitted **only** when `NODE_ENV === 'test'`.
 * `DCMP_PASSWORD_RECOVERY_NOTIFIER=test_capture` cannot override that gate.
 * Development / staging / production / undefined / unknown → noop (or throw if
 * someone constructs TestCapture directly outside test).
 */
export function resolvePasswordRecoveryNotifier(
  env: NodeJS.ProcessEnv = process.env,
): PasswordRecoveryNotifier {
  const nodeEnv = env.NODE_ENV;
  const driver = (env.DCMP_PASSWORD_RECOVERY_NOTIFIER || '').toLowerCase();

  if (nodeEnv === 'test') {
    // Explicit noop opt-out for tests that assert undelivered behavior.
    if (driver === 'noop') {
      return new NoopPasswordRecoveryNotifier();
    }
    return new TestCapturePasswordRecoveryNotifier();
  }

  // Any non-test environment: ignore test_capture driver entirely.
  if (driver === 'test_capture') {
    // Fail closed rather than silently enabling capture.
    throw new Error(
      'DCMP_PASSWORD_RECOVERY_NOTIFIER=test_capture is forbidden when NODE_ENV is not test',
    );
  }

  return new NoopPasswordRecoveryNotifier();
}
