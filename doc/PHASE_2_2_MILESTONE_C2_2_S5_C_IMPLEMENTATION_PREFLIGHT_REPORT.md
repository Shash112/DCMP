# Phase 2.2 Milestone C2.2-S5-C — Implementation Preflight Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** inspection and planning |
| Milestone stage | C2.2 → S5-C — Formal test-harness platform principal + `GET /api/v1/platform/me` |
| Prior stages | S5-A **PASS WITH LIMITATIONS**; S5-B **PASS WITH LIMITATIONS** |
| Design locks preserved | D-C22-01…07; S1–S4; D-C22-S5-01…04; D-C22-S5-B-01…04 |
| Implementation | **Not performed / not authorized by this document** |
| **Executive verdict** | **READY WITH CONDITIONS** |

---

## 1. Executive verdict

### **READY WITH CONDITIONS**

S5-A/S5-B provide the resolver and `PlatformPermissionsGuard` needed for a platform-only `/platform/me` pilot and a formal **test-only** principal establishment path. Architecture can mirror customer S4 (`GET /auth/me` + Nest `overrideGuard` / test harness) without rewriting customer auth.

**Conditions before S5-C coding authorization:**

1. Product Owner must decide whether S5-C accepts **mock/fail-closed-only** live HTTP proof under unchanged **D-C22-S5-04**, **or** authorize a **controlled `dcmp_app` SELECT** carve-out (revises D-C22-S5-04) plus optional platform-admin fixtures — see §8 / §10.
2. Product Owner must lock the **`/platform/me` response DTO** and authn-only protection (already directionally locked by D-C22-S5-02; confirm exact fields) — see §10 **D-C22-S5-C-01**.
3. Product Owner must lock the **formal harness design** (Nest-only, `NODE_ENV=test`, no HTTP header principal) — see §10 **D-C22-S5-C-02**.
4. Confirm S5-C **excludes** production platform login, SSA/support Nest guards, `APP_GUARD`, and catalogue/mapping mutation.

Without a D-C22-S5-04 carve-out, S5-C can still ship harness + controller + mocked Nest HTTP tests and prove production fail-closed / privilege-deny, but **cannot** claim a live PostgreSQL allow-path for `/platform/me`.

This preflight **does not authorize** S5-C coding.

---

## 2. Current-state findings

### 2.1 Platform path (ready to extend)

| Component | State |
| --- | --- |
| `PlatformPermissionResolutionService` | Live — `{ roles, permissions }` from platform tables only |
| `@RequirePlatformPermissions` / `PlatformPermissionsGuard` | Live — requires `req.verifiedPlatformAuth`; source allowlist = `test_harness` only |
| `PlatformAdminModule` | Exports resolver + guard when `DCMP_PRISMA_RUNTIME=true`; **no controllers** |
| `VerifiedPlatformAuthContext` | `{ adminId, source: 'test_harness' }` |
| Formal Nest harness guard | **Absent** (deferred by D-C22-S5-B-01) |
| `GET /api/v1/platform/me` | **Absent** |

### 2.2 Customer reference patterns (do not rewrite)

| Pattern | Relevance to S5-C |
| --- | --- |
| `GET /auth/me` + `AuthMeResponseDto` | Template for authn-only self-context: `sub`/`roles`/`permissions` (+ org/session for customers) |
| S4 Nest integration | `Test.createTestingModule` + `overrideGuard(DpopBoundAuthGuard)` with **test-local** `TestVerifiedAuthGuard` |
| `DpopBoundAuthGuard` | Customer-only; must never mint `verifiedPlatformAuth` |
| Customer `PermissionsGuard` | Unchanged; platform-only principal already fails closed (S5-B reciprocity) |

### 2.3 Database privilege posture (blocking for live allow-path)

| Fact | Evidence |
| --- | --- |
| `dcmp_app` `SELECT` on all five platform RBAC tables = **false** | S5-A Postgres suite; C2.1a/C2.1b posture |
| Live resolve → `42501` → S5-A `DATABASE_FAILURE` (503) | Observed |
| Platform mappings exist (S18) | Catalogue/mappings seeded; not readable by app role |
| Platform-admin identity fixtures on `dcmp_c2_rbac` | **Not authorized / not assumed present** |
| **D-C22-S5-04** | Forbids schema/SQL/grants/RLS/catalogue/mapping/credential/session/fixture changes |

