# Phase 2.2 Milestone C2.2-S4 — Product Owner Decision Record

| Field | Value |
| --- | --- |
| Milestone | Phase 2.2 → Milestone C2.2 → **S4: Authenticated User Context and Effective Permissions** |
| Record date | 2026-11-24 |
| **Approved at** | **2026-11-24** |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S4_AUTH_ME_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| Companion register | `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` |
| Design locks preserved | D-C22-01…07; S1–S3 approvals |
| **Product Owner decision status** | **APPROVED** |
| Implementation authorized | **Yes** — within D-C22-S4-IMPL / D-C22-S4-01…03 |

---

## D-C22-S4-IMPL — S4 implementation authorization

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |

### Authorized scope

1. Enrich `GET /api/v1/auth/me` with assigned customer role names and effective permission keys.
2. Additive S1 method returning `{ roles, permissions }` in one `TenantTransactionService` transaction.
3. Authn-only protection via `DpopBoundAuthGuard` (no `PermissionsGuard`).
4. Fail closed HTTP 503 when Prisma resolution is unavailable.
5. Typed DTO / OpenAPI for the locked five-field contract.
6. Focused unit + `dcmp_c2_rbac` integration tests; authn regression preserved.

### Explicit exclusions

- S5 platform authz; global `APP_GUARD`; role write APIs; separate permissions endpoint
- JWT permission snapshots; schema/SQL/RLS/catalogue/fixture/password changes
- Durable audit; S3 contract changes; `.env`; AWS/KMS; Git operations

---

## D-C22-S4-01 — `/auth/me` response DTO

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |

Preserve `sub`, `orgId`, `sid`. Add `roles: string[]` and `permissions: string[]`.  
No email, display name, role objects, platform fields, or internal columns.  
Sorted ascending. Empty arrays only after successful membership + successful empty resolution.  
Controller returns the data object; global interceptor supplies the envelope.

---

## D-C22-S4-02 — Endpoint protection

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |

`/api/v1/auth/me` remains authentication-only (`DpopBoundAuthGuard`).  
Do **not** add `PermissionsGuard` or `@RequirePermissions`.

---

## D-C22-S4-03 — Prisma unavailable behavior

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |

When `DCMP_PRISMA_RUNTIME` is disabled or the resolution provider is unavailable: HTTP **503**.  
Never return empty `roles`/`permissions` as a successful substitute.  
Do not fail application bootstrap solely because Prisma runtime is disabled.  
DB/transaction failures retain S1 `DATABASE_FAILURE` → 503. Authn failures remain 401; membership/tenant failures remain fail-closed 403.

---

## Stop

S4 coding authorized only under this record. Do **not** begin S5 without separate authorization.
