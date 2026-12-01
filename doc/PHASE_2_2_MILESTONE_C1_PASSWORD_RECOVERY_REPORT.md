# Phase 2.2 Milestone C1 — Secure Password Recovery

| Field | Value |
| --- | --- |
| Date | 2026-11-23 |
| Milestone | **C1 — Forgot / Reset password (MP-P2-02d)** |
| Baseline | `main` @ `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9` (working tree dirty; no commit) |
| Recommendation | **PASS WITH LIMITATIONS** |

---

## 1. Executive summary

Implemented `POST /auth/forgot-password` and `POST /auth/reset-password` on the existing NestJS auth module with:

- Organization-scoped identity lookup (optional `organizationId` hint; never authorization).
- Cryptographically secure single-use recovery tokens (32-byte base64url); **only SHA-256 peppered hashes stored**.
- Prior outstanding tokens superseded on re-issue; atomic consume + password update + session/refresh revocation.
- Generic forgot responses (anti-enumeration).
- Redis rate limiting (fail-closed when Redis unavailable).
- Notification boundary with `NoopPasswordRecoveryNotifier` (production-safe non-delivery) and `TestCapturePasswordRecoveryNotifier` (`NODE_ENV=test` only).
- Additive migration **S15** + Prisma model sync (**not applied** to any database this milestone).

Meaningful automated tests: **10/10** password-recovery integration + **2/2** hasher unit. Auth/DB regressions green.

**MP-P2-02d is implemented and demonstrated on the MemoryAuthStore path.** PostgreSQL S15 apply + live `test:auth:postgres` recovery coverage remain pending PO-approved disposable DB application.

---

## 2. Files inspected

- `docs/DCMP_AI_Implementation_Master_Plan_v1.0.docx` (§7.3, §9.1 Auth)
- `doc/PHASE_2_CLOSURE_READINESS_AUDIT.md`
- `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md`
- `docs/DCMP_API_OpenAPI_v1.0.yaml`
- `packages/api-contracts/src/routes.ts`, `status-codes.ts`
- `packages/validation-schemas/src/auth.schema.ts`
- `apps/backend/src/modules/auth/**` (service, controller, stores, redis, errors)
- `infrastructure/database-validation/full-schema/migrations/S00–S14`
- `packages/database/prisma/models/02_identity.prisma`
- ADR-031…034 / gap register (context only)

---

## 3. Files created and modified

### Created

| Path | Purpose |
| --- | --- |
| `infrastructure/database-validation/full-schema/migrations/S15_password_recovery_tokens.sql` | Additive schema + DEFINER helpers |
| `apps/backend/src/modules/auth/password-recovery.service.ts` | Forgot/reset orchestration |
| `apps/backend/src/modules/auth/crypto/password-hasher.ts` | Shared scrypt hash/verify + reset policy |
| `apps/backend/src/modules/auth/notifications/password-recovery.notifier.ts` | Delivery boundary |
| `apps/backend/src/modules/auth/rate-limit/auth-rate-limit.service.ts` | Redis abuse controls |
| `apps/backend/src/modules/auth/__tests__/password-recovery.integration.spec.ts` | HTTP + store tests |
| `apps/backend/src/modules/auth/__tests__/password-hasher.unit.spec.ts` | Hasher unit tests |
| `doc/PHASE_2_2_MILESTONE_C1_PASSWORD_RECOVERY_REPORT.md` | This report |

### Modified

| Path | Change |
| --- | --- |
| `apps/backend/src/modules/auth/auth.controller.ts` | Endpoints + abuse client key |
| `apps/backend/src/modules/auth/auth.module.ts` | Providers / factory wiring |
| `apps/backend/src/modules/auth/auth.service.ts` | Uses shared `password-hasher` |
| `apps/backend/src/modules/auth/dto/auth.dto.ts` | `ForgotPasswordDto`, `ResetPasswordDto` |
| `apps/backend/src/modules/auth/errors/auth.errors.ts` | Rate limit / reset / policy errors |
| `apps/backend/src/modules/auth/persistence/auth-store.port.ts` | Recovery store API |
| `apps/backend/src/modules/auth/persistence/memory-auth.store.ts` | Full recovery + atomic reset |
| `apps/backend/src/modules/auth/persistence/postgres-auth.store.ts` | Calls S15 DEFINER functions |
| `apps/backend/src/modules/auth/redis/redis.port.ts` | `incr` |
| `apps/backend/src/modules/auth/redis/memory-redis.adapter.ts` | `incr` |
| `apps/backend/src/modules/auth/redis/real-redis.adapter.ts` | `incr` |
| `apps/backend/package.json` | `test:auth:password-recovery` |
| `packages/validation-schemas/src/auth.schema.ts` | Org hint + reset min 12 |
| `packages/database/prisma/models/02_identity.prisma` | `password_recovery_tokens` |
| `docs/DCMP_API_OpenAPI_v1.0.yaml` | Optional `organizationId`; response schemas |
| `infrastructure/database-validation/tools/apply-full-schema-migrations.mjs` | Expects S00–**S15** |

