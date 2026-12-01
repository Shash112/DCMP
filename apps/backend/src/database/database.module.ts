import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { TenantTransactionService } from './tenant-context/tenant-transaction.service';

/**
 * Full-schema Prisma runtime module (dcmp_app).
 *
 * Separate from AuthModule's ValidationPgPool / PostgresAuthStore path
 * (dcmp_validation + SET SESSION AUTHORIZATION for historical auth tests).
 *
 * PrismaService is constructed via factory because subclassing PrismaClient
 * can confuse Nest constructor metadata for dependent providers.
 */
@Global()
@Module({
  providers: [
    {
      provide: PrismaService,
      useFactory: () => new PrismaService(),
    },
    {
      provide: TenantTransactionService,
      useFactory: (prisma: PrismaService) => new TenantTransactionService(prisma),
      inject: [PrismaService],
    },
  ],
  exports: [PrismaService, TenantTransactionService],
})
export class DatabaseModule {}
