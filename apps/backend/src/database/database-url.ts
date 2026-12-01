/**
 * Runtime DATABASE_URL safety for the Prisma / dcmp_app path.
 * Auth persistence continues to use ValidationPgPool (separate config) and is not governed here.
 */

const FORBIDDEN_USERS = new Set([
  'dcmp_val_super',
  'dcmp_migrator',
  'dcmp_platform_admin',
  'dcmp_audit_writer',
  'dcmp_cleanup',
  'dcmp_sec_definer',
  'postgres',
  'dcmp_user',
]);

const REQUIRED_USER = 'dcmp_app';

export interface ParsedDatabaseUrl {
  user: string;
  host: string;
  port: string;
  database: string;
}

/**
 * Parse without returning password. Throws on missing/invalid URL.
 */
export function parseDatabaseUrl(url: string): ParsedDatabaseUrl {
  if (!url || typeof url !== 'string' || !url.trim()) {
    throw new Error('DATABASE_URL is required for Prisma runtime connections');
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('DATABASE_URL is not a valid URL');
  }
  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error('DATABASE_URL must use postgresql:// scheme');
  }
  const user = decodeURIComponent(parsed.username || '');
  if (!user) {
    throw new Error('DATABASE_URL must include a username (expected dcmp_app)');
  }
  return {
    user,
    host: parsed.hostname || '',
    port: parsed.port || '5432',
    database: (parsed.pathname || '').replace(/^\//, '').split('?')[0] || '',
  };
}

/**
 * Refuse elevated / non-runtime identities. Does not log the full URL.
 */
export function assertDirectDcmpAppDatabaseUrl(url: string): ParsedDatabaseUrl {
  const info = parseDatabaseUrl(url);
  if (FORBIDDEN_USERS.has(info.user)) {
    throw new Error(
      `Refusing DATABASE_URL user '${info.user}': Prisma runtime must authenticate directly as dcmp_app`,
    );
  }
  if (info.user !== REQUIRED_USER) {
    throw new Error(
      `Refusing DATABASE_URL user '${info.user}': expected direct authentication as dcmp_app`,
    );
  }
  if (!info.database) {
    throw new Error('DATABASE_URL must include a database name');
  }
  if (info.database === 'dcmp_validation') {
    throw new Error(
      'Refusing DATABASE_URL database dcmp_validation (auth validation DB; use full-schema runtime DB)',
    );
  }
  if (info.database === 'dcmp_full_schema_validation') {
    throw new Error(
      'Refusing DATABASE_URL database dcmp_full_schema_validation (legacy; use dcmp_full_schema_b2)',
    );
  }
  return info;
}

/** Safe summary for logs (never includes password). */
export function databaseUrlLogSummary(url: string): string {
  const info = parseDatabaseUrl(url);
  return `user=${info.user} host=${info.host} port=${info.port} database=${info.database}`;
}
