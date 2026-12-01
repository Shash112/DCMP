# Phase 2.2 Milestone C2.2-S5-C — Product Owner Decision Record

| Field | Value |
| --- | --- |
| Milestone | Phase 2.2 → Milestone C2.2 → **S5-C: Formal test harness + `GET /api/v1/platform/me`** |
| Record date | 2026-11-24 |
| **Approved at** | **2026-11-24** |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S5_C_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| Companion register | `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` |
| Design locks preserved | D-C22-01…07; S1–S4; D-C22-S5-01…04; D-C22-S5-B-01…04; S5-A/S5-B |
| Preflight verdict accepted | **READY WITH CONDITIONS** |
| **Product Owner decision status** | **APPROVED** |
| Implementation authorized | **Yes** — S5-C only under this record (D-C22-S5-C-IMPL) |

---

## D-C22-S5-C-IMPL — S5-C implementation authorization

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |

### Authorized scope

1. Formal **test-file-local** Nest platform harness (or override) establishing `verifiedPlatformAuth` in the test process only.
2. Authentication-only **`GET /api/v1/platform/me`**.
3. Approved DTO **`{ sub, roles, permissions }`** (D-C22-S5-C-01).
4. Mocked Nest HTTP allow-path tests (200 with approved DTO).
5. Live PostgreSQL **privilege-deny** regression (503).
6. Production fail-closed and customer/platform principal-separation tests.
7. S1–S4 and S5-A/S5-B regression.
8. Typecheck, lint, and build validation.
9. S5-C execution report.

Roles and permissions for `/platform/me` must come **only** from S5-A `PlatformPermissionResolutionService`.

### Explicit exclusions

- Production platform authentication, JWTs, sessions, and credentials
- `PlatformPermissionsGuard` / `@RequirePlatformPermissions` on `/platform/me`
- Global `APP_GUARD`
- Support routes and SSA changes
- Customer guard rewrites
- Database grants, SQL, schema, RLS, fixtures, catalogues, or mappings
- SECURITY DEFINER platform read helpers
- AWS/KMS, `.env` changes, and Git operations
- **S5-D** or any live PostgreSQL platform graph allow-path work

---

## D-C22-S5-C-01 — Platform self-context DTO and protection

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |

### Approved rules

`GET /api/v1/platform/me` must:

1. Be **authentication-only**.
2. Require a valid `verifiedPlatformAuth` principal.
3. **Not** use `PlatformPermissionsGuard` or `@RequirePlatformPermissions`.
4. Return exactly: **`{ sub, roles, permissions }`**.
5. Use `sub` as the platform administrator UUID.
6. Use `roles` for assigned platform role names.
7. Use `permissions` for effective platform permission keys.
8. Return stable, sorted arrays.
9. Exclude organization, customer roles, customer permissions, email, display name, and session ID.
10. Use the existing response transformation envelope.

Authority for `roles` / `permissions`: S5-A `PlatformPermissionResolutionService` only.

---

## D-C22-S5-C-02 — Test harness packaging

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |

### Approved rules

1. Use a **test-file-local** Nest guard or override following the S4 testing pattern.
2. Establish `verifiedPlatformAuth` only inside the test process.
3. Require `NODE_ENV === 'test'`.
4. Do **not** read platform principal identity from request headers, query parameters, or body.
5. Do **not** derive platform identity from customer `verifiedAuth`.
6. Do **not** register the test harness as a production platform authentication provider.
7. Do **not** introduce a production platform login or JWT flow.

---

## D-C22-S5-C-03 — S5-C database allow-path strategy

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |

### Approved acceptance strategy

S5-C acceptance **permits**:

1. Mocked Nest HTTP allow-path returning **200** with the approved DTO.
2. Live PostgreSQL privilege-deny behavior returning **503**.
3. Unit tests for resolver missing/inactive administrator behavior.
4. Explicit production fail-closed proofs.

A live PostgreSQL platform graph allow-path is **NOT** required for S5-C.

### Reporting requirement

Every report and test summary must distinguish:

1. **Mocked allow-path**
2. **Live PostgreSQL privilege-deny**
3. **Live PostgreSQL allow-path (not performed)**

Do **not** claim live database authorization success.

---

## D-C22-S5-C-04 — Database read-access carve-out

| Field | Value |
| --- | --- |
| **Status** | **DEFERRED / NOT APPROVED** |
| **Locked date** | 2026-11-24 |

### Approved outcome

Preserve **D-C22-S5-04** unchanged.

Do **not**:

- Grant SELECT on platform RBAC tables
- Create platform administrator fixtures
- Change database schema, SQL, grants, or RLS
- Change catalogue or role mappings
- Introduce a SECURITY DEFINER function
- Change the database runtime role

Any future live allow-path milestone must obtain **separate** Product Owner authorization for database access and fixtures.

---

## Preservation notes

The following remain **LOCKED** and unchanged by this record:

- D-C22-S5-01 through D-C22-S5-04 (including D-C22-S5-04)
- D-C22-S5-B-01 through D-C22-S5-B-04
- S1–S4 decisions
- S5-A and S5-B execution reports (historical)

---

## Stop

S5-C coding is authorized only under **D-C22-S5-C-IMPL** and D-C22-S5-C-01…03 as scoped above. **D-C22-S5-C-04** is deferred. Do **not** begin S5-D / live PostgreSQL allow-path work without separate authorization.
