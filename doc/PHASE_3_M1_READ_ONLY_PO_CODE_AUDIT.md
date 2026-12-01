# P3-M1 — Product Owner Read-Only Code Audit

| Field | Value |
| --- | --- |
| Audit date | 27 November 2026 |
| Mode | **READ-ONLY** (no tests executed; no DB/services/Git) |
| Authority under review | P3-M1 PO authorization + `doc/PHASE_3_M1_EXECUTION_REPORT.md` |
| Decision record | `doc/PHASE_3_M1_PRODUCT_OWNER_DECISION_RECORD.md` |
| Implementation performed by this audit | **None** (report file only) |

---

## 1. Executive verdict

**Implementation vs authorized scope: largely PASS on static code review.**  
Controller wiring, permission keys, trusted-tenant derivation, Zod allowlists, `TenantTransactionService` usage, branding merge intent, and fail-closed DB mapping match the approved design and the execution report’s implementation claims.

**Live acceptance evidence: NOT VERIFIED.** The execution report’s claim that the postgres suite was not run is consistent with the repository state (suite exists; this audit did not execute it). Cross-tenant RLS HTTP isolation and live catalogue permission behavior therefore remain **unproven in this review**.

**Does any finding block P3-M1 acceptance?**

| If acceptance requires… | Verdict |
| --- | --- |
| Code correctly implementing authorized controls (static) | **No hard code blocker** found |
| Live Postgres/RLS HTTP proof of the M1 checklist | **Yes — acceptance should stay conditional** until `organizations.controller.postgres.integration.spec.ts` is executed against `dcmp_c2_rbac` |

Recommended PO posture: **conditional acceptance** of the implementation slice, with live suite execution as the smallest next verification step (not a redesign).

---

## 2. Files and exact locations inspected

| Area | Path | Lines / focus |
| --- | --- | --- |
| Routes / guards | `apps/backend/src/modules/organizations/organizations.controller.ts` | L36–156 — four handlers |
| Module gate | `apps/backend/src/modules/organizations/organizations.module.ts` | L14–23 |
| App import | `apps/backend/src/app.module.ts` | OrganizationsModule import/registration |
| Service | `apps/backend/src/modules/organizations/organizations.service.ts` | full file — tx, merge, audit, errors |
| Errors | `apps/backend/src/modules/organizations/organizations.errors.ts` | L15–34 |
| DTOs | `apps/backend/src/modules/organizations/dto/organization-current.dto.ts` | full |
| Zod | `packages/validation-schemas/src/organization.schema.ts` | L7–59 |
| Types | `packages/shared-types/src/organization-profile.ts` | full |
| Permissions enum | `packages/shared-types/src/permissions.ts` | `CUSTOMER_SETTINGS_READ/UPDATE` |
| Trusted tenant | `apps/backend/src/database/tenant-context/trusted-tenant-from-auth.ts` | L19–65 |
| Tenant middleware | `apps/backend/src/common/middleware/tenant.middleware.ts` | L36–60 — untrusted headers |
| Tenant TX | `apps/backend/src/database/tenant-context/tenant-transaction.service.ts` | `run` + `set_config` |
| PermissionsGuard | `apps/backend/src/common/guards/permissions.guard.ts` | tenant + resolve + deny |
| Audit sink | `apps/backend/src/modules/auth/audit/auth-audit.service.ts` | L3–49 |
| AuthModule export | `apps/backend/src/modules/auth/auth.module.ts` | exports `AuthAuditService` |
| OpenAPI | `docs/DCMP_API_OpenAPI_v1.0.yaml` | PATCH current/branding + schemas |
| Unit tests | `.../organizations.service.unit.spec.ts` | full |
| Mocked HTTP | `.../organizations.controller.http.unit.spec.ts` | full |
| Postgres suite | `.../organizations.controller.postgres.integration.spec.ts` | setup + cases 1–10 |
| Execution report | `doc/PHASE_3_M1_EXECUTION_REPORT.md` | claims vs code |

---

## 3. Findings matrix