### 2.4 Locked decisions that constrain S5-C

| Lock | Implication for S5-C |
| --- | --- |
| **D-C22-S5-01** Option B | Production platform authn remains fail-closed; harness only for proof |
| **D-C22-S5-02** | Pilot = `GET /api/v1/platform/me`, **authentication-only** (no `PlatformPermissionsGuard` on this route) |
| **D-C22-S5-03** | No `/auth/support/*` Nest platform guards; SSA mandatory |
| **D-C22-S5-04** | No grants/fixtures unless PO revises |
| **D-C22-S5-B-01** | Formal harness is the S5-C deliverable (not HTTP header injection) |
| **D-C22-S5-B-03** | Mock allow-path was OK for S5-B; S5-C live allow-path is a **new** decision |

---

## 3. Exact proposed S5-C scope

### In scope (recommended minimum)

1. **Formal test-only platform principal establishment** for Nest integration tests (see §5.A).  
2. **`GET /api/v1/platform/me`** controller + DTO in `PlatformAdminModule` (authn-only; S5-A resolver).  
3. Unit + Nest HTTP integration tests (mocked resolver and/or fail-closed live DB).  
4. Production fail-closed proofs (harness unavailable when `NODE_ENV !== 'test'`).  
5. Cross-namespace HTTP/unit proofs (customer vs platform).  
6. Decision record / register / execution report updates when coding is authorized.

### Out of scope (explicit exclusions)

- Production platform authentication, JWT minting, sessions, credentials  
- `@RequirePlatformPermissions` on `/platform/me` (authn-only per D-C22-S5-02)  
- Test-only **permission** routes (optional later; not required for S5-C minimum)  
- `/auth/support/*` / SSA changes  
- Global `APP_GUARD`  
- Customer guard rewrites  
- Admin product / platform role CRUD  
- Silent grant/SQL/fixture changes under D-C22-S5-04  

---

## 4. Proposed architecture

```
Nest HTTP (test module or app with prisma runtime)
  → PlatformTestHarnessAuthGuard  [NODE_ENV=test ONLY; test-local static principal]
       sets req.verifiedPlatformAuth = { adminId, source: 'test_harness' }
  → PlatformMeController.getMe()
       requires verifiedPlatformAuth
       calls PlatformPermissionResolutionService.resolveEffectivePlatformPermissions
       returns PlatformMeResponseDto
```

Production / non-test:

- No harness activation.  
- No production `PlatformAuthGuard`.  
- Requests without a principal → **401**.  
- If somehow wired with real Prisma and no grants → resolver **503** fail-closed (already proven).

`PlatformPermissionsGuard` remains available for **other** routes later; **not** attached to `/platform/me` in S5-C (D-C22-S5-02).

---

## 5. Deliverable designs

### 5.A Formal platform test-harness authentication

| Property | Recommendation |
| --- | --- |
| Mechanism | Nest `CanActivate` used **only** via `Test.createTestingModule(...).overrideGuard(...)` or a test-only provider that **throws/refuses** unless `process.env.NODE_ENV === 'test'` |
| Principal source | Static fields on the test class (e.g. `PlatformTestHarnessAuthGuard.next = { adminId, source: 'test_harness' }`) set by the **test process**, never by request headers/query/body |
| Forbidden | Ordinary HTTP headers (`X-Platform-Admin-Id`, etc.), client JWT claims, mapping from `verifiedAuth` |
| Independence | Does not call `DpopBoundAuthGuard` or customer session store |
| Production fail-closed | Unit test: constructing/activating harness when `NODE_ENV !== 'test'` throws or returns deny; AppModule must not register harness as default platform auth |
| Placement | Prefer **test-file-local class** (like S4 `TestVerifiedAuthGuard`) **plus** optional shared helper under `__tests__/` — avoid shipping an always-imported production bypass. If a shared Nest provider is needed, gate with `NODE_ENV === 'test'` at module import **and** at `canActivate`. |

