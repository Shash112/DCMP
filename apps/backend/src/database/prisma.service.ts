import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@dcmp/database';
import {
  assertDirectDcmpAppDatabaseUrl,
  databaseUrlLogSummary,
} from './database-url';

/**
 * Nest-managed Prisma Client for the full-schema runtime path.
 *
 * Authenticates directly as dcmp_app via DATABASE_URL (process env / ConfigModule).
 * Does not use SET ROLE / SET SESSION AUTHORIZATION.
 * Does not replace ValidationPgPool / PostgresAuthStore (auth persistence).
 *
 * Note: URL is read from process.env so Nest DI metadata is not confused by
 * PrismaClient's constructor when subclassing (emitDecoratorMetadata).
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly connectionSummary: string;

  constructor() {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error(
        'DATABASE_URL is required for PrismaService (direct dcmp_app connection)',
      );
    }
    const info = assertDirectDcmpAppDatabaseUrl(url);
    super({
      datasources: { db: { url } },
      log: ['warn', 'error'],
    });
    this.connectionSummary = `user=${info.user} host=${info.host} port=${info.port} database=${info.database}`;
  }

  async onModuleInit(): Promise<void> {
    this.logger.log(`Connecting Prisma runtime (${this.connectionSummary})`);
    await this.$connect();
    await this.assertRuntimeIdentity();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Prove direct authentication: current_user and session_user must both be dcmp_app.
   */
  async assertRuntimeIdentity(): Promise<{ currentUser: string; sessionUser: string }> {
    const rows = await this.$queryRaw<Array<{ current_user: string; session_user: string }>>`
      SELECT current_user::text AS current_user, session_user::text AS session_user
    `;
    const row = rows[0];
    if (!row) {
      throw new Error('Failed to read PostgreSQL session identity');
    }
    if (row.current_user !== 'dcmp_app' || row.session_user !== 'dcmp_app') {
      throw new Error(
        `Prisma runtime identity mismatch: current_user=${row.current_user} session_user=${row.session_user} (expected dcmp_app/dcmp_app). ` +
          'Do not use SET SESSION AUTHORIZATION or elevated DATABASE_URL users.',
      );
    }
    this.logger.log(
      `Prisma runtime identity OK (current_user=dcmp_app session_user=dcmp_app; ${this.connectionSummary})`,
    );
    return { currentUser: row.current_user, sessionUser: row.session_user };
  }

  getConnectionSummary(): string {
    return this.connectionSummary;
  }

  static summarizeUrl(url: string): string {
    return databaseUrlLogSummary(url);
  }
}