| ID | Topic | Class | Summary |
| --- | --- | --- | --- |
| F01 | Four endpoints registered | **PASS** | `GET/PATCH current`, `GET/PATCH branding` under `@Controller('organizations')`; global prefix yields `/api/v1/organizations/...` |
| F02 | Prisma-runtime gate | **PASS** | Controllers/providers empty unless `DCMP_PRISMA_RUNTIME=true` (same pattern as Roles) |
| F03 | DPoP + PermissionsGuard | **PASS** | Every handler: `@UseGuards(DpopBoundAuthGuard, PermissionsGuard)` |
| F04 | Permission keys | **PASS** | Read → `customer.settings.read`; patch → `customer.settings.update` |
| F05 | Trusted tenant derivation | **PASS** | Controller + guard use `trustedTenantFromVerifiedAuth`; conflicting `tenantClaim` fails closed; body/query org not used for authority |
| F06 | TenantTransactionService path | **PASS** | All reads/writes inside `tenants.run(tenant, …)` after `assertTrustedTenantContext` |
| F07 | Profile allowlist / privileged reject | **PASS** | Zod `.strict()` + refine; update data only `display_name`/`timezone`/`locale`/`updated_at` |
| F08 | Branding allowlist / logoUrl handling | **PASS** | Strict Zod; `logoUrl` → `organizations.logo_url`; other keys under `settings.branding`; sibling settings keys preserved on merge |
| F09 | DB failure → 503 | **PASS** (code) | Non-`OrganizationsHttpException` → `databaseFailure` (HTTP 503) |
| F10 | Audit categories & emission | **PASS** with noted semantics | In-process `ORG_PROFILE_UPDATE` / `ORG_BRANDING_UPDATE` after successful TX; fail-open; **not** durable `audit_logs` |
| F11 | Audit completeness risk | **GAP** (accepted design) | Successful commit can lack audit if sink throws or process dies post-commit |
| F12 | Unit branding **write** merge test | **GAP** | Unit suite rejects bad branding but does not assert successful merge preserves unrelated settings |
| F13 | Mocked HTTP coverage | **PASS** with limits | Guards/validation/spoof/deny exercised; service/DB/RLS mocked; no successful branding HTTP assertion |
| F14 | Live Postgres suite | **NOT VERIFIED** | Suite inspectable; not executed in delivery or this audit |
| F15 | Postgres suite isolation depth | **GAP** (test design) | Case 6 proves Org A≠Org B profile id/name side-effect; branding cross-tenant mutation not directly asserted |
| F16 | Execution report honesty | **PASS** | Report correctly separates mocked pass vs live not-run; matches code structure |
| F17 | Timezone semantic validation | **GAP** (minor) | Timezone is length-bounded string, not IANA validation — within allowlist spirit; not a privilege bypass |

---

## 4. Evidence — tenant derivation

**PASS.**

1. `TenantMiddleware` (`tenant.middleware.ts` L49–57) only records **untrusted** `tenantClaim` from headers/slug; does not authorize.
2. `trustedTenantFromVerifiedAuth` (`trusted-tenant-from-auth.ts` L41–48) throws if `claimedOrganizationId` ≠ `verified.organizationId`.
3. Optional `requestedOrganizationId` mismatch also fails closed (L49–56); P3-M1 controllers **do not** pass body org ids into this option.
4. Controllers (`organizations.controller.ts` L52–54, 89–91, 111–113, 152–154) always build tenant from `req.verifiedAuth` + `req.tenantClaim` for spoof detection only.
5. `PermissionsGuard` independently derives trusted tenant before permission resolution (same helper), so spoofing fails at guard with tenant-mismatch/403 path before service work.
6. Service queries always filter/update by `tenant.organizationId` from trusted context, inside `TenantTransactionService.run` (GUC + RLS).

**No path inspected allows body/query/header to select tenant authority.**

---

## 5. Evidence — authorization

**PASS (static).**

| Endpoint | Guard stack | `@RequirePermissions` |
| --- | --- | --- |
| GET current | DPoP + PermissionsGuard | `allOf` `[CUSTOMER_SETTINGS_READ]` |
| PATCH current | same | `allOf` `[CUSTOMER_SETTINGS_UPDATE]` |
| GET branding | same | `allOf` `[CUSTOMER_SETTINGS_READ]` |
| PATCH branding | same | `allOf` `[CUSTOMER_SETTINGS_UPDATE]` |

`OrganizationsModule` imports `AuthorizationModule` + `AuthModule` when prisma runtime is on, enabling `PermissionsGuard` and `AuthAuditService` DI.

**NOT VERIFIED live:** whether fixture users’ catalogue mappings yield expected allow/deny on `dcmp_c2_rbac` (postgres suite case 5 would prove this when run).

---

## 6. Evidence — validation

**PASS.**

