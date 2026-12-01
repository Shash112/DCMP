# Phase 2.2 Milestone C2.2-S5-B — Product Owner Decision Record

| Field | Value |
| --- | --- |
| Milestone | Phase 2.2 → Milestone C2.2 → **S5-B: Platform Permission Metadata and Guard** |
| Record date | 2026-11-24 |
| **Approved at** | **2026-11-24** |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S5_B_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| Companion register | `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` |
| Design locks preserved | D-C22-01…07; S1–S4; D-C22-S5-01…04; S5-A |
| **Product Owner decision status** | **APPROVED** |
| Implementation authorized | **Yes** — S5-B only under this record |

---

## D-C22-S5-B-IMPL — S5-B implementation authorization

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |

### Authorized scope

1. `@RequirePlatformPermissions` + platform metadata validation (`PLATFORM_PERMISSION_KEYS` only).
2. `PlatformPermissionsGuard` consuming S5-A resolver; local registration/export via `PlatformAdminModule`.
3. `AUTHZ_DENIAL` audit with `principalKind: 'platform'` (best-effort; never allow on audit failure).
4. Focused unit tests with **test-file-only** principal injection; optional privilege-deny Postgres check.
5. Decision record / register / execution report updates.

### Explicit exclusions

- S5-C formal harness guard; `GET /platform/me`; product controllers
- Production platform authn / JWT / sessions
- Customer `PermissionsGuard` modifications
- `/auth/support/*` / SSA changes
- Schema/SQL/grants/RLS/catalogue/mapping/fixture changes
- Global `APP_GUARD`; `.env`; AWS/KMS; Git operations

---

## D-C22-S5-B-01 — Test principal placement

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Choice** | Test-file-only principal injection in S5-B. No production harness guard or HTTP-based principal injection. Formal test-harness principal establishment remains deferred to **S5-C**. |

---

## D-C22-S5-B-02 — Audit category

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Choice** | Reuse `AUTHZ_DENIAL` with `principalKind: 'platform'` in audit details. |

---

## D-C22-S5-B-03 — Mock-only allow-path

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Choice** | Mocked resolver allow-path tests are acceptable for S5-B. Live PostgreSQL allow-path is **not** an acceptance requirement. D-C22-S5-04 unchanged. |

---

## D-C22-S5-B-04 — Customer guard reciprocity

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Choice** | Defer customer `PermissionsGuard` modifications. Prove platform-only principal cannot satisfy existing customer guard via tests only. |

---

## Error and audit locks (S5-B)

| Condition | Expected |
| --- | --- |
| Missing platform principal | **401** |
| Malformed or wrong-kind platform principal | **403** |
| Missing or invalid permission metadata | **403** |
| Insufficient permissions | **403** |
| Missing/inactive admin (S5-A) | Preserve S5-A **403** |
| Database/resolver failure (S5-A) | Preserve S5-A **503** |
| Audit sink failure | Original denial unchanged — **never allow** |

---

## Stop

S5-B coding authorized only under this record. **Do not begin S5-C** without separate authorization.
