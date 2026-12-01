/**
 * Phase 2.2 Milestone C1 — password recovery (forgot / reset) against MemoryAuthStore.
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
import { MemoryAuthStore } from '../persistence/memory-auth.store';
import { MemoryRedisAdapter } from '../redis/memory-redis.adapter';
import { verifyPassword } from '../crypto/password-hasher';
import { TEST_PASSWORD_RECOVERY_PEPPER } from '../crypto/password-recovery-pepper';
import {
  PASSWORD_RECOVERY_NOTIFIER,
  TestCapturePasswordRecoveryNotifier,
} from '../notifications/password-recovery.notifier';

const ORG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const EMAIL = 'inspector@example.com';
const PASSWORD = 'Password123!';
const NEW_PASSWORD = 'NewPassword123!';

describe('Phase 2.2 C1 Password Recovery', () => {
  let app: INestApplication;
  let auth: AuthService;
  let store: MemoryAuthStore;
  let redis: MemoryRedisAdapter;
  let notifier: TestCapturePasswordRecoveryNotifier;
  let baseUrl: string;
  let server: ReturnType<typeof createServer>;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.AUTH_ALLOW_LOCAL_KEYS = 'true';
    process.env.DCMP_PASSWORD_RECOVERY_NOTIFIER = 'test_capture';
    process.env.DCMP_PW_RECOVERY_FORGOT_IP_LIMIT = '20';
    process.env.DCMP_PW_RECOVERY_FORGOT_ID_LIMIT = '10';
    process.env.DCMP_PW_RECOVERY_RESET_IP_LIMIT = '50';
    process.env.DCMP_PW_RECOVERY_RESET_TOKEN_LIMIT = '20';
    delete process.env.DCMP_PUBLIC_ORIGIN;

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
    store = app.get(MemoryAuthStore);
    redis = app.get(MemoryRedisAdapter);
    notifier = app.get(PASSWORD_RECOVERY_NOTIFIER) as TestCapturePasswordRecoveryNotifier;

    await auth.seedTestUser({
      organizationId: ORG_A,
      email: EMAIL,
      password: PASSWORD,
      displayName: 'Inspector One',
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

  async function http(
    method: string,
    path: string,
    opts: { body?: unknown; headers?: Record<string, string> } = {},
  ) {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(opts.headers || {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    return { status: res.status, json, text };
  }

  function envelopeData(json: unknown): Record<string, unknown> {
    const root = json as { data?: Record<string, unknown> };
    return root.data || (json as Record<string, unknown>);
  }

  function recoveryPepper(): string {
    return process.env.DCMP_PASSWORD_RECOVERY_PEPPER || TEST_PASSWORD_RECOVERY_PEPPER;
  }

  function hashToken(raw: string): string {
    return createHash('sha256').update(`${recoveryPepper()}:${raw}`, 'utf8').digest('hex');
  }

  test('forgot existing account: generic response, hashed token persisted, notifier receives token', async () => {
    notifier.clear();
    redis.clear();
    const known = await http('POST', '/api/v1/auth/forgot-password', {
      body: { email: EMAIL, organizationId: ORG_A },
    });
    assert.equal(known.status, 200);
    const data = envelopeData(known.json);
    assert.equal(
      data.message,
      'If an account matches, password recovery instructions have been sent.',
    );
    assert.equal('token' in data, false);
    assert.equal('recoveryToken' in data, false);
    assert.equal('resetToken' in data, false);

    assert.equal(notifier.deliveries.length, 1);
    const raw = notifier.lastToken();
    assert.ok(raw && raw.length >= 32);
    const row = await store.findPasswordRecoveryByHash(hashToken(raw!));
    assert.ok(row);
    assert.equal(row!.organizationId, ORG_A);
    assert.ok(row!.expiresAt.getTime() > Date.now());
    assert.equal(row!.consumedAt, undefined);
    assert.notEqual(row!.tokenHash, raw);
  });

  test('forgot unknown account: same generic public response, no token issued', async () => {
    notifier.clear();
    const before = store.recoveryByHash.size;
    const unknown = await http('POST', '/api/v1/auth/forgot-password', {
      body: { email: 'nobody@example.com', organizationId: ORG_A },
    });
    assert.equal(unknown.status, 200);
    const data = envelopeData(unknown.json);
    assert.equal(
      data.message,
      'If an account matches, password recovery instructions have been sent.',
    );
    assert.equal(notifier.deliveries.length, 0);
    assert.equal(store.recoveryByHash.size, before);
  });

  test('organization-scoped resolution: wrong org hint issues nothing', async () => {
    notifier.clear();
    const res = await http('POST', '/api/v1/auth/forgot-password', {
      body: { email: EMAIL, organizationId: ORG_B },
    });
    assert.equal(res.status, 200);
    assert.equal(notifier.deliveries.length, 0);
  });

  test('previous outstanding tokens are superseded on re-request', async () => {
    notifier.clear();
    await http('POST', '/api/v1/auth/forgot-password', {
      body: { email: EMAIL, organizationId: ORG_A },
    });
    const first = notifier.lastToken()!;
    await http('POST', '/api/v1/auth/forgot-password', {
      body: { email: EMAIL, organizationId: ORG_A },
    });
    const second = notifier.lastToken()!;
    assert.notEqual(first, second);
    const firstRow = await store.findPasswordRecoveryByHash(hashToken(first));
    const secondRow = await store.findPasswordRecoveryByHash(hashToken(second));
    assert.ok(firstRow?.supersededAt);
    assert.equal(secondRow?.supersededAt, undefined);
    const outstanding = await store.listOutstandingPasswordRecoveryTokens!(
      ORG_A,
      (await store.findUserByEmail(EMAIL, ORG_A))!.id,
    );
    assert.equal(outstanding.length, 1);
    assert.equal(outstanding[0].tokenHash, hashToken(second));
  });

  test('reset with valid token updates password, consumes token, revokes sessions', async () => {
    notifier.clear();
    // Establish a live session
    const htu = `${baseUrl}/api/v1/auth/login`;
    const { proof } = await mintTestDpopProof({ method: 'POST', htu });
    const login = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [HTTP_HEADERS.DPOP]: proof },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD, organizationId: ORG_A }),
    });
    assert.ok(login.status === 200 || login.status === 201);
    const loginJson = (await login.json()) as {
      data?: { tokens: { refreshToken: string } };
      tokens?: { refreshToken: string };
    };
    const refresh =
      loginJson.data?.tokens?.refreshToken || loginJson.tokens?.refreshToken || '';
    assert.ok(refresh);

    await http('POST', '/api/v1/auth/forgot-password', {
      body: { email: EMAIL, organizationId: ORG_A },
    });
    const token = notifier.lastToken()!;
    const reset = await http('POST', '/api/v1/auth/reset-password', {
      body: { token, newPassword: NEW_PASSWORD },
    });
    assert.equal(reset.status, 200);
    assert.equal(envelopeData(reset.json).reset, true);

    const consumed = await store.findPasswordRecoveryByHash(hashToken(token));
    assert.ok(consumed?.consumedAt);

    const user = await store.findUserByEmail(EMAIL, ORG_A);
    assert.ok(user);
    assert.equal(verifyPassword(NEW_PASSWORD, user!.passwordHash), true);
    assert.equal(verifyPassword(PASSWORD, user!.passwordHash), false);

    const status = await auth.sessionStatus(refresh);
    assert.equal(status.active, false);

    // Login with new password works
    const { proof: proof2 } = await mintTestDpopProof({ method: 'POST', htu });
    const login2 = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [HTTP_HEADERS.DPOP]: proof2 },
      body: JSON.stringify({ email: EMAIL, password: NEW_PASSWORD, organizationId: ORG_A }),
    });
    assert.ok(login2.status === 200 || login2.status === 201, await login2.text());
  });

  test('invalid / expired / consumed tokens fail generically', async () => {
    notifier.clear();
    const bad = await http('POST', '/api/v1/auth/reset-password', {
      body: { token: 'a'.repeat(32), newPassword: NEW_PASSWORD },
    });
    assert.equal(bad.status, 401);

    await http('POST', '/api/v1/auth/forgot-password', {
      body: { email: EMAIL, organizationId: ORG_A },
    });
    const raw = notifier.lastToken()!;
    const row = store.recoveryByHash.get(hashToken(raw))!;
    row.expiresAt = new Date(Date.now() - 1000);
    const expired = await http('POST', '/api/v1/auth/reset-password', {
      body: { token: raw, newPassword: 'AnotherPass123!' },
    });
    assert.equal(expired.status, 401);

    // Fresh token then consume twice
    await http('POST', '/api/v1/auth/forgot-password', {
      body: { email: EMAIL, organizationId: ORG_A },
    });
    const raw2 = notifier.lastToken()!;
    const ok = await http('POST', '/api/v1/auth/reset-password', {
      body: { token: raw2, newPassword: 'ThirdPass1234!' },
    });
    assert.equal(ok.status, 200);
    const reuse = await http('POST', '/api/v1/auth/reset-password', {
      body: { token: raw2, newPassword: 'FourthPass123!' },
    });
    assert.equal(reuse.status, 401);
  });

  test('invalid password policy rejected without consuming token', async () => {
    notifier.clear();
    await http('POST', '/api/v1/auth/forgot-password', {
      body: { email: EMAIL, organizationId: ORG_A },
    });
    const raw = notifier.lastToken()!;
    const short = await http('POST', '/api/v1/auth/reset-password', {
      body: { token: raw, newPassword: 'short' },
    });
    assert.ok(short.status === 400 || short.status === 422);
    const row = await store.findPasswordRecoveryByHash(hashToken(raw));
    assert.equal(row?.consumedAt, undefined);
  });

  test('concurrent reset with same token: only one succeeds', async () => {
    notifier.clear();
    await http('POST', '/api/v1/auth/forgot-password', {
      body: { email: EMAIL, organizationId: ORG_A },
    });
    const raw = notifier.lastToken()!;
    const [a, b] = await Promise.all([
      http('POST', '/api/v1/auth/reset-password', {
        body: { token: raw, newPassword: 'ConcurrentPass1!' },
      }),
      http('POST', '/api/v1/auth/reset-password', {
        body: { token: raw, newPassword: 'ConcurrentPass2!' },
      }),
    ]);
    const statuses = [a.status, b.status].sort();
    assert.deepEqual(statuses, [200, 401]);
  });

  test('forgot-password rate limit returns 429', async () => {
    redis.clear();
    process.env.DCMP_PW_RECOVERY_FORGOT_IP_LIMIT = '3';
    // Recreate rate limiter reads env per call — AuthRateLimitService reads env each consume.
    const results: number[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await http('POST', '/api/v1/auth/forgot-password', {
        body: { email: `rate${i}@example.com`, organizationId: ORG_A },
        headers: { 'x-forwarded-for': '203.0.113.50' },
      });
      results.push(res.status);
    }
    assert.ok(results.includes(429), `expected 429 in ${results}`);
    process.env.DCMP_PW_RECOVERY_FORGOT_IP_LIMIT = '20';
  });

  test('noop notifier does not claim delivery (unit of adapter)', async () => {
    const { NoopPasswordRecoveryNotifier } = await import(
      '../notifications/password-recovery.notifier'
    );
    const noop = new NoopPasswordRecoveryNotifier();
    const result = await noop.sendPasswordRecovery({
      email: EMAIL,
      organizationId: ORG_A,
      userId: '00000000-0000-4000-8000-000000000001',
      recoveryToken: 'must-not-be-logged',
      expiresAt: new Date(Date.now() + 60_000),
    });
    assert.equal(result.delivered, false);
    assert.equal(result.channel, 'none');
  });
});