**Proof that production platform auth remains fail-closed:**

1. No production module exports a platform login/JWT path.  
2. Harness refuses non-test env.  
3. `/platform/me` without principal → 401.  
4. Customer DPoP / `verifiedAuth` alone → 401 on `/platform/me`.

### 5.B `GET /api/v1/platform/me`

| Item | Recommendation |
| --- | --- |
| Path | `GET /api/v1/platform/me` under `PlatformAdminModule` |
| Protection | Authn-only: require `verifiedPlatformAuth` (via harness in tests; fail-closed in production). **Do not** apply `PlatformPermissionsGuard` / `@RequirePlatformPermissions` on this route (D-C22-S5-02). |
| Data | S5-A `resolveEffectivePlatformPermissions({ adminId })` only |
| Ordering | Sorted `roles` and `permissions` (already from S5-A) |
| Fail closed | Missing principal → 401; S5-A missing/inactive admin → 403; DB/privilege → 503; Prisma runtime off → 503 (mirror S4) |
| No | `orgId`, tenant GUC, customer roles/permissions, email/displayName unless PO expands DTO, JWT snapshots, cross-request cache |

#### Recommended minimal DTO (`PlatformMeResponseDto`)

Parallel to customer `/auth/me`, without org/session:

| Field | Type | Meaning |
| --- | --- | --- |
| `sub` | `string` (UUID) | Platform admin id (`adminId`) |
| `roles` | `string[]` | Assigned platform role names (sorted) |
| `permissions` | `string[]` | Effective `platform.*` keys (sorted) |

**Optional (not recommended for minimal S5-C):** `sid` (no platform session yet under Option B) — omit.  
**Avoid:** `email`, `displayName`, customer fields, internal columns.

Envelope: existing `ResponseTransformInterceptor` `{ success, data, meta }`.

---

## 6. Database access dependency

### Can S5-C provide a meaningful **live** allow-path without revising D-C22-S5-04?

**No.** With current `dcmp_app` posture, any live call into S5-A fails closed with privilege denial. Harness can establish a principal, but the endpoint cannot return successful roles/permissions from PostgreSQL.

### Tables / columns the resolver needs (read-only)

| Table | Columns used (logical) |
| --- | --- |
| `platform_admins` | `id`, `is_active` |
| `platform_admin_role_assignments` | `admin_id`, `role_id` |
| `platform_roles` | `id`, `name` |
| `platform_role_permissions` | `role_id`, `permission_id` |
| `platform_permissions` | `id`, `key` |

Nested Prisma reads require **table-level SELECT** on these five tables (column-level SELECT alone is awkward with Prisma joins and is not the current grant model).

### Minimum controlled read access (if PO revises D-C22-S5-04)

| Approach | Assessment |
| --- | --- |
| **A. `GRANT SELECT` on the five platform RBAC tables to `dcmp_app`** | Smallest practical for Prisma resolver; **no INSERT/UPDATE/DELETE**; keep mapping mutation on migrator/platform_admin only |
| **B. SECURITY DEFINER function** returning roles/permissions for an admin id | Narrower surface, but new SQL object + EXECUTE grant; higher design/review cost; still revises D-C22-S5-04 |
| **C. Run Nest tests as `dcmp_platform_admin`** | Conflicts with established `dcmp_app`-only Prisma runtime identity checks; **not recommended** |

**Recommended if live allow-path is required:** Approach **A**, with acceptance probes proving INSERT/UPDATE/DELETE remain false and catalogues unchanged.

### Also required for live allow-path (separate from grants)

Even with SELECT grants, tests need at least one **active** `platform_admins` row with role assignments on `dcmp_c2_rbac`. That implies **authorized fixtures** (also currently forbidden by D-C22-S5-04 / S5 exclusions). Treat fixture authorization as part of the same PO decision package.

### What cannot be proven without this access

