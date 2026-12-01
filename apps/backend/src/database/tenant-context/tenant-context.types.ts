/**
 * Trusted tenant identity for Prisma RLS GUC setup.
 *
 * MUST NOT be constructed from client headers (X-Organization-Id, X-Tenant-Slug),
 * query/body organization IDs, or unverified hostnames.
 *
 * Production path: derive from VerifiedAuthContext after authentication + membership checks.
 * Test path: source === 'test_harness' only inside automated tests.
 */
export type TrustedTenantSource = 'verified_auth' | 'test_harness';

export interface TrustedTenantContext {
  organizationId: string;
  source: TrustedTenantSource;
  /** Optional authenticated user id for audit correlation (not used for RLS GUC). */
  userId?: string;
}

export const ORGANIZATION_ID_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertTrustedTenantContext(ctx: TrustedTenantContext): void {
  if (!ctx || typeof ctx !== 'object') {
    throw new Error('TrustedTenantContext is required');
  }
  if (ctx.source !== 'verified_auth' && ctx.source !== 'test_harness') {
    throw new Error(
      `Untrusted tenant context source: ${String((ctx as { source?: string }).source)}`,
    );
  }
  if (!ctx.organizationId || typeof ctx.organizationId !== 'string') {
    throw new Error('TrustedTenantContext.organizationId is required');
  }
  if (!ORGANIZATION_ID_UUID_RE.test(ctx.organizationId)) {
    throw new Error('TrustedTenantContext.organizationId must be a UUID');
  }
}