| Control | Location |
| --- | --- |
| Profile patch strict allowlist | `PatchOrganizationCurrentSchema` `.strict()` + non-empty refine (`organization.schema.ts` L37–51) |
| Branding patch strict allowlist | `OrganizationBrandingSchema.strict()` + non-empty refine (L7–17, L55–58) |
| Service parse before TX | `parseCurrentPatch` / `parseBrandingPatch` (`organizations.service.ts` L246–271) — validation errors thrown **before** `tenants.run` |
| Profile writes only allowlisted columns | L91–99 — no `status`/`org_code`/billing/deleted fields |
| Response DTO shape | `organization-current.dto.ts` / `organization-profile.ts` — status read-only on profile view |

Unknown keys (`status`, `billingAccountId`, nested `branding`, `customCss`) fail Zod strict → 400 via `OrganizationsErrors.validation`.

---

## 7. Evidence — transaction handling

**PASS.**

- Every method calls `assertTrustedTenantContext` then `this.tenants.run(tenant, …)`.
- `TenantTransactionService.run` sets `app.current_organization_id` with `set_config(..., true)` on the interactive transaction client before domain queries.
- Profile update and branding multi-table writes (org logo + settings) occur in a **single** `tenants.run` callback → one transaction.
- Unexpected errors map to HTTP **503** (`organizations.errors.ts` L29–34; `rethrowServiceError` L349–359). Domain `OrganizationsHttpException` (404/400) rethrown unchanged.

---

## 8. Evidence — branding JSON merge and logoUrl

**PASS** (with minor observations).

| Behavior | Code |
| --- | --- |
| Clone root settings object | L183–185 |
| Clone prior `settings.branding` object | L187–192 |
| Apply only non-logo allowlisted keys | L174–176, L194–196 |
| Strip `logoUrl` from settings branding | L197–198 |
| Preserve sibling keys (e.g. `other`) | Root object spread before writing `branding` |
| `logoUrl` column write | L167–171 → `organizations.logo_url` |
| Logo-only without settings row | L207–215 — create skipped when no settings keys and no prior branding |
| Read path filters allowlist; drops `customCss`/`extra` | `readBrandingSettings` L307–322; unit test asserts |

**Observations (non-blocking):**

- If a settings row **already exists**, a logo-only PATCH still **updates** that row (L202–206), possibly materializing `branding: {}` when none existed — sibling keys remain.
- Read fallback `logoUrl: logoUrl ?? settings.logoUrl` (L301) can surface legacy settings-stored logo if column null; writes do not keep logo in JSON.

**GAP in tests:** no unit assertion that a successful `patchBranding` write preserves a sibling key such as `other` (implementation supports it; untested).

---

## 9. Evidence — audit behavior

| Question | Answer | Class |
| --- | --- | --- |
| Which events? | `ORG_PROFILE_UPDATE`, `ORG_BRANDING_UPDATE` via `AuthAuditService.record` | **PASS** |
| Every successful sensitive update? | Yes — called after successful `tenants.run` for both patch methods (L116–121, L234–239) | **PASS** |
| Audit sink failure? | `safeAudit` catch → warn log; **does not** roll back or fail the request | **PASS** vs report (“fail-open”) |
| Before or after data change? | **After** transaction success (post-commit relative to `tenants.run`) | **PASS** (clear) |
| Successful update with no audit? | **Yes possible** if sink throws, or crash between commit and `safeAudit` | **GAP** (by design of fail-open + post-commit) |
| In-process vs durable? | **In-process only** (`events[]` + logger). **No** `audit_logs` / `security_events` writes in P3-M1 code | **PASS** vs report risk #3 |

Unit test asserts `ORG_PROFILE_UPDATE` on successful profile patch. **No** unit assertion for `ORG_BRANDING_UPDATE` or sink-failure fail-open.

---

## 10. Test coverage limitations

### 10.1 Executed per execution report (not re-run here)

| Suite | Class | What it genuinely exercises | Missing |
| --- | --- | --- | --- |
| `organizations.service.unit.spec.ts` | Mocked | Mapping, strict reject, profile audit, branding read filter, 503 mapping | Successful branding write/merge; branding audit; audit fail-open |
| `organizations.controller.http.unit.spec.ts` | Mocked Nest HTTP | Real `PermissionsGuard` + overridden DPoP stub; mocked resolver keys; Zod via stubbed service patches; 401/403/spoof/400 | Real Prisma/RLS; real S1 catalogue; successful branding HTTP; DPoP crypto |

This audit **did not re-execute** those suites → execution-report pass counts are **NOT VERIFIED** here; only that the tests exist and appear consistent with “mocked” claims.

