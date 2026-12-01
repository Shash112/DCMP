import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlatformPermissionResolutionService } from './platform-permission-resolution.service';
import { PlatformPermissionsGuard } from './guards/platform-permissions.guard';
import { VerifiedPlatformAuthGuard } from './guards/verified-platform-auth.guard';
import { PlatformMeController } from './platform-me.controller';

/**
 * Platform Administration & Support Module
 * Governed by: TAD Section 3 (Platform Operations, Support & Diagnostics) & DDD Section 12
 *
 * C2.2-S5-A: PlatformPermissionResolutionService (prisma runtime only).
 * C2.2-S5-B: PlatformPermissionsGuard (local export; no APP_GUARD).
 * C2.2-S5-C: GET /platform/me + VerifiedPlatformAuthGuard (authn-only; no permission guard).
 *
 * Providers/controllers register only when DCMP_PRISMA_RUNTIME=true so Nest can resolve
 * PrismaService from DatabaseModule (same gate as AppModule / RolesModule).
 */
const prismaRuntimeEnabled = process.env.DCMP_PRISMA_RUNTIME === 'true';

@Module({
  imports: prismaRuntimeEnabled ? [forwardRef(() => AuthModule)] : [],
  controllers: prismaRuntimeEnabled ? [PlatformMeController] : [],
  providers: prismaRuntimeEnabled
    ? [
        PlatformPermissionResolutionService,
        PlatformPermissionsGuard,
        VerifiedPlatformAuthGuard,
      ]
    : [],
  exports: prismaRuntimeEnabled
    ? [
        PlatformPermissionResolutionService,
        PlatformPermissionsGuard,
        VerifiedPlatformAuthGuard,
      ]
    : [],
})
export class PlatformAdminModule {}
