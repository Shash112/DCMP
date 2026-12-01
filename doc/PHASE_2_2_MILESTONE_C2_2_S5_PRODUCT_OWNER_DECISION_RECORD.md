# Phase 2.2 Milestone C2.2-S5 — Product Owner Decision Record

| Field | Value |
| --- | --- |
| Milestone | Phase 2.2 → Milestone C2.2 → **S5: Platform Authorization Boundary** |
| Record date | 2026-11-24 |
| **Approved at** | **2026-11-24** |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S5_PLATFORM_AUTHORIZATION_PREFLIGHT_REPORT.md` |
| Companion register | `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` |
| Design locks preserved | D-C22-01…07; S1–S4 approvals; D-C22-06 |
| **Product Owner decision status** | **APPROVED** |
| Implementation authorized | **S5-A only** under this record — `PlatformPermissionResolutionService`. S5-B+ require separate stage authorization. |

---

## D-C22-S5-IMPL — S5 staged implementation authorization

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** (S5-A only) |
| **Locked date** | 2026-11-24 |

### Authorized now (S5-A)

1. Record D-C22-S5-01…04 and security locks in this decision record and the C2.2 register.
2. Implement `PlatformPermissionResolutionService` resolving platform roles/permissions from platform RBAC tables only.
3. Focused unit tests and read-only PostgreSQL verification against existing data/privilege posture.
4. Execution report for S5-A.

### Explicit exclusions (not authorized)

- S5-B+ (`PlatformAuthGuard`, `PlatformPermissionsGuard`, `@RequirePlatformPermissions`, `GET /platform/me`, controllers)
- Test-only principal injection (deferred to a later stage under D-C22-S5-01 Option B)
- `/auth/support/*` Nest platform guards; SSA redesign
- Platform login, JWT minting, sessions, credentials
- Schema, SQL, migration, RLS, grant, catalogue, mapping, fixture creation/mutation
- Global `APP_GUARD`; admin product / platform role CRUD
- `.env` / AWS / KMS / Git operations

---

## D-C22-S5-01 — Platform authentication mechanism

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Choice** | **Option B** — test-harness platform principal only for later S5 authz proof stages; production platform authentication remains **fail-closed**. |

Real platform login/session/credential persistence is **not** authorized. Separate Product Owner authorization is required before Option A (or any production platform authn).

---

## D-C22-S5-02 — S5 pilot route and permission metadata

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Choice** | Pilot route: **`GET /api/v1/platform/me`**, **authentication-only**, returning platform identity, assigned platform role names, and effective platform permission keys. Permission-guard behavior will be exercised through **test-only routes** in a later stage (not S5-A). |

S5-A does **not** implement this route.

---

## D-C22-S5-03 — Support/SSA routes in S5 scope

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Choice** | Nest platform guards on **`/auth/support/*` are deferred**. SSA remains **mandatory** for support access to customer content. Platform role membership does **not** bypass SSA. |

---

## D-C22-S5-04 — Schema / credential persistence

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Choice** | **No** schema, SQL, grants, RLS, catalogue, mapping, credential, or session changes. Real platform login requires separate authorization. |

---

## Additional security locks (S5)

| Lock | Rule |
| --- | --- |
| Separate platform principal | Never derive platform principal context from customer `verifiedAuth`. |
| Platform resolver tables | Platform permission resolution uses **only** platform RBAC tables (`platform_admins`, `platform_admin_role_assignments`, `platform_roles`, `platform_role_permissions`, `platform_permissions`). |
| Namespace separation | Customer permissions never authorize platform routes; platform permissions never authorize customer routes; resolvers must not cross catalogues. |
| No cross-request cache | Per D-C22-03 — resolve per call; no JWT permission snapshots; no shared cache. |
| No global APP_GUARD | Local / opt-in guards only (when later stages authorize them). |
| SSA non-bypass | Platform role membership does not grant customer-content access without SSA. |
| Audit fail-closed | Audit/sink failures must not convert denials into allows (when denial audit is wired in later stages). |

---

## Stop

S5-A coding is authorized under this record. **Do not begin S5-B** without separate Product Owner authorization.
