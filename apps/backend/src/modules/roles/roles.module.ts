import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { CustomerPermissionResolutionService } from './customer-permission-resolution.service';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';

/**
 * Roles & Permissions Module
 * Governed by: User Roles & Permissions Matrix v1.0 & DDD Section 5
 *
 * C2.2-S1: CustomerPermissionResolutionService (prisma runtime only).
 * C2.2-S3: GET /roles controller + RolesService (prisma runtime only).
 *
 * Providers/controllers register only when DCMP_PRISMA_RUNTIME=true so Nest can
 * resolve TenantTransactionService from DatabaseModule (same gate as AppModule).
 */
const prismaRuntimeEnabled = process.env.DCMP_PRISMA_RUNTIME === 'true';

@Module({
  imports: prismaRuntimeEnabled
    ? [forwardRef(() => AuthModule), forwardRef(() => AuthorizationModule)]
    : [],
  controllers: prismaRuntimeEnabled ? [RolesController] : [],
  providers: prismaRuntimeEnabled
    ? [CustomerPermissionResolutionService, RolesService]
    : [],
  exports: prismaRuntimeEnabled
    ? [CustomerPermissionResolutionService, RolesService]
    : [],
})
export class RolesModule {}
