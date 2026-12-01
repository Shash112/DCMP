import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { TenantRequest, VerifiedAuthContext } from '../middleware/tenant.middleware';
import { trustedTenantFromVerifiedAuth } from '../../database/tenant-context/trusted-tenant-from-auth';
import type { TrustedTenantContext } from '../../database/tenant-context/tenant-context.types';

/** Returns VerifiedAuthContext set by DpopBoundAuthGuard (or undefined). */
export const VerifiedAuth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): VerifiedAuthContext | undefined => {
    const request = ctx.switchToHttp().getRequest<TenantRequest>();
    return request.verifiedAuth;
  },
);

/**
 * Builds TrustedTenantContext from verified auth only.
 * Ignores X-Organization-Id / X-Tenant-Slug for authorization; conflicting claims fail closed.
 */
export const TrustedTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TrustedTenantContext => {
    const request = ctx.switchToHttp().getRequest<TenantRequest>();
    return trustedTenantFromVerifiedAuth(request.verifiedAuth, {
      tenantClaim: request.tenantClaim,
    });
  },
);