- Live HTTP 200 from `/platform/me` with real role/permission arrays  
- Live inactive/missing admin distinction via DB (privilege deny collapses to 503 before row semantics)  
- End-to-end “harness principal → graph resolve → DTO” on PostgreSQL  

**Still provable without grants:** harness unit behavior; Nest HTTP with **mocked** resolver; missing principal 401; customer principal rejected; production harness refuse; privilege-deny 503 regression.

---

## 7. Test matrix

| # | Case | Layer | Live PG? |
| --- | --- | --- | --- |
| T1 | Harness sets valid `verifiedPlatformAuth` in test | Unit / Nest | No |
| T2 | Harness refuses / fails when `NODE_ENV !== 'test'` | Unit | No |
| T3 | Harness does not read headers/query/body for principal | Unit | No |
| T4 | Harness does not populate `verifiedAuth` | Unit | No |
| T5 | `GET /platform/me` missing principal → 401 | Nest (mock or live) | Optional |
| T6 | Customer `verifiedAuth` only → 401 on `/platform/me` | Nest | Optional |
| T7 | Valid harness + **mocked** resolver → 200 DTO | Nest | **Mocked allow-path** |
| T8 | Malformed principal → 403 | Nest / unit | No |
| T9 | Resolver missing/inactive admin → 403 | Unit (+ Nest mock) | Live only if grants+fixtures |
| T10 | Resolver DB/privilege failure → 503 | Nest live | **Privilege-deny** (already possible) |
| T11 | Response has no customer org/roles; permissions all `platform.*` | Nest mock | No |
| T12 | Stable sorted roles/permissions | Unit / Nest mock | No |
| T13 | Platform principal on customer `/roles` or `PermissionsGuard` → deny | Unit / Nest | Existing + extend |
| T14 | No cross-request cache on repeated `/platform/me` | Unit / Nest mock | No |
| T15 | Production path has no platform login / APP_GUARD | Review + unit | No |
| T16 | S1–S4 + S5-A/S5-B regression | Existing suites | As today |
| T17 | (Conditional) Live allow-path 200 with real graph | Nest + PG | **Requires D-C22-S5-04 carve-out + fixtures** |

Clearly label T7 as **mocked**; T10 as **privilege-deny**; T17 as **live allow-path** only if authorized.

---

## 8. Security risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Harness becomes production bypass | Hard `NODE_ENV === 'test'` gate; prefer test-file-local override; never register as default AppModule platform auth |
| Header-based principal spoofing | Harness ignores all client headers; document forbidden patterns |
| Confusion with customer DPoP | Separate request field; never map `verifiedAuth` → platform |
| Grant expansion minting platform writes | If SELECT granted: verify no INSERT/UPDATE/DELETE; no EXECUTE on mapping seeders |
| SSA bypass via platform me | `/platform/me` returns platform self-context only; no customer content; SSA unchanged |
| Empty success on DB deny | Preserve S5-A 503; never return empty arrays as success for privilege failure |
| APP_GUARD accidental enable | Local `@UseGuards` only |

---

## 9. Explicit exclusions

S5-C preflight / future coding authorization must **not** include by default:

- Real platform login / JWT / sessions / credentials  
- Permission-guarded product APIs beyond authn-only `/platform/me`  
- Support Nest platform guards / SSA redesign  
- Catalogue/mapping edits; role CRUD; admin product UI  
- Silent SQL/grants/fixtures without a recorded D-C22-S5-04 revision  
- Global `APP_GUARD`; `.env`; AWS/KMS; Git operations  

---

## 10. Required Product Owner decisions

Recommendations are **not** approved until locked.

### D-C22-S5-C-01 — `/platform/me` DTO and protection

| Field | Value |
| --- | --- |
| **Question** | Exact response fields and route protection for `GET /api/v1/platform/me`? |
| **Recommended choice** | Authn-only; DTO `{ sub, roles, permissions }` (no email/org/sid); no `PlatformPermissionsGuard` on this route. |
| **Security / product impact** | Matches D-C22-S5-02; minimal PII; clear customer parallel without tenant fields. |
| **Simpler alternative** | `{ sub, permissions }` only (drops role names — weaker vs locked S5-02 intent). |

