/**
 * Milestone D-lite — MP-P2-08 authenticated HTTP tenant isolation proof.
 *
 * Real path: login → DPoP AT → DpopBoundAuthGuard → PermissionsGuard →
 * trusted tenant → TenantTransactionService → Prisma → PostgreSQL RLS
 * against GET /api/v1/roles.
 *
 * Does NOT use overrideGuard, mocked verifiedAuth, or mocked resolvers.
 *
 * Prerequisites:
 *   1. provision-d-lite-login-bridge.mjs --mode provision (UUID bridge + passwords)
 *   2. DCMP_D_LITE_FIXTURE_PASSWORD set (same disposable password used to provision)
 *
 * Run:
 *   node --import ./src/modules/roles/__tests__/set-d-lite-http-env.ts --import tsx --test \
 *     src/modules/roles/__tests__/mp-p2-08-roles.http.integration.spec.ts
 *
 * Limitation (documented): collection endpoint only — no GET /roles/:roleId
 * single-resource ID manipulation coverage in this milestone.
 */
import assert from 'node:assert/strict';
import test, { after, before, describe } from 'node:test';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HTTP_HEADERS, ERROR_CODES } from '@dcmp/api-contracts';
import type { JWK } from 'jose';
import { AppModule } from '../../../app.module';
import { mintTestDpopProof } from '../../auth/dpop/dpop.validator';
import { PostgresAuthStore } from '../../auth/persistence/postgres-auth.store';
import { AUTH_STORE } from '../../auth/persistence/auth-store.port';
import { ValidationPgPool } from '../../auth/persistence/pg.pool';
import { PrismaService } from '../../../database/prisma.service';

assert.equal(process.env.AUTH_STORE_DRIVER, 'postgres');
assert.equal(process.env.DCMP_PRISMA_RUNTIME, 'true');
assert.equal(process.env.DCMP_VALIDATION_PGDATABASE, 'dcmp_validation');
assert.match(process.env.DATABASE_URL || '', /dcmp_app/);
assert.match(process.env.DATABASE_URL || '', /dcmp_c2_rbac/);
assert.doesNotMatch(process.env.DATABASE_URL || '', /dcmp_validation/);

const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN_A_EMAIL = 'c22-admin-a@example.test';
const ADMIN_B_EMAIL = 'c22-admin-b@example.test';
const EMPLOYEE_A_EMAIL = 'c22-employee-a@example.test';
const PASSWORD_ENV = 'DCMP_D_LITE_FIXTURE_PASSWORD';

function requirePassword(): string {
  const password = process.env[PASSWORD_ENV];
  assert.ok(
    typeof password === 'string' && password.length >= 12,
    `${PASSWORD_ENV} must be set for D-lite HTTP suite (never commit plaintext)`,
  );
  return password;
}

