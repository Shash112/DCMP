import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../../modules/auth/auth.module';
import { RolesModule } from '../../modules/roles/roles.module';
import { PermissionsGuard } from '../guards/permissions.guard';

/**
 * C2.2-S2 — Local authorization wiring.
 * Exports PermissionsGuard for explicit @UseGuards usage (S3+).
 * Does NOT register APP_GUARD.
 *
 * Requires DCMP_PRISMA_RUNTIME=true so RolesModule exports
 * CustomerPermissionResolutionService and AuthModule exports AuthAuditService.
 */
const prismaRuntimeEnabled = process.env.DCMP_PRISMA_RUNTIME === 'true';

@Module({
  imports: prismaRuntimeEnabled
    ? [forwardRef(() => RolesModule), forwardRef(() => AuthModule)]
    : [],
  providers: prismaRuntimeEnabled ? [PermissionsGuard] : [],
  exports: prismaRuntimeEnabled ? [PermissionsGuard] : [],
})
export class AuthorizationModule {}
