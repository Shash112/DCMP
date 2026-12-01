/**
 * C2.2-S5-B — Platform permission metadata contracts.
 * Separate from customer `dcmp:require_permissions`.
 */

import type { PermissionEvaluationMode } from '../../common/authorization/permission-metadata.types';

export const REQUIRE_PLATFORM_PERMISSIONS_KEY = 'dcmp:require_platform_permissions';

export type { PermissionEvaluationMode };

export interface RequirePlatformPermissionsMetadata {
  /** Explicit evaluation mode — required; never inferred. */
  mode: PermissionEvaluationMode;
  /** Platform permission keys only (PLATFORM_PERMISSION_KEYS). */
  permissions: readonly string[];
}

/** C2.2-S5 — Platform principal (test_harness only in S5-B; production authn fail-closed). */
export type VerifiedPlatformAuthSource = 'test_harness';

export interface VerifiedPlatformAuthContext {
  adminId: string;
  source: VerifiedPlatformAuthSource;
}

export const EFFECTIVE_PLATFORM_PERMISSIONS_REQ_KEY =
  'dcmpEffectivePlatformPermissions' as const;

export type RequestWithPlatformAuth = {
  verifiedPlatformAuth?: VerifiedPlatformAuthContext;
  [EFFECTIVE_PLATFORM_PERMISSIONS_REQ_KEY]?: string[];
};
