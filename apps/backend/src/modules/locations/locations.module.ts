import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { LocationsController } from './locations.controller';
import { LocationsService } from './locations.service';

/**
 * P3-M2.1 — Locations HTTP API (flat CRUD + soft-delete).
 * Prisma runtime gate matches OrganizationsModule / RolesModule.
 */
const prismaRuntimeEnabled = process.env.DCMP_PRISMA_RUNTIME === 'true';

@Module({
  imports: prismaRuntimeEnabled
    ? [forwardRef(() => AuthModule), forwardRef(() => AuthorizationModule)]
    : [],
  controllers: prismaRuntimeEnabled ? [LocationsController] : [],
  providers: prismaRuntimeEnabled ? [LocationsService] : [],
  exports: prismaRuntimeEnabled ? [LocationsService] : [],
})
export class LocationsModule {}
