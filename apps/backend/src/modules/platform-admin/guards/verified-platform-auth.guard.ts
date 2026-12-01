import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { TenantRequest } from '../../../common/middleware/tenant.middleware';
import type { RequestWithPlatformAuth } from '../platform-permission-metadata.types';
import { assertVerifiedPlatformAuth } from '../assert-verified-platform-auth';

type GuardRequest = TenantRequest & RequestWithPlatformAuth;

/**
 * C2.2-S5-C — Authentication-only platform principal check.
 *
 * Validates an already-established `req.verifiedPlatformAuth`.
 * Does not mint principals, read client headers, or map customer verifiedAuth.
 * Production platform login remains fail-closed (D-C22-S5-01 Option B):
 * nothing in production sets verifiedPlatformAuth, so requests deny with 401.
 *
 * Not APP_GUARD. Pair with `@UseGuards(VerifiedPlatformAuthGuard)` on platform routes.
 */
@Injectable()
export class VerifiedPlatformAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<GuardRequest>();
    assertVerifiedPlatformAuth(req.verifiedPlatformAuth);
    return true;
  }
}
