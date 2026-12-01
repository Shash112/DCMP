import { SetMetadata } from '@nestjs/common';
import {
  REQUIRE_PLATFORM_PERMISSIONS_KEY,
  type RequirePlatformPermissionsMetadata,
} from '../platform-permission-metadata.types';
import { assertValidRequirePlatformPermissionsMetadata } from '../platform-permission-metadata.validation';

/**
 * Attach explicit platform permission requirements to a handler or controller.
 * Mode must be explicit (`allOf` | `anyOf`). Invalid metadata fails at decoration time.
 *
 * Pair with `@UseGuards(PlatformPermissionsGuard)` on protected platform routes (later stages).
 * Does not overload customer `@RequirePermissions`.
 */
export function RequirePlatformPermissions(
  metadata: RequirePlatformPermissionsMetadata,
): MethodDecorator & ClassDecorator {
  const normalized = assertValidRequirePlatformPermissionsMetadata(metadata);
  return SetMetadata(REQUIRE_PLATFORM_PERMISSIONS_KEY, normalized);
}