describe('MP-P2-08 D-lite GET /roles authenticated HTTP isolation', () => {
  let app: INestApplication;
  let pg: ValidationPgPool;
  let prisma: PrismaService;
  let baseUrl: string;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let password: string;

  // Expected role UUID sets loaded from app DB under each tenant GUC (ground truth).
  let orgARoleIds: Set<string>;
  let orgBRoleIds: Set<string>;

  before(async () => {
    password = requirePassword();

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

    const store = app.get(AUTH_STORE);
    assert.ok(
      store instanceof PostgresAuthStore,
      `Expected PostgresAuthStore, got ${store?.constructor?.name}`,
    );
    pg = app.get(ValidationPgPool);
    prisma = app.get(PrismaService);

    const authMeta = await pg.pool.query(
      'SELECT current_database() AS db, inet_server_port() AS port',
    );
    assert.equal(authMeta.rows[0].db, 'dcmp_validation');
    assert.equal(Number(authMeta.rows[0].port), 55432);

    const prismaId = await prisma.assertRuntimeIdentity();
    assert.equal(prismaId.currentUser, 'dcmp_app');
    assert.equal(prismaId.sessionUser, 'dcmp_app');

    // Bridge readiness: auth users must exist with matching UUIDs.
    for (const email of [ADMIN_A_EMAIL, ADMIN_B_EMAIL, EMPLOYEE_A_EMAIL]) {
      const found = await store.findUserForLogin(
        email,
        email.includes('-a@') ? ORG_A : ORG_B,
      );
      assert.equal(found.status, 'found', `bridge user missing for ${email}`);
      assert.ok(found.user?.passwordHash, `login-ready hash missing for ${email}`);
    }

    // Ground-truth role IDs via Prisma tenant transactions (same RLS path).
    orgARoleIds = await loadRoleIds(ORG_A);
    orgBRoleIds = await loadRoleIds(ORG_B);
    assert.equal(orgARoleIds.size, 7);
    assert.equal(orgBRoleIds.size, 7);
    for (const id of orgARoleIds) {
      assert.equal(orgBRoleIds.has(id), false, 'ground-truth role UUID overlap');
    }

    server = app.getHttpServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('no address');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server.close((e: Error | undefined) => (e ? reject(e) : resolve())),
      );
    }
    if (app) await app.close();
  });

  async function loadRoleIds(organizationId: string): Promise<Set<string>> {
    const rows = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_organization_id', ${organizationId}, true)`;
      return tx.roles.findMany({
        where: { organization_id: organizationId },
        select: { id: true },
      });
    });
    return new Set(rows.map((r) => r.id));
  }

  async function http(
    method: string,
    path: string,
    opts: { body?: unknown; dpop?: string; headers?: Record<string, string> } = {},
  ) {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      ...(opts.headers || {}),
    };
    if (opts.dpop) headers[HTTP_HEADERS.DPOP] = opts.dpop;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    return { status: res.status, json, nonce: res.headers.get(HTTP_HEADERS.DPOP_NONCE) };
  }

  function unwrapData<T>(json: unknown): T {
    const j = json as { data?: T } & T;
    return (j.data !== undefined ? j.data : j) as T;
  }

  function tokensFrom(json: unknown): { refreshToken: string; accessToken: string } {
    const data = unwrapData<{
      tokens?: { refreshToken: string; accessToken: string };
    }>(json);
    if (data.tokens) return data.tokens;
    throw new Error(`no tokens in ${JSON.stringify(json)}`);
  }

  async function loginPair(email: string, organizationId: string) {
    const htu = `${baseUrl}/api/v1/auth/login`;
    const minted = await mintTestDpopProof({ method: 'POST', htu });
    const res = await http('POST', '/api/v1/auth/login', {
      dpop: minted.proof,
      body: { email, password, organizationId },
    });
    assert.ok(
      res.status === 200 || res.status === 201,
      `login failed for ${email}: ${JSON.stringify(res.json)}`,
    );
    return {
      tokens: tokensFrom(res.json),
      nonce: res.nonce!,
      privateJwk: minted.privateJwk,
      jkt: minted.jkt,
    };
  }

  async function getRoles(
    session: {
      tokens: { accessToken: string };
      privateJwk: JWK;
    },
    opts?: { headers?: Record<string, string>; dpop?: string; skipDpop?: boolean },
  ) {
    const htu = `${baseUrl}/api/v1/roles`;
    let dpop = opts?.dpop;
    if (!opts?.skipDpop && !dpop) {
      const minted = await mintTestDpopProof({
        method: 'GET',
        htu,
        accessToken: session.tokens.accessToken,
        privateJwk: session.privateJwk,
      });
      dpop = minted.proof;
    }
    return http('GET', '/api/v1/roles', {
      dpop,
      headers: {
        [HTTP_HEADERS.AUTHORIZATION]: `DPoP ${session.tokens.accessToken}`,
        ...(opts?.headers || {}),
      },
    });
  }

  function roleIdsFrom(json: unknown): string[] {
    const body = json as { success?: boolean; data?: Array<{ id: string; name: string }> };
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data));
    return body.data!.map((r) => r.id);
  }

  test('T1: Org A admin login + GET /roles returns only Org A role UUIDs', async () => {
    const session = await loginPair(ADMIN_A_EMAIL, ORG_A);
    const res = await getRoles(session);
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const ids = roleIdsFrom(res.json);
    assert.equal(ids.length, 7);
    for (const id of ids) {
      assert.equal(orgARoleIds.has(id), true, `unexpected role id ${id}`);
      assert.equal(orgBRoleIds.has(id), false);
    }
    const names = unwrapData<Array<{ name: string }>>(res.json).map((r) => r.name);
    assert.ok(names.includes('ORG_ADMIN'));
  });

  test('T2: Org B admin login + GET /roles returns only Org B role UUIDs', async () => {
    const session = await loginPair(ADMIN_B_EMAIL, ORG_B);
    const res = await getRoles(session);
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const ids = roleIdsFrom(res.json);
    assert.equal(ids.length, 7);
    for (const id of ids) {
      assert.equal(orgBRoleIds.has(id), true, `unexpected role id ${id}`);
      assert.equal(orgARoleIds.has(id), false);
    }
  });

  test('T3: Org A and Org B role ID sets are disjoint', async () => {
    const a = await loginPair(ADMIN_A_EMAIL, ORG_A);
    const b = await loginPair(ADMIN_B_EMAIL, ORG_B);
    const aRes = await getRoles(a);
    const bRes = await getRoles(b);
    assert.equal(aRes.status, 200);
    assert.equal(bRes.status, 200);
    const aIds = new Set(roleIdsFrom(aRes.json));
    const bIds = new Set(roleIdsFrom(bRes.json));
    for (const id of aIds) assert.equal(bIds.has(id), false);
    for (const id of bIds) assert.equal(aIds.has(id), false);
  });

  test('T5a: Org A + X-Organization-Id Org B never exposes Org B roles', async () => {
    const session = await loginPair(ADMIN_A_EMAIL, ORG_A);
    const res = await getRoles(session, {
      headers: { [HTTP_HEADERS.ORGANIZATION_ID]: ORG_B },
    });
    // Fail-closed: tenantMismatch → 403, or still Org A data only if claim ignored upstream.
    if (res.status === 200) {
      const ids = roleIdsFrom(res.json);
      for (const id of ids) {
        assert.equal(orgBRoleIds.has(id), false);
        assert.equal(orgARoleIds.has(id), true);
      }
    } else {
      assert.equal(res.status, 403, JSON.stringify(res.json));
      const body = res.json as { success?: boolean; data?: unknown };
      assert.notEqual(body.success, true);
      assert.ok(body.data == null || (Array.isArray(body.data) && body.data.length === 0));
    }
  });

  test('T5b: Org B + X-Organization-Id Org A never exposes Org A roles', async () => {
    const session = await loginPair(ADMIN_B_EMAIL, ORG_B);
    const res = await getRoles(session, {
      headers: { [HTTP_HEADERS.ORGANIZATION_ID]: ORG_A },
    });
    if (res.status === 200) {
      const ids = roleIdsFrom(res.json);
      for (const id of ids) {
        assert.equal(orgARoleIds.has(id), false);
        assert.equal(orgBRoleIds.has(id), true);
      }
    } else {
      assert.equal(res.status, 403, JSON.stringify(res.json));
    }
  });

  test('T6: missing authorization → 401', async () => {
    const res = await http('GET', '/api/v1/roles', {});
    assert.equal(res.status, 401);
    const body = res.json as { success?: boolean };
    assert.notEqual(body.success, true);
  });

  test('T7a: invalid access token → 401', async () => {
    const session = await loginPair(ADMIN_A_EMAIL, ORG_A);
    const badToken = 'eyJhbGciOiJFUzI1NiJ9.invalid.sig';
    const proof = await mintTestDpopProof({
      method: 'GET',
      htu: `${baseUrl}/api/v1/roles`,
      accessToken: badToken,
      privateJwk: session.privateJwk,
    });
    const res = await http('GET', '/api/v1/roles', {
      dpop: proof.proof,
      headers: { [HTTP_HEADERS.AUTHORIZATION]: `DPoP ${badToken}` },
    });
    assert.equal(res.status, 401);
  });

  test('T7b: invalid DPoP proof (wrong key) → 401', async () => {
    const session = await loginPair(ADMIN_A_EMAIL, ORG_A);
    const other = await mintTestDpopProof({
      method: 'GET',
      htu: `${baseUrl}/api/v1/roles`,
      accessToken: session.tokens.accessToken,
    });
    const res = await getRoles(session, { dpop: other.proof });
    assert.equal(res.status, 401);
  });

  test('T8: Org A employee missing customer.roles.read → 403', async () => {
    const session = await loginPair(EMPLOYEE_A_EMAIL, ORG_A);
    const res = await getRoles(session);
    assert.equal(res.status, 403, JSON.stringify(res.json));
    const body = res.json as { success?: boolean; error?: { code?: string }; data?: unknown };
    assert.equal(body.success, false);
    assert.equal(body.error?.code, ERROR_CODES.PERMISSION_DENIED);
    assert.ok(body.data == null || (Array.isArray(body.data) && body.data.length === 0));
  });

  test('T11: Prisma transaction failure → controlled 503, never empty 200', async () => {
    // Fault-inject on the live Prisma client only (auth/DPoP/guards remain real).
    // $disconnect() is insufficient: Prisma auto-reconnects on the next query.
    const session = await loginPair(ADMIN_A_EMAIL, ORG_A);
    const originalTx = prisma.$transaction.bind(prisma);
    (prisma as { $transaction: typeof prisma.$transaction }).$transaction = (async () => {
      throw new Error('d-lite simulated database failure');
    }) as typeof prisma.$transaction;
    try {
      const res = await getRoles(session);
      assert.equal(res.status, 503, JSON.stringify(res.json));
      const body = res.json as { success?: boolean; data?: unknown };
      assert.notEqual(body.success, true);
      assert.ok(body.data == null || (Array.isArray(body.data) && body.data.length === 0));
    } finally {
      (prisma as { $transaction: typeof prisma.$transaction }).$transaction = originalTx;
    }
  });

  test('documented limitation: no GET /roles/:roleId in D-lite', () => {
    // Collection proof only — single-resource ID manipulation is out of scope.
    assert.ok(true);
  });
});
