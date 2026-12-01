/**
 * C1.1 Stage B — PostgreSQL password recovery against dcmp_c11_password_recovery only.
 * Requires: --import ./set-c11-postgres-env.ts
 */
import assert from 'node:assert/strict';
import { createHash } from 'crypto';
import { createServer } from 'node:http';
import test, { after, before, describe } from 'node:test';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HTTP_HEADERS } from '@dcmp/api-contracts';
import { AppModule } from '../../../app.module';
import { AuthService } from '../auth.service';
import { mintTestDpopProof } from '../dpop/dpop.validator';
import { ValidationPgPool } from '../persistence/pg.pool';
import { PostgresAuthStore } from '../persistence/postgres-auth.store';
import { MemoryRedisAdapter } from '../redis/memory-redis.adapter';
import { verifyPassword } from '../crypto/password-hasher';
import { TEST_PASSWORD_RECOVERY_PEPPER } from '../crypto/password-recovery-pepper';
import {
  PASSWORD_RECOVERY_NOTIFIER,
  TestCapturePasswordRecoveryNotifier,
} from '../notifications/password-recovery.notifier';
import { PasswordRecoveryService } from '../password-recovery.service';

const C11_DB = 'dcmp_c11_password_recovery';
const ORG_A = 'c11aaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c11bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_A = 'c11ccccc-cccc-4ccc-8ccc-cccccccccccc';
const EMAIL_A = 'c11-user-a@example.test';
const PASSWORD = 'C11InitialPass!';
const NEW_PASSWORD = 'C11ResetPass12!';

