# Phase 2.2 Milestone C2 — Product-Owner Decisions (Locked)

| Field | Value |
| --- | --- |
| Date | 2026-11-23 |
| Source request | Explicit C2.0 authorization (decisions lock + catalogue alignment) |
| Preflight | `doc/PHASE_2_2_MILESTONE_C2_RBAC_PREFLIGHT_AND_IMPLEMENTATION_PLAN.md` |
| Official matrix | `docs/DCMP_User_Roles_and_Permissions_Matrix_v1.0.docx` |
| Status | **D1–D8 APPROVED** for C2.0 documentation and TypeScript catalogue alignment |

---

## Design approval vs execution authorization

| Kind | Meaning |
| --- | --- |
| **Design approval** | Product direction is locked; TypeScript/docs may align. |
| **Execution authorization** | Separate PO prompt required before DB create, migration apply, grants, runtime guards, or later C2 stages. |

**C2.0 authorizes:** recording these decisions, aligning `@dcmp/shared-types` catalogue, catalogue tests, and related documentation.

**C2.0 does not authorize:** creating `dcmp_c2_rbac`, applying S17 or any migration, granting `SELECT` on `permissions`, seeding production catalogues, implementing guards/resolvers/role APIs, or changing AuthService/JWT/`/auth/me`.

---

## Locked decisions

### D1 — Canonical permission keys

**Approved:** Adopt the official Roles & Permissions Matrix v1.0 **dot-notation** permission keys (`platform.*` and `customer.*`).

Obsolete colon-notation keys (e.g. `platform:tenants:manage`, `org:users:manage`) are **not** canonical and must not be retained as aliases.

### D2 — Permission catalogue database access

**Approved (design only):** `dcmp_app` may receive **SELECT-only** access on global `public.permissions`.

**Not approved:** any access to `platform_*` tables for `dcmp_app`.

**Not authorized in C2.0:** the actual `GRANT`, migration file, or database apply. Those require a **separate** product-owner authorization (expected C2.1).

### D3 — Authoritative role store

**Approved:** Authorization uses:

`user_roles` → `roles` → `role_permissions` → `permissions`

`users.roles` (denormalized `TEXT[]`) is **deprecated for authorization** and retained **temporarily** only for existing login-helper compatibility.

Runtime cutover away from the denormalized field belongs to later authorized C2 stages. C2.0 does not modify schema, stored data, login helpers, or AuthService.

### D4 — C2 API surface

**Approved (target for later C2 stages):**

- Authorization guards
- Role APIs
- Effective permissions on `/auth/me`
- One thin tenant-owned proof route

**Deferred to Phase 3:** full organization/user CRUD and UI.

C2.0 does **not** implement these APIs.

### D5 — Tenant selection

**Approved:** Login-time organization binding satisfies Phase 2 active-tenant selection. Mid-session organization switching is **not** required for Phase 2.

### D6 — Permission revocation

**Approved:** Revalidate permissions on **every sensitive request**. Do **not** change access-token expiry policy as part of RBAC revocation semantics.

### D7 — Baseline roles

**Approved:** Baseline catalogue includes **Platform Auditor** (`PLATFORM_AUDITOR`) and **Checklist Author** (`CHECKLIST_AUTHOR`), in addition to the other official Matrix Appendix A roles.

### D8 — Test database

**Approved (design):** Use a **new** isolated database such as `dcmp_c2_rbac` for C2 apply/tests.

**Not authorized in C2.0:** creating that database or reusing `dcmp_validation`, `dcmp_full_schema_b2`, `dcmp_full_schema_validation`, `dcmp_b5_tenant_isolation`, or `dcmp_c11_password_recovery` without separate authorization.

---

## Role-store authority (normative for subsequent C2 stages)

| Concern | Rule |
| --- | --- |
| Assignment source | `user_roles` is authoritative |
| Permission graph | `roles` + `role_permissions` + `permissions` |
| Denormalized field | `users.roles` must **not** drive authorization decisions |
| Temporary retention | Login helpers may still read `users.roles` until a later authorized migration |
| Platform vs customer | Platform principals use `platform_*` tables; customer principals use org role graph — no cross-catalogue grants |

---

## Stage authorization gate

| Stage | Status after this document |
| --- | --- |
| **C2.0** | **Authorized and in progress / complete per C2.0 report** |
| C2.1+ | **Not authorized** — await separate PO approval |
| C3 / Milestone D / Phase 3 | **Not authorized** |
