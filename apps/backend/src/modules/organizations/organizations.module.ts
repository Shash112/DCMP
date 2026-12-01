import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';

/**
 * Tenant & Organization Management Module
 * Governed by: TAD Section 3 & DDD Section 4
 *
 * P3-M1: GET/PATCH /organizations/current and /organizations/branding
 * (prisma runtime only — same gate as RolesModule).
 */
const prismaRuntimeEnabled = process.env.DCMP_PRISMA_RUNTIME === 'true';

@Module({
  imports: prismaRuntimeEnabled
    ? [forwardRef(() => AuthModule), forwardRef(() => AuthorizationModule)]
    : [],
  controllers: prismaRuntimeEnabled ? [OrganizationsController] : [],
  providers: prismaRuntimeEnabled ? [OrganizationsService] : [],
  exports: prismaRuntimeEnabled ? [OrganizationsService] : [],
})
export class OrganizationsModule {}
