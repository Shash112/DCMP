# Phase 2.2 Milestone C2.2-S3 — Product Owner Decision Record

| Field | Value |
| --- | --- |
| Milestone | Phase 2.2 → Milestone C2.2 → **S3: Customer-only GET /roles Authorization Pilot** |
| Record date | 2026-11-24 |
| **Approved at** | **2026-11-24** |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S3_GET_ROLES_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| Companion register | `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` |
| Design locks preserved | D-C22-01…07; pilot key `customer.roles.read`; D-C22-S2-IMPL |
| **Product Owner decision status** | **APPROVED** |
| Implementation authorized by this record | **Yes** — within the scope of D-C22-S3-IMPL / D-C22-S3-01 / D-C22-S3-02 |

---

## D-C22-S3-IMPL — S3 implementation authorization

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Authority** | Explicit Product Owner approval (delegated) for C2.2-S3 coding |

### Authorized scope

1. Customer-only, read-only `GET /api/v1/roles` on existing `RolesModule`.
2. Local guards: `@UseGuards(DpopBoundAuthGuard, PermissionsGuard)`.
3. `@RequirePermissions({ mode: 'allOf', permissions: ['customer.roles.read'] })`.
4. `RolesService.listRolesForTenant` via `TenantTransactionService` (trusted org only).
5. Authz-denial audit via `AuthAuditService` + `AUTHZ_DENIAL` (see D-C22-S3-02).
6. Typed response DTO and OpenAPI for the approved contract (see D-C22-S3-01).
7. Focused unit / guard / controller / postgres integration tests using existing Org A/B fixtures.

### Explicit exclusions

- `/auth/me` enrichment (S4)
- Platform authentication or authorization (S5)
- Global `APP_GUARD`
- Role assignment / create / update / delete APIs
- `customer.roles.manage`
- Resource-scope evaluators
- Catalogue / mapping / SQL / Prisma / migration / grant / RLS changes
- Fixture mutation or login-ready password provisioning
- Durable `audit_logs` writer / new audit tables
- AWS/KMS access; `.env` changes; Git stage/commit/push

---

## D-C22-S3-01 — GET /roles response contract

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |

### Approved logical response

```json
{
  "success": true,
  "data": [
    {
      "id": "role-uuid",
      "name": "ORG_ADMIN",
      "description": "Organization administrator"
    }
  ]
}
```

### Rules

- Include only `id`, `name`, and `description`.
- `description` may be `null` when the database value is null.
- Sort by role name ascending.
- No pagination in this initial implementation.
- Do not expose internal database fields.
- Do not expose permission arrays per role.
- Do not invent a system-role or baseline-role flag.

### Envelope compatibility (documented adjustment)

DCMP applies a global `ResponseTransformInterceptor` that wraps controller return values as:

```json
{
  "success": true,
  "data": <controller return value>,
  "meta": { "requestId": "...", "timestamp": "..." }
}
```

**Compatibility rule for S3:** the controller returns `RoleListItemDto[]` (the array only). The interceptor supplies `success`, `data`, and standard `meta`. Do **not** manually double-wrap `{ success, data }` in the controller. The approved product fields live under `data[]`; `meta` is the existing platform envelope and is not pagination metadata.

---

## D-C22-S3-02 — Authorization-denial audit

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |

### Approved approach

Use existing `AuthAuditService`:

- Extend `AuthAuditCategory` with `AUTHZ_DENIAL`.
- Record authorization denials from `PermissionsGuard`.
- Include organization ID, actor user ID, session ID when available, route, required permission metadata, request correlation ID, outcome, and timestamp.
- Do not log access tokens, refresh tokens, passwords, secrets, complete permission dumps, inspection content, or unnecessary PII.
- Audit failure must never convert a denial into an authorization success.
- Preserve the original authorization denial response if audit recording fails.
- Use existing structured logging conventions for operational collection.

### Explicitly excluded

- No new durable `audit_logs` writer.
- No new audit database service.
- No SQL, migration, Prisma, RLS, or grant changes.
- No new audit table.

This is an initial operational security event trail, not a complete customer-facing audit-history product.

---

## Stop

S3 implementation is authorized **only** under this record. S4 / S5 and all exclusions remain unauthorized.