**Not modified:** S00–S14 SQL content; protected databases; roles/grants outside S15; RBAC; B1–B5 reports.

---

## 4. Forgot-password implementation

- Route: `POST /api/v1/auth/forgot-password` (unauthenticated; no DPoP).
- Body: `{ email, organizationId? }` — matches OpenAPI + org-scoped login model.
- Lookup via `AuthStore.findUserForLogin` (same rules as login).
- Ambiguous multi-org email without org hint → **no token** (still generic 200).
- Wrong org hint → **no token** (generic 200).
- On match: mint token → store hash → supersede prior outstanding → notify adapter.
- Public body always: `{ message: "If an account matches, password recovery instructions have been sent." }` (wrapped in success envelope).
- **Never** returns the recovery token.

---

## 5. Reset-password implementation

- Route: `POST /api/v1/auth/reset-password`.
- Body: `{ token, newPassword }` with `newPassword` min length **12** (OpenAPI).
- Hash token with same peppered SHA-256; `consumePasswordRecoveryAndReset` atomically:
  - Validates unused / non-superseded / non-expired.
  - Updates `password_hash` (scrypt format).
  - Marks token consumed; supersedes siblings.
  - Revokes all active sessions, marks refresh tokens revoked, invalidates idempotency.
- Failures return generic `401` / `UNAUTHENTICATED` (`passwordResetInvalid`) without distinguishing cause to clients.
- Policy failures: `422` / `VALIDATION_ERROR` (or class-validator `400` for DTO min length).

---

## 6. Token lifecycle and storage

| Property | Design |
| --- | --- |
| Generation | `randomBytes(32).toString('base64url')` |
| Storage | `SHA-256(pepper \|\| raw)` hex (64 chars) |
| Pepper | `DCMP_PASSWORD_RECOVERY_PEPPER` → else refresh secret → else `dev` (local/test) |
| TTL | `DCMP_PASSWORD_RECOVERY_TTL_SEC` default **3600** |
| Single-use | `consumed_at` set on success |
| Re-issue | Prior outstanding rows get `superseded_at` |
| Concurrency | Memory: per-user lock; Postgres: `FOR UPDATE` inside DEFINER function |

---

## 7. Password hashing and session revocation

- Reuses existing **scrypt$salt$hash** via `password-hasher.ts` (login path updated to same helper).
- Reset requires min **12** characters (stricter than login min 8; OpenAPI-aligned).
- Successful reset revokes **all** sessions for that org-scoped user and associated refresh-token rows / idempotency (memory + S15 DEFINER path).

---

## 8. Rate-limiting and abuse protection

| Bucket | Default limit | Default window | Env overrides |
| --- | --- | --- | --- |
| `forgot_ip` | 10 | 900s | `DCMP_PW_RECOVERY_FORGOT_IP_*` |
| `forgot_identity` | 3 | 3600s | `DCMP_PW_RECOVERY_FORGOT_ID_*` |
| `reset_ip` | 20 | 900s | `DCMP_PW_RECOVERY_RESET_IP_*` |
| `reset_token` | 5 | 900s | `DCMP_PW_RECOVERY_RESET_TOKEN_*` |

- Uses Redis `incr` + TTL-on-first-create.
- Redis unavailable → **503** (`DPOP_REPLAY_STORE_UNAVAILABLE` / replay-store posture) — fail closed.
- Production continues to refuse Memory Redis when `AUTH_REDIS_REQUIRED` / `NODE_ENV=production`.
- Client key: `X-Forwarded-For` first hop, else socket IP (abuse only; never tenant auth).

---

## 9. Notification integration

| Adapter | When | Behavior |
| --- | --- | --- |
| `NoopPasswordRecoveryNotifier` | Default / production without provider | `delivered: false`, reason `no_email_provider_configured`; **does not log token** |
| `TestCapturePasswordRecoveryNotifier` | `NODE_ENV=test` (or `DCMP_PASSWORD_RECOVERY_NOTIFIER=test_capture`) | In-memory capture for tests; refused outside test |

API still returns generic success when undelivered; audit detail records `password_recovery_issued_undelivered:…`. No SES/AWS resources created.

---

## 10. Database schema / migration and validation

### S15 (additive)

Table `public.password_recovery_tokens` with org/user FK, unique `token_hash`, expiry/consumed/superseded timestamps, RLS FORCE + tenant restrictive policy, grants to `dcmp_app`, and SECURITY DEFINER helpers:

- `dcmp_security.create_password_recovery_token`
- `dcmp_security.consume_password_recovery_and_reset`

### Apply status

