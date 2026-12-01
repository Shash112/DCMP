import { PLATFORM_PERMISSION_KEYS } from '@dcmp/shared-types';
import { isPermissionEvaluationMode } from '../../common/authorization/permission-metadata.validation';
import type { RequirePlatformPermissionsMetadata } from './platform-permission-metadata.types';

const PLATFORM_KEY_SET = new Set<string>(PLATFORM_PERMISSION_KEYS as readonly string[]);

export type PlatformPermissionMetadataValidationErrorCode =
  | 'MISSING_METADATA'
  | 'MALFORMED_METADATA'
  | 'MISSING_MODE'
  | 'UNKNOWN_MODE'
  | 'EMPTY_PERMISSIONS'
  | 'DUPLICATE_PERMISSION'
  | 'UNKNOWN_PERMISSION'
  | 'CUSTOMER_PERMISSION';

export class PlatformPermissionMetadataValidationError extends Error {
  constructor(
    readonly code: PlatformPermissionMetadataValidationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'PlatformPermissionMetadataValidationError';
  }
}

/**
 * Validate and normalize RequirePlatformPermissions metadata.
 * Fail closed on empty, duplicate, unknown, or customer-namespace keys.
 */
export function assertValidRequirePlatformPermissionsMetadata(
  raw: unknown,
): RequirePlatformPermissionsMetadata {
  if (raw == null) {
    throw new PlatformPermissionMetadataValidationError(
      'MISSING_METADATA',
      'Platform permission metadata is required',
    );
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PlatformPermissionMetadataValidationError(
      'MALFORMED_METADATA',
      'Platform permission metadata must be an object',
    );
  }

  const obj = raw as Record<string, unknown>;
  if (!('mode' in obj) || obj.mode == null || obj.mode === '') {
    throw new PlatformPermissionMetadataValidationError(
      'MISSING_MODE',
      'Platform permission evaluation mode must be explicit (allOf | anyOf)',
    );
  }
  if (!isPermissionEvaluationMode(obj.mode)) {
    throw new PlatformPermissionMetadataValidationError(
      'UNKNOWN_MODE',
      `Unknown platform permission evaluation mode: ${String(obj.mode)}`,
    );
  }

  if (!Array.isArray(obj.permissions)) {
    throw new PlatformPermissionMetadataValidationError(
      'MALFORMED_METADATA',
      'permissions must be an array of platform permission keys',
    );
  }
  if (obj.permissions.length === 0) {
    throw new PlatformPermissionMetadataValidationError(
      'EMPTY_PERMISSIONS',
      'permissions must be a non-empty array',
    );
  }

  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const item of obj.permissions) {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new PlatformPermissionMetadataValidationError(
        'UNKNOWN_PERMISSION',
        'Permission keys must be non-empty strings',
      );
    }
    const key = item.trim();
    if (key.startsWith('customer.')) {
      throw new PlatformPermissionMetadataValidationError(
        'CUSTOMER_PERMISSION',
        `Customer permission key is not allowed on PlatformPermissionsGuard: ${key}`,
      );
    }
    if (!PLATFORM_KEY_SET.has(key)) {
      throw new PlatformPermissionMetadataValidationError(
        'UNKNOWN_PERMISSION',
        `Unknown platform permission key: ${key}`,
      );
    }
    if (seen.has(key)) {
      throw new PlatformPermissionMetadataValidationError(
        'DUPLICATE_PERMISSION',
        `Duplicate permission key: ${key}`,
      );
    }
    seen.add(key);
    normalized.push(key);
  }

  return { mode: obj.mode, permissions: normalized };
}