describe('C1.1 PostgreSQL password recovery', () => {
  let app: INestApplication;
  let auth: AuthService;
  let recovery: PasswordRecoveryService;
  let store: PostgresAuthStore;
  let pg: ValidationPgPool;
  let redis: MemoryRedisAdapter;
  let notifier: TestCapturePasswordRecoveryNotifier;
  let baseUrl: string;
  let server: ReturnType<typeof createServer>;

  before(async () => {
    assert.equal(process.env.DCMP_VALIDATION_PGDATABASE, C11_DB);
    assert.equal(process.env.AUTH_STORE_DRIVER, 'postgres');
    process.env.DCMP_PW_RECOVERY_FORGOT_IP_LIMIT = '1000';
    process.env.DCMP_PW_RECOVERY_FORGOT_ID_LIMIT = '1000';
    process.env.DCMP_PW_RECOVERY_RESET_IP_LIMIT = '1000';
    process.env.DCMP_PW_RECOVERY_RESET_TOKEN_LIMIT = '1000';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    const { ResponseTransformInterceptor } =
      await import('../../../common/interceptors/response.interceptor');
    const { GlobalHttpExceptionFilter } =
      await import('../../../common/filters/http-exception.filter');
    app.useGlobalInterceptors(new ResponseTransformInterceptor());
    app.useGlobalFilters(new GlobalHttpExceptionFilter());
    await app.init();

    auth = app.get(AuthService);
    recovery = app.get(PasswordRecoveryService);
    store = app.get(PostgresAuthStore);
    pg = app.get(ValidationPgPool);
    redis = app.get(MemoryRedisAdapter);
    notifier = app.get(PASSWORD_RECOVERY_NOTIFIER) as TestCapturePasswordRecoveryNotifier;

    // Ensure deterministic fixtures exist (idempotent upsert via AuthStore seed).
    await auth.seedTestUser({
      organizationId: ORG_A,
      userId: USER_A,
      email: EMAIL_A,
      password: PASSWORD,
      displayName: 'C11 User A',
    });
    await auth.seedTestUser({
      organizationId: ORG_B,
      userId: 'c11ddddd-dddd-4ddd-8ddd-dddddddddddd',
      email: 'c11-user-b@example.test',
      password: PASSWORD,
      displayName: 'C11 User B',
    });

    server = app.getHttpServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('no address');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    await app.close();
  });

  function hashToken(raw: string): string {
    return createHash('sha256')
      .update(
        `${process.env.DCMP_PASSWORD_RECOVERY_PEPPER || TEST_PASSWORD_RECOVERY_PEPPER}:${raw}`,
        'utf8',
      )
      .digest('hex');
  }

  async function inspectToken(tokenHash: string) {
    const client = await pg.pool.connect();
    try {
      const { rows } = await client.query(
        `SELECT id, organization_id, user_id, token_hash, expires_at, consumed_at, superseded_at
           FROM public.password_recovery_tokens WHERE token_hash = $1`,
        [tokenHash],
      );
      return rows[0] as Record<string, unknown> | undefined;
    } finally {
      client.release();
    }
  }

  async function asAppIdentity() {
    return pg.withAppClient(async (client) => {
      const { rows } = await client.query(
        `SELECT current_user, session_user,
                NOT EXISTS (
                  SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolbypassrls
                ) AS no_bypass`,
      );
      return rows[0] as { current_user: string; session_user: string; no_bypass: boolean };
    });
  }

  /** Test helper: clear sessions for org as bootstrap role (not application path). */
  async function clearSessionsForOrg(organizationId: string) {
    const client = await pg.pool.connect();
    try {
      await client.query(
        `UPDATE public.user_sessions
            SET is_active = false, revoked_at = coalesce(revoked_at, clock_timestamp())
          WHERE organization_id = $1 AND is_active = true`,
        [organizationId],
      );
      await client.query(
        `UPDATE public.user_session_tokens
            SET revoked_at = coalesce(revoked_at, clock_timestamp())
          WHERE organization_id = $1 AND revoked_at IS NULL`,
        [organizationId],
      );
      await client.query(
        `UPDATE public.refresh_idempotency_records
            SET invalidated_at = coalesce(invalidated_at, clock_timestamp())
          WHERE organization_id = $1 AND invalidated_at IS NULL`,
        [organizationId],
      );
    } finally {
      client.release();
    }
  }

  test('application identity is dcmp_app without BYPASSRLS', async () => {
    const id = await asAppIdentity();
    assert.equal(id.current_user, 'dcmp_app');
    assert.equal(id.session_user, 'dcmp_app');
    assert.equal(id.no_bypass, true);
  });

  test('forgot creates hashed token with org/user ownership and expiry', async () => {
    notifier.clear();
    redis.clear();
    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_A },
      { clientKey: 'c11-pg-1' },
    );
    const raw = notifier.lastToken();
    assert.ok(raw && raw.length >= 32);
    const row = await inspectToken(hashToken(raw!));
    assert.ok(row);
    assert.equal(String(row!.organization_id), ORG_A);
    assert.equal(String(row!.user_id), USER_A);
    assert.equal(String(row!.token_hash).trim(), hashToken(raw!));
    assert.notEqual(String(row!.token_hash).trim(), raw);
    assert.ok(new Date(String(row!.expires_at)).getTime() > Date.now());
    assert.equal(row!.consumed_at, null);
    assert.equal(row!.superseded_at, null);
  });

  test('reissue supersedes previous outstanding token', async () => {
    notifier.clear();
    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_A },
      { clientKey: 'c11-pg-2a' },
    );
    const first = notifier.lastToken()!;
    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_A },
      { clientKey: 'c11-pg-2b' },
    );
    const second = notifier.lastToken()!;
    assert.notEqual(first, second);
    const firstRow = await inspectToken(hashToken(first));
    const secondRow = await inspectToken(hashToken(second));
    assert.ok(firstRow!.superseded_at);
    assert.equal(secondRow!.superseded_at, null);
  });

  test('valid reset updates password and consumes token (no active sessions)', async () => {
    notifier.clear();
    redis.clear();
    await clearSessionsForOrg(ORG_A);

    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_A },
      { clientKey: 'c11-pg-3' },
    );
    const token = notifier.lastToken()!;
    const result = await recovery.resetPassword(
      { token, newPassword: NEW_PASSWORD },
      { clientKey: 'c11-pg-3r' },
    );
    assert.equal(result.reset, true);

    const consumed = await inspectToken(hashToken(token));
    assert.ok(consumed!.consumed_at);

    const user = await store.findUserById(ORG_A, USER_A);
    assert.ok(user);
    assert.equal(verifyPassword(NEW_PASSWORD, user!.passwordHash), true);
    assert.equal(verifyPassword(PASSWORD, user!.passwordHash), false);

    await auth.seedTestUser({
      organizationId: ORG_A,
      userId: USER_A,
      email: EMAIL_A,
      password: PASSWORD,
      displayName: 'C11 User A',
    });
  });

  async function loginOnce(): Promise<{ refresh: string; access: string; privateJwk: unknown }> {
    const htu = `${baseUrl}/api/v1/auth/login`;
    const { proof, privateJwk } = await mintTestDpopProof({ method: 'POST', htu });
    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [HTTP_HEADERS.DPOP]: proof },
      body: JSON.stringify({ email: EMAIL_A, password: PASSWORD, organizationId: ORG_A }),
    });
    const loginText = await loginRes.text();
    assert.ok(loginRes.status === 200 || loginRes.status === 201, loginText);
    const data = (
      JSON.parse(loginText) as {
        data?: { tokens: { refreshToken: string; accessToken: string } };
      }
    ).data;
    assert.ok(data?.tokens?.refreshToken);
    return {
      refresh: data!.tokens.refreshToken,
      access: data!.tokens.accessToken,
      privateJwk,
    };
  }

  test('S16: reset with multiple active sessions revokes them and invalidates idempotency', async () => {
    notifier.clear();
    redis.clear();
    await clearSessionsForOrg(ORG_A);

    const s1 = await loginOnce();
    const s2 = await loginOnce();

    // Seed a non-invalidated idempotency row for session 1 (bootstrap) so invalidation is observable.
    const client = await pg.pool.connect();
    let session1Id = '';
    let token1Id = '';
    let activeBefore = 0;
    try {
      const sess = await client.query(
        `SELECT id FROM public.user_sessions
          WHERE organization_id = $1 AND user_id = $2 AND is_active = true
          ORDER BY created_at ASC`,
        [ORG_A, USER_A],
      );
      activeBefore = sess.rows.length;
      assert.ok(activeBefore >= 2, `expected >=2 active sessions, got ${activeBefore}`);
      session1Id = String(sess.rows[0].id);
      const tok = await client.query(
        `SELECT id FROM public.user_session_tokens
          WHERE organization_id = $1 AND session_id = $2
          ORDER BY sequence_number ASC LIMIT 1`,
        [ORG_A, session1Id],
      );
      token1Id = String(tok.rows[0].id);
      await client.query(
        `INSERT INTO public.refresh_idempotency_records (
           organization_id, session_id, request_fingerprint, presented_token_hash,
           issued_token_id, response_ciphertext, response_iv, response_auth_tag,
           encryption_key_id, dpop_jkt, expires_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, 'c11-test', 'jkt', clock_timestamp() + interval '1 hour'
         )
         ON CONFLICT (organization_id, session_id, request_fingerprint) DO NOTHING`,
        [
          ORG_A,
          session1Id,
          'ab'.repeat(32),
          'cd'.repeat(32),
          token1Id,
          Buffer.from('ct'),
          Buffer.from('iviviviviviv'),
          Buffer.from('tagtagtagtagtagtagtagtagtagtagta'),
        ],
      );
    } finally {
      client.release();
    }

    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_A },
      { clientKey: 'c11-pg-sess' },
    );
    const token = notifier.lastToken()!;
    const result = await recovery.resetPassword(
      { token, newPassword: 'SessionRevoke12!' },
      { clientKey: 'c11-pg-sess-r' },
    );
    assert.equal(result.reset, true);

    const consumed = await inspectToken(hashToken(token));
    assert.ok(consumed!.consumed_at);

    const client2 = await pg.pool.connect();
    try {
      const a = await client2.query(
        `SELECT count(*)::int AS n FROM public.user_sessions
          WHERE organization_id = $1 AND user_id = $2 AND is_active = true`,
        [ORG_A, USER_A],
      );
      assert.equal(a.rows[0].n, 0);
      const openIdem = await client2.query(
        `SELECT count(*)::int AS n FROM public.refresh_idempotency_records
          WHERE organization_id = $1 AND session_id = $2 AND invalidated_at IS NULL`,
        [ORG_A, session1Id],
      );
      assert.equal(openIdem.rows[0].n, 0);
      const inv = await client2.query(
        `SELECT count(*)::int AS n FROM public.refresh_idempotency_records
          WHERE organization_id = $1 AND session_id = $2 AND invalidated_at IS NOT NULL`,
        [ORG_A, session1Id],
      );
      assert.ok(inv.rows[0].n >= 1, 'expected invalidated_at set on idempotency row');
    } finally {
      client2.release();
    }

    const status1 = await auth.sessionStatus(s1.refresh);
    const status2 = await auth.sessionStatus(s2.refresh);
    assert.equal(status1.active, false);
    assert.equal(status2.active, false);

    await auth.seedTestUser({
      organizationId: ORG_A,
      userId: USER_A,
      email: EMAIL_A,
      password: PASSWORD,
      displayName: 'C11 User A',
    });
    await clearSessionsForOrg(ORG_A);
  });

  test('invalid / expired / consumed / superseded tokens rejected', async () => {
    notifier.clear();
    redis.clear();
    await clearSessionsForOrg(ORG_A);
    await assert.rejects(
      () =>
        recovery.resetPassword(
          { token: 'x'.repeat(32), newPassword: NEW_PASSWORD },
          { clientKey: 'c11-pg-bad' },
        ),
      (e: { getStatus?: () => number }) => e.getStatus?.() === 401,
    );

    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_A },
      { clientKey: 'c11-pg-exp' },
    );
    const raw = notifier.lastToken()!;
    const client = await pg.pool.connect();
    try {
      await client.query(
        `UPDATE public.password_recovery_tokens SET expires_at = clock_timestamp() - interval '1 minute'
         WHERE token_hash = $1`,
        [hashToken(raw)],
      );
    } finally {
      client.release();
    }
    await assert.rejects(
      () =>
        recovery.resetPassword(
          { token: raw, newPassword: 'ExpiredPass123!' },
          { clientKey: 'c11-pg-exp-r' },
        ),
      (e: { getStatus?: () => number }) => e.getStatus?.() === 401,
    );

    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_A },
      { clientKey: 'c11-pg-sup1' },
    );
    const first = notifier.lastToken()!;
    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_A },
      { clientKey: 'c11-pg-sup2' },
    );
    await assert.rejects(
      () =>
        recovery.resetPassword(
          { token: first, newPassword: 'SupersededPass1!' },
          { clientKey: 'c11-pg-sup-r' },
        ),
      (e: { getStatus?: () => number }) => e.getStatus?.() === 401,
    );

    const second = notifier.lastToken()!;
    await recovery.resetPassword(
      { token: second, newPassword: 'ConsumedPass12!' },
      { clientKey: 'c11-pg-cons' },
    );
    await assert.rejects(
      () =>
        recovery.resetPassword(
          { token: second, newPassword: 'ConsumedPass99!' },
          { clientKey: 'c11-pg-cons2' },
        ),
      (e: { getStatus?: () => number }) => e.getStatus?.() === 401,
    );

    await auth.seedTestUser({
      organizationId: ORG_A,
      userId: USER_A,
      email: EMAIL_A,
      password: PASSWORD,
      displayName: 'C11 User A',
    });
  });

  test('invalid password policy does not consume valid token', async () => {
    notifier.clear();
    redis.clear();
    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_A },
      { clientKey: 'c11-pg-pol' },
    );
    const raw = notifier.lastToken()!;
    await assert.rejects(
      () =>
        recovery.resetPassword({ token: raw, newPassword: 'short' }, { clientKey: 'c11-pg-pol-r' }),
      (e: { getStatus?: () => number }) => {
        const s = e.getStatus?.();
        return s === 422 || s === 400;
      },
    );
    const row = await inspectToken(hashToken(raw));
    assert.equal(row!.consumed_at, null);
  });

  test('wrong organization hint does not issue token for other tenant', async () => {
    notifier.clear();
    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_B },
      { clientKey: 'c11-pg-wrong-org' },
    );
    assert.equal(notifier.deliveries.length, 0);
  });

  test('concurrent reset: exactly one success', async () => {
    notifier.clear();
    redis.clear();
    await clearSessionsForOrg(ORG_A);
    process.env.DCMP_PW_RECOVERY_RESET_IP_LIMIT = '1000';
    process.env.DCMP_PW_RECOVERY_RESET_TOKEN_LIMIT = '1000';
    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_A },
      { clientKey: 'c11-pg-conc' },
    );
    const raw = notifier.lastToken()!;
    const settled = await Promise.allSettled([
      recovery.resetPassword(
        { token: raw, newPassword: 'ConcurrentOk12!' },
        { clientKey: 'c11-pg-conc-a' },
      ),
      recovery.resetPassword(
        { token: raw, newPassword: 'ConcurrentOk99!' },
        { clientKey: 'c11-pg-conc-b' },
      ),
      recovery.resetPassword(
        { token: raw, newPassword: 'ConcurrentOk88!' },
        { clientKey: 'c11-pg-conc-c' },
      ),
    ]);
    const ok = settled.filter((s) => s.status === 'fulfilled').length;
    const fail = settled.filter((s) => s.status === 'rejected').length;
    assert.equal(ok, 1);
    assert.equal(fail, 2);
    const row = await inspectToken(hashToken(raw));
    assert.ok(row!.consumed_at);

    await auth.seedTestUser({
      organizationId: ORG_A,
      userId: USER_A,
      email: EMAIL_A,
      password: PASSWORD,
      displayName: 'C11 User A',
    });
  });

  test('dcmp_app cannot read recovery tokens without tenant GUC (RLS)', async () => {
    notifier.clear();
    await recovery.forgotPassword(
      { email: EMAIL_A, organizationId: ORG_A },
      { clientKey: 'c11-pg-rls' },
    );
    const raw = notifier.lastToken()!;
    const hash = hashToken(raw);
    const visible = await pg.withAppClient(async (client) => {
      const { rows } = await client.query(
        `SELECT count(*)::int AS n FROM public.password_recovery_tokens WHERE token_hash = $1`,
        [hash],
      );
      return rows[0].n as number;
    });
    assert.equal(visible, 0);
  });
});