### 10.2 PostgreSQL suite (inspected, not run) — **NOT VERIFIED**

File: `organizations.controller.postgres.integration.spec.ts`

**Setup (when run against intended DB):**

- Env: `NODE_ENV=test`, `DCMP_PRISMA_RUNTIME=true`, `DATABASE_URL` must be `dcmp_app` @ `dcmp_c2_rbac`.
- Real `PrismaService`, `TenantTransactionService`, `CustomerPermissionResolutionService`, `PermissionsGuard`, `OrganizationsService`.
- `DpopBoundAuthGuard` **overridden** with `TestVerifiedAuthGuard` (injects `verifiedAuth`) — **not** full login/DPoP proof.
- Temporarily assigns `ORG_OWNER` to ADMIN_A for `customer.settings.update` (test-only `user_roles` write; product APIs remain consume-only).
- Restores Org A profile fields; deletes Org A `organization_settings`; removes temporary owner role when it created one.

**What it would prove if green:**

| Case | Proof |
| --- | --- |
| 1–3 | Live read/update profile & branding under RLS GUC path |
| 4–5 | 401 missing auth; 403 employee read; 403 ORG_ADMIN-without-OWNER update |
| 6 | Org A responses are Org A; Org A profile patch does not change Org B displayName |
| 7 | Spoofed tenantClaim → 403 with live guard |
| 8–9 | Validation rejects status/privileged/malformed; status unchanged after reject |
| 10 | `$transaction` fault → 503 (guard/service fail-closed) |

**What it would still not prove:**

- Production DPoP login path (guard overridden).
- Direct Org-A→Org-B branding overwrite attempt beyond side-effect check on Org B **profile** name (F15).
- Durable `audit_logs` persistence.

---

## 11. Execution report vs implementation mismatches

| Report claim | Code reality | Mismatch? |
| --- | --- | --- |
| Four endpoints + permissions | Confirmed | **No** |
| Strict Zod allowlists | Confirmed | **No** |
| logoUrl column + settings.branding merge | Confirmed | **No** |
| TenantTransactionService + RLS path | Confirmed in code | **No** |
| Audit in-process fail-open | Confirmed; post-commit | **No** (ordering detail not emphasized in report, but consistent) |
| No durable audit_logs | Confirmed | **No** |
| Unit 6/6 + mocked HTTP 7/7 executed | Tests exist; **this audit did not re-run** | Report pass counts **NOT VERIFIED** here |
| Postgres NOT RUN | Suite present; unreachable DB claimed | **Consistent** with “not verified live” |
| Prohibited ops not performed | No schema/S5-D/platform APIs in P3-M1 paths inspected | **No contradiction found** |

**No material false claim** that the code implements live RLS proof was found — the report explicitly disclaims it.

---

## 12. Acceptance blockers

| Finding | Blocks acceptance? |
| --- | --- |
| Missing live postgres/RLS HTTP evidence | **Blocks unconditional acceptance**; does **not** invalidate static implementation review |
| Post-commit fail-open audit gap | **No** — matches authorized “existing in-process mechanism”; disclose residual risk |
| Missing unit merge-write / branding-audit assertions | **No** — test GAP, not authz defect |
| Weak branding cross-tenant assertion in postgres case 6 | **No** for code correctness; strengthen when suite is run |
| Non-IANA timezone strings | **No** — not a tenant/authz bypass |

**Overall:** No static defect found that violates the authorized P3-M1 security controls. **Live isolation/permission evidence remains the open acceptance gate.**

---

## 13. Smallest recommended remediation

1. **When validation Postgres is already available (without this audit starting services):** run  
   `pnpm --filter @dcmp/backend test:p3:m1:postgres`  
   and record results in a short addendum — **highest value**.
2. **Optional small test hardening (separate coding auth):**  
   - Unit: successful `patchBranding` preserves sibling settings key + emits `ORG_BRANDING_UPDATE`.  
   - Unit: audit sink throw does not fail patch.  
   - Postgres case 6: assert Org B branding unchanged after Org A branding patch.
3. **No schema, S5-D, or P3-M2 work** required to close P3-M1 design gaps found here.

---

## 14. Safeguards honored

- Read-only inspection only
- Only created this audit report
- No source/test edits; no test execution; no DB/service/Git/AWS/env operations
- Dirty/untracked files preserved; P3-M2 not begun

---

## 15. Stop

Audit complete. Awaiting Product Owner review.
