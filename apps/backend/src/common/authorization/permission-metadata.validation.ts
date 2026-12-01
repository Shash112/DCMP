import { CUSTOMER_PERMISSION_KEYS } from '@dcmp/shared-types';
import type {
  PermissionEvaluationMode,
  RequirePermissionsMetadata,
} from './permission-metadata.types';

const CUSTOMER_KEY_SET = new Set<string>(CUSTOMER_PERMISSION_KEYS as readonly string[]);

export type PermissionMetadataValidationErrorCode =
  | 'MISSING_METADATA'
  | 'MALFORMED_METADATA'
  | 'MISSING_MODE'
  | 'UNKNOWN_MODE'
  | 'EMPTY_PERMISSIONS'
  | 'DUPLICATE_PERMISSION'
  | 'UNKNOWN_PERMISSION'
  | 'PLATFORM_PERMISSION';

export class PermissionMetadataValidationError extends Error {
  constructor(
    readonly code: PermissionMetadataValidationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'PermissionMetadataValidationError';
  }
}

export function isPermissionEvaluationMode(value: unknown): value is PermissionEvaluationMode {
  return value === 'allOf' || value === 'anyOf';
}

/**
 * Validate and normalize RequirePermissions metadata.
 * Fail closed on empty, duplicate, unknown, or platform-namespace keys.
 */
export function assertValidRequirePermissionsMetadata(
  raw: unknown,
): RequirePermissionsMetadata {
  if (raw == null) {
    throw new PermissionMetadataValidationError(
      'MISSING_METADATA',
      'Permission metadata is required',
    );
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PermissionMetadataValidationError(
      'MALFORMED_METADATA',
      'Permission metadata must be an object',
    );
  }

  const obj = raw as Record<string, unknown>;
  if (!('mode' in obj) || obj.mode == null || obj.mode === '') {
    throw new PermissionMetadataValidationError(
      'MISSING_MODE',
      'Permission evaluation mode must be explicit (allOf | anyOf)',
    );
  }
  if (!isPermissionEvaluationMode(obj.mode)) {
    throw new PermissionMetadataValidationError(
      'UNKNOWN_MODE',
      `Unknown permission evaluation mode: ${String(obj.mode)}`,
    );
  }

  if (!Array.isArray(obj.permissions)) {
    throw new PermissionMetadataValidationError(
      'MALFORMED_METADATA',
      'permissions must be an array of customer permission keys',
    );
  }
  if (obj.permissions.length === 0) {
    throw new PermissionMetadataValidationError(
      'EMPTY_PERMISSIONS',
      'permissions must be a non-empty array',
    );
  }

  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const item of obj.permissions) {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new PermissionMetadataValidationError(
        'UNKNOWN_PERMISSION',
        'Permission keys must be non-empty strings',
      );
    }
    const key = item.trim();
    if (key.startsWith('platform.')) {
      throw new PermissionMetadataValidationError(
        'PLATFORM_PERMISSION',
        `Platform permission key is not allowed on customer PermissionsGuard: ${key}`,
      );
    }
    if (!CUSTOMER_KEY_SET.has(key)) {
      throw new PermissionMetadataValidationError(
        'UNKNOWN_PERMISSION',
        `Unknown customer permission key: ${key}`,
      );
    }
    if (seen.has(key)) {
      throw new PermissionMetadataValidationError(
        'DUPLICATE_PERMISSION',
        `Duplicate permission key: ${key}`,
      );
    }
    seen.add(key);
    normalized.push(key);
  }

  return { mode: obj.mode, permissions: normalized };
}

/** Pure evaluation helper (unit-testable). */
export function evaluatePermissionRequirement(
  mode: PermissionEvaluationMode,
  required: readonly string[],
  effective: readonly string[],
): boolean {
  const have = new Set(effective);
  if (mode === 'allOf') {
    return required.every((k) => have.has(k));
  }
  return required.some((k) => have.has(k));
}
