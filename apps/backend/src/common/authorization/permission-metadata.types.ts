/**
 * C2.2-S2 — Permission metadata contracts (D-C22-01 / D-C22-02).
 */

export const REQUIRE_PERMISSIONS_KEY = 'dcmp:require_permissions';
export const IS_PUBLIC_KEY = 'dcmp:is_public';

export type PermissionEvaluationMode = 'allOf' | 'anyOf';

export interface RequirePermissionsMetadata {
  /** Explicit evaluation mode — required; never inferred. */
  mode: PermissionEvaluationMode;
  /** Customer permission keys only (catalogue-validated). */
  permissions: readonly string[];
}

export const EFFECTIVE_CUSTOMER_PERMISSIONS_REQ_KEY =
  'dcmpEffectiveCustomerPermissions' as const;

export type TenantRequestWithEffectivePermissions = {
  [EFFECTIVE_CUSTOMER_PERMISSIONS_REQ_KEY]?: string[];
};
