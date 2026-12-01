import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { DepartmentsController } from './departments.controller';
import { DepartmentsService } from './departments.service';

/**
 * P3-M2.2 — Departments HTTP API (optional parent + soft-delete dependency guards).
 * Prisma runtime gate matches OrganizationsModule / LocationsModule.
 */
const prismaRuntimeEnabled = process.env.DCMP_PRISMA_RUNTIME === 'true';

@Module({
  imports: prismaRuntimeEnabled
    ? [forwardRef(() => AuthModule), forwardRef(() => AuthorizationModule)]
    : [],
  controllers: prismaRuntimeEnabled ? [DepartmentsController] : [],
  providers: prismaRuntimeEnabled ? [DepartmentsService] : [],
  exports: prismaRuntimeEnabled ? [DepartmentsService] : [],
})
export class DepartmentsModule {}
