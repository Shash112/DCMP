import type { VerifiedAuthContext } from '../../common/middleware/tenant.middleware';
import type { TenantClaimAnnotation } from '../../common/middleware/tenant.middleware';
import {
  assertTrustedTenantContext,
  ORGANIZATION_ID_UUID_RE,
  type TrustedTenantContext,
} from './tenant-context.types';

/**
 * Map authenticated server-side context to TrustedTenantContext for Prisma RLS.
 *
 * Organization identity comes ONLY from VerifiedAuthContext (DPoP-bound AT +
 * session check). Client tenantClaim headers/slugs are ignored for authorization.
 *
 * Current auth model: users are bound to a single organizationId on the session/
 * access token. There is no separate multi-org membership switcher API yet.
 * Session.organizationId === token.orgId is enforced in AuthService.authorizeProtectedResource.
 */
export function trustedTenantFromVerifiedAuth(
  verified: VerifiedAuthContext | undefined | null,
  opts?: {
    /** Present only to assert spoof attempts cannot override verified org. */
    tenantClaim?: TenantClaimAnnotation;
    /** Rejected if present — never trust body/query org overrides. */
    requestedOrganizationId?: string;
  },
): TrustedTenantContext {
  if (!verified) {
    throw new Error('VerifiedAuthContext is required to build TrustedTenantContext');
  }
  if (verified.source !== 'access_token' && verified.source !== 'session' && verified.source !== 'login') {
    throw new Error(`Unsupported VerifiedAuthContext.source: ${String(verified.source)}`);
  }
  if (!verified.organizationId || !ORGANIZATION_ID_UUID_RE.test(verified.organizationId)) {
    throw new Error('VerifiedAuthContext.organizationId must be a UUID');
  }
  if (!verified.userId) {
    throw new Error('VerifiedAuthContext.userId is required');
  }

  // Spoof detection: client claims may exist for logging but must not change tenant.
  const claimed = opts?.tenantClaim?.claimedOrganizationId;
  if (claimed && claimed !== verified.organizationId) {
    // Fail closed — do not silently ignore a conflicting claim when mapping to trusted context.
    throw new Error(
      'Client-claimed organization does not match verified authentication organization',
    );
  }
  if (
    opts?.requestedOrganizationId &&
    opts.requestedOrganizationId !== verified.organizationId
  ) {
    throw new Error(
      'Requested organization does not match verified authentication organization',
    );
  }

  const ctx: TrustedTenantContext = {
    organizationId: verified.organizationId,
    userId: verified.userId,
    source: 'verified_auth',
  };
  assertTrustedTenantContext(ctx);
  return ctx;
}

/**
 * Test-only trusted context. Forbidden unless NODE_ENV=test.
 * Never construct from HTTP request data in production paths.
 * No environment-variable override is permitted.
 */
export function trustedTenantFromTestHarness(input: {
  organizationId: string;
  userId?: string;
}): TrustedTenantContext {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('test_harness TrustedTenantContext is forbidden outside NODE_ENV=test');
  }
  const ctx: TrustedTenantContext = {
    organizationId: input.organizationId,
    userId: input.userId,
    source: 'test_harness',
  };
  assertTrustedTenantContext(ctx);
  return ctx;
}
