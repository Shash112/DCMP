import { SetMetadata } from '@nestjs/common';
import {
  REQUIRE_PERMISSIONS_KEY,
  type RequirePermissionsMetadata,
} from '../authorization/permission-metadata.types';
import { assertValidRequirePermissionsMetadata } from '../authorization/permission-metadata.validation';

/**
 * Attach explicit customer permission requirements to a handler or controller.
 * Mode must be explicit (`allOf` | `anyOf`). Invalid metadata fails at decoration time.
 *
 * Pair with `@UseGuards(DpopBoundAuthGuard, PermissionsGuard)` on protected routes (S3+).
 */
export function RequirePermissions(
  metadata: RequirePermissionsMetadata,
): MethodDecorator & ClassDecorator {
  const normalized = assertValidRequirePermissionsMetadata(metadata);
  return SetMetadata(REQUIRE_PERMISSIONS_KEY, normalized);
}
