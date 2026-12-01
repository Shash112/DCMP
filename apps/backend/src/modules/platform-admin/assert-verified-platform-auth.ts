import { AuthErrors } from '../auth/errors/auth.errors';
import { ORGANIZATION_ID_UUID_RE } from '../../database';
import type { VerifiedPlatformAuthContext } from './platform-permission-metadata.types';
import { PlatformPermissionsGuardErrors } from './platform-permissions.errors';

const ADMIN_ID_UUID_RE = ORGANIZATION_ID_UUID_RE;
const ALLOWED_PLATFORM_SOURCES = new Set<VerifiedPlatformAuthContext['source']>([
  'test_harness',
]);

/**
 * Validate an already-attached platform principal.
 * Never reads HTTP headers/query/body. Never derives from customer verifiedAuth.
 */
export function assertVerifiedPlatformAuth(
  raw: unknown,
): VerifiedPlatformAuthContext {
  if (raw == null) {
    throw AuthErrors.unauthenticated(
      'Platform authentication required before authorization',
    );
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw PlatformPermissionsGuardErrors.invalidPrincipal(
      'Platform authentication context is malformed',
    );
  }

  const obj = raw as Record<string, unknown>;
  const adminId = typeof obj.adminId === 'string' ? obj.adminId.trim() : '';
  if (!adminId) {
    throw PlatformPermissionsGuardErrors.invalidPrincipal(
      'Platform admin id is required',
    );
  }
  if (!ADMIN_ID_UUID_RE.test(adminId)) {
    throw PlatformPermissionsGuardErrors.invalidPrincipal(
      'Platform admin id must be a UUID',
    );
  }
  if (
    typeof obj.source !== 'string' ||
    !ALLOWED_PLATFORM_SOURCES.has(obj.source as VerifiedPlatformAuthContext['source'])
  ) {
    throw PlatformPermissionsGuardErrors.invalidPrincipal(
      'Platform authentication source is invalid',
    );
  }

  return {
    adminId,
    source: obj.source as VerifiedPlatformAuthContext['source'],
  };
}
