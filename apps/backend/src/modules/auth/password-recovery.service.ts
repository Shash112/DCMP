import { createHash, randomBytes } from 'crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthAuditService } from './audit/auth-audit.service';
import { AuthErrors } from './errors/auth.errors';
import {
  RESET_PASSWORD_MIN_LENGTH,
  assertPasswordPolicy,
  hashPassword,
} from './crypto/password-hasher';
import { resolvePasswordRecoveryPepper } from './crypto/password-recovery-pepper';
import {
  PASSWORD_RECOVERY_NOTIFIER,
  PasswordRecoveryNotifier,
} from './notifications/password-recovery.notifier';
import { AUTH_STORE, AuthStore } from './persistence/auth-store.port';
import { AuthRateLimitService } from './rate-limit/auth-rate-limit.service';

const GENERIC_FORGOT_MESSAGE =
  'If an account matches, password recovery instructions have been sent.';

const GENERIC_RESET_SUCCESS = { reset: true as const };

export interface ForgotPasswordAbuseContext {
  /** Client IP or other abuse identifier (never used as tenant authorization). */
  clientKey: string;
}

@Injectable()
export class PasswordRecoveryService {
  private readonly recoveryPepper: string;
  private readonly tokenTtlSeconds: number;

  constructor(
    @Inject(AUTH_STORE) private readonly store: AuthStore,
    private readonly rateLimit: AuthRateLimitService,
    private readonly audit: AuthAuditService,
    @Inject(PASSWORD_RECOVERY_NOTIFIER) private readonly notifier: PasswordRecoveryNotifier,
    @Optional() private readonly config?: ConfigService,
  ) {
    this.recoveryPepper = resolvePasswordRecoveryPepper({
      env: process.env,
      configPepper: this.config?.get<string>('auth.passwordRecoveryPepper'),
    });
    this.tokenTtlSeconds = parseInt(
      process.env.DCMP_PASSWORD_RECOVERY_TTL_SEC ||
        String(this.config?.get<number>('auth.passwordRecoveryTtlSec') || 3600),
      10,
    );
  }

  /**
   * Always returns the same public payload. Never returns the recovery token.
   * organizationId is an optional lookup hint only — never an authorization grant.
   */
  async forgotPassword(
    dto: { email: string; organizationId?: string },
    abuse: ForgotPasswordAbuseContext,
  ): Promise<{ message: string }> {
    await this.rateLimit.consume('forgot_ip', abuse.clientKey || 'unknown');
    const identityKey = `${(dto.email || '').toLowerCase()}:${dto.organizationId || '*'}`;
    await this.rateLimit.consume('forgot_identity', identityKey);

    const lookup = await this.store.findUserForLogin(dto.email, dto.organizationId);
    // Ambiguous multi-org email without org hint: no issuance (anti-enumeration).
    if (lookup.status === 'found' && lookup.user.isActive) {
      const user = lookup.user;
      // Client-supplied organizationId cannot target a different tenant than the match.
      if (dto.organizationId && dto.organizationId !== user.organizationId) {
        this.audit.record({
          category: 'AUTH_FAILURE',
          severity: 'MEDIUM',
          detail: 'password_recovery_tenant_hint_mismatch',
        });
      } else {
        const rawToken = randomBytes(32).toString('base64url');
        const tokenHash = this.hashRecoveryToken(rawToken);
        const expiresAt = new Date(Date.now() + this.tokenTtlSeconds * 1000);
        await this.store.createPasswordRecoveryToken({
          organizationId: user.organizationId,
          userId: user.id,
          tokenHash,
          expiresAt,
        });
        const delivery = await this.notifier.sendPasswordRecovery({
          email: user.email,
          organizationId: user.organizationId,
          userId: user.id,
          recoveryToken: rawToken,
          expiresAt,
        });
        this.audit.record({
          category: 'AUTH_SUCCESS',
          severity: 'LOW',
          organizationId: user.organizationId,
          actorId: user.id,
          detail: delivery.delivered
            ? 'password_recovery_issued_notified'
            : `password_recovery_issued_undelivered:${delivery.reason || delivery.channel}`,
        });
      }
    } else {
      this.audit.record({
        category: 'AUTH_FAILURE',
        severity: 'LOW',
        detail:
          lookup.status === 'ambiguous'
            ? 'password_recovery_ambiguous_no_issue'
            : 'password_recovery_unknown_identity',
      });
    }

    return { message: GENERIC_FORGOT_MESSAGE };
  }

  async resetPassword(
    dto: { token: string; newPassword: string },
    abuse: ForgotPasswordAbuseContext,
  ): Promise<{ reset: true }> {
    await this.rateLimit.consume('reset_ip', abuse.clientKey || 'unknown');

    try {
      assertPasswordPolicy(dto.newPassword, RESET_PASSWORD_MIN_LENGTH);
    } catch {
      throw AuthErrors.passwordPolicy(
        `Password must be at least ${RESET_PASSWORD_MIN_LENGTH} characters`,
      );
    }

    if (!dto.token || typeof dto.token !== 'string' || dto.token.length < 16) {
      await this.rateLimit.consume('reset_token', 'malformed');
      throw AuthErrors.passwordResetInvalid();
    }

    const tokenHash = this.hashRecoveryToken(dto.token);
    await this.rateLimit.consume('reset_token', tokenHash.slice(0, 16));

    const newPasswordHash = hashPassword(dto.newPassword);
    const result = await this.store.consumePasswordRecoveryAndReset({
      tokenHash,
      newPasswordHash,
    });

    if (result !== 'OK') {
      this.audit.record({
        category: 'AUTH_FAILURE',
        severity: 'MEDIUM',
        detail: `password_reset_${result.toLowerCase()}`,
      });
      throw AuthErrors.passwordResetInvalid();
    }

    this.audit.record({
      category: 'SESSION_REVOCATION',
      severity: 'HIGH',
      detail: 'password_reset_success_sessions_revoked',
    });

    return GENERIC_RESET_SUCCESS;
  }

  private hashRecoveryToken(raw: string): string {
    return createHash('sha256')
      .update(`${this.recoveryPepper}:${raw}`, 'utf8')
      .digest('hex');
  }
}