| Action | Status |
| --- | --- |
| S15 file added | Done |
| Apply runner allowlist S00–S15 | Updated |
| Applied to `dcmp_validation` / `dcmp_full_schema_b2` / `dcmp_full_schema_validation` / `dcmp_b5_tenant_isolation` | **Not applied** (forbidden / not approved) |
| Prisma model synchronized | Done; `prisma validate` **PASS** |

**Prerequisite for Postgres path validation:** PO-approved disposable DB + explicit apply of S15 (existing S14 DBs will report one pending stage).

---

## 11. API contract changes

| Artifact | Change |
| --- | --- |
| OpenAPI `ForgotPasswordRequest` | Added optional `organizationId` (lookup hint); documented anti-enumeration |
| OpenAPI `ResetPasswordRequest` | `token` minLength 16 |
| OpenAPI | Added `ForgotPasswordResponseData` / `ResetPasswordResponseData` schemas |
| `packages/validation-schemas` | Aligned with above |
| `packages/api-contracts` routes | Already present; unchanged paths |

**Why optional `organizationId`:** OpenAPI was email-only, but Master Plan / auth architecture is organization-scoped. Optional hint preserves backward-compatible email-only calls when the email is unique; avoids silent multi-org picks.

---

## 12. Security analysis

| Control | Status |
| --- | --- |
| High-entropy token | Yes (32 bytes) |
| Hash-only persistence | Yes |
| Single-use + expiry + supersede | Yes |
| Atomic reset (memory lock / PG DEFINER) | Yes |
| Generic forgot response | Yes |
| No token in API response | Yes |
| No token/password logging in notifier | Yes |
| DPoP on protected routes unchanged | Yes |
| Session/refresh revocation after reset | Yes |
| Tenant hint not authorization | Yes |
| Test capture notifier gated | Yes (`NODE_ENV=test`) |
| Redis abuse fail-closed | Yes |

---

## 13. Test cases and exact results

### Password recovery (this milestone)

| Suite | Result |
| --- | --- |
| `pnpm --filter @dcmp/backend test:auth:password-recovery` | **PASS 10/10** |
| `password-hasher.unit.spec.ts` | **PASS 2/2** |

Coverage includes: known/unknown forgot, org scoping, hash persistence, expiry metadata, supersede, valid reset + login with new password, session revocation, invalid/expired/consumed, policy reject without consume, concurrent single-winner, rate limit 429, noop undelivered.

### Regression (safe)

| Suite | Result |
| --- | --- |
| `test:auth:memory` | **PASS 12/12** |
| `test:auth:kms-unit` | **PASS 21/21** |
| `test:database:unit` | **PASS 18/18** |
| `test:database:integration` | **PASS 5/5** |
| Backend `typecheck` | **PASS** |
| `prisma:validate` | **PASS** |
| Backend `build` | **PASS** |
| Backend `lint` | **PASS** (exit 0) |

---

## 14. Tests not run and reasons

| Suite | Reason |
| --- | --- |
| `test:auth:postgres` / `test:auth:access` | Would use protected `dcmp_validation`; S15 not present there; not authorized to modify |
| `test:auth:redis` / failure / live KMS | Redis/AWS infra not authorized this milestone |
| S15 apply + DEFINER integration on disposable DB | Requires new approved database; **stopped rather than touching protected DBs** |
| `test:database:b5` | Out of C1 scope; no B5 changes |

---

## 15. Remaining limitations

1. **S15 not applied** to any live database — Postgres AuthStore recovery methods are coded but not integration-tested against PostgreSQL.
2. **No production email provider** — noop adapter correctly reports non-delivery; real email requires separate approval.
3. **Dual auth DB track** — recovery SQL lives on full-schema S15; `dcmp_validation` auth track still separate.
4. Apply runner now expects **S15**; existing S14-only DBs need a controlled apply before “current”.
5. Ambiguous multi-org forgot without `organizationId` silently no-ops (by design for anti-enumeration); clients should send org hint when known.

---

## 16. Confirmation of safety boundaries

| Boundary | Confirmed |
| --- | --- |
| No RBAC / platform-admin / Milestone D / Phase 3 | Yes |
| No AWS / KMS / SES | Yes |
| No git add/commit/push/reset/clean/stash | Yes |
| No modification of S00–S14 content | Yes |
| No changes to protected DBs / roles outside S15 file | Yes |
| Working tree dirty/untracked preserved | Yes |

---

## 17. Recommendation

### **PASS WITH LIMITATIONS**

**Reasoning:** Both required endpoints are implemented, secured, contracted, and covered by meaningful MemoryAuthStore HTTP tests with green auth/DB regressions. Limitations are confined to **unapplied S15 on PostgreSQL**, **absent email provider**, and **deferred postgres auth regression** — not missing endpoint behavior on the primary test architecture.

**Do not treat full Master Plan Phase 2 as closed.** MP-P2-02d is ready for PO acceptance of C1 with the documented limitations.

**Next (requires explicit approval):** apply S15 on a new disposable DB and add postgres recovery integration; then Milestone C2 (RBAC) — **not started**.