### D-C22-S5-C-02 — Formal harness packaging

| Field | Value |
| --- | --- |
| **Question** | Test-file-local override only vs shared Nest provider gated by `NODE_ENV=test`? |
| **Recommended choice** | **Test-file-local** (S4 pattern) + shared helper types if needed; no production module registration. |
| **Impact** | Minimizes bypass surface. |
| **Simpler alternative** | Shared `__tests__` helper class imported only by specs. |

### D-C22-S5-C-03 — Live PostgreSQL allow-path vs mock/fail-closed S5-C

| Field | Value |
| --- | --- |
| **Question** | Must S5-C prove live `/platform/me` 200 against PostgreSQL, or is Nest-mock allow-path + privilege-deny 503 sufficient? |
| **Recommended choice (if schedule/security first)** | Accept **mock allow-path + fail-closed live deny** for S5-C coding under unchanged D-C22-S5-04; schedule live allow-path as **S5-D** after grant+fixture auth. |
| **Alternative (if live proof required now)** | Authorize **D-C22-S5-C-04** carve-out before or with S5-C coding. |
| **Impact** | Without carve-out, no live graph success claim. |

### D-C22-S5-C-04 — Controlled read path (revises D-C22-S5-04) — **only if live allow-path required**

| Field | Value |
| --- | --- |
| **Question** | Authorize `GRANT SELECT` on the five platform RBAC tables to `dcmp_app` (and authorized platform-admin fixtures on `dcmp_c2_rbac`)? |
| **Recommended choice** | **Yes, SELECT-only** on those five tables + minimal fixture seed under separate SQL authorization; prove no write grants; do **not** grant mapping mutation. |
| **Security impact** | Enables runtime platform authz reads; expands `dcmp_app` beyond C2.1a “no platform_*” posture — must be explicit and audited. |
| **Simpler alternative** | Defer; keep D-C22-S5-04 intact; S5-C mock-only. |
| **Note** | Must be recorded as an explicit revision/carve-out of **D-C22-S5-04**, not a silent override. |

---

## 11. Exact implementation stages (after coding authorization)

### S5-C-1 — Formal harness (test-only)

- Documented test-local `PlatformTestHarnessAuthGuard` (or equivalent)  
- Unit proofs: test-only, no headers, no customer mapping, non-test refuse  

### S5-C-2 — `GET /platform/me`

- Controller + DTO in `PlatformAdminModule`  
- Authn-only principal check; S5-A resolve; fail-closed errors  
- OpenAPI annotations consistent with `/auth/me`  

### S5-C-3 — Nest HTTP tests

- Mocked allow-path 200  
- Missing/customer principal deny  
- Optional live privilege-deny 503  

### S5-C-4 — (Conditional) Live allow-path

- Only if D-C22-S5-C-04 approved: apply SELECT grants + fixtures under separate SQL auth; prove 200 + inactive/missing semantics  

### S5-C-5 — Regression + execution report

- S1–S4, S5-A/B suites green; typecheck/lint/build  

---

## 12. Explicit authorization boundary

| This preflight allows | This preflight forbids |
| --- | --- |
| Planning and PO decision requests for S5-C | Any S5-C application/test/SQL coding |
| Documenting D-C22-S5-04 tension | Silently granting SELECT or seeding fixtures |
| Recommending DTO/harness designs | Treating recommendations as locked |
| Preserving S5-A/B / S1–S4 | Production platform login; APP_GUARD; SSA changes |

**S5-C coding requires a separate Product Owner implementation authorization** after §10 locks (especially D-C22-S5-C-03 / optional C-04).

---

## Final verdict

### **READY WITH CONDITIONS**

Technically ready to seek Product Owner locks on DTO/harness packaging and, critically, whether live PostgreSQL allow-path (and thus a D-C22-S5-04 carve-out) is in S5-C scope. Without that carve-out, S5-C remains implementable as **harness + authn-only `/platform/me` + mocked Nest allow-path + live fail-closed**, but not as a full live authorization E2E.

---

## Stop

Preflight complete. **Do not** implement S5-C until separately and explicitly authorized.
