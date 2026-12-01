# Product Owner Decision Record — Phase 3 P3-M1 Kickoff Locks

| Field | Value |
| --- | --- |
| Date | **27 November 2026** |
| Authority | Product Owner |
| Milestone | Official Master Plan Phase 3 — **P3-M1** |
| Status | **AUTHORIZED — NARROW SCOPE ONLY** |
| Companion assessment | `doc/PHASE_3_KICKOFF_READINESS_ASSESSMENT.md` |
| Execution report | `doc/PHASE_3_M1_EXECUTION_REPORT.md` |

---

## Decision

P3-M1 implementation of customer organization profile, settings and branding APIs is **authorized** under the narrow scope below. This is the first separately authorized Master Plan Phase 3 implementation slice after **D-MP-P2-CLOSE**.

---

## Locked scope (P3-M1)

| Endpoint | Permission |
| --- | --- |
| `GET /api/v1/organizations/current` | `customer.settings.read` |
| `PATCH /api/v1/organizations/current` | `customer.settings.update` |
| `GET /api/v1/organizations/branding` | `customer.settings.read` |
| `PATCH /api/v1/organizations/branding` | `customer.settings.update` |

**Profile allowlist (mutable):** `displayName`, `timezone`, `locale`  
**Profile read-only / omitted from mutation:** `status` and all privileged administrative fields  

**Branding allowlist:** `primaryColor`, `secondaryColor`, `accentColor`, `logoUrl`, `faviconUrl`, `supportEmail`  
Strict bodies — no unrestricted JSON, no `customCss`, no mass assignment.

**Mandatory controls:** `DpopBoundAuthGuard`, `PermissionsGuard`, trusted-tenant derivation, `TenantTransactionService`, Prisma/`dcmp_app` RLS. Never trust client organization IDs for authority.

---

## Locked non-approvals (unchanged from Phase 2 where applicable)

| Topic | Status |
| --- | --- |
| S5-D / platform RBAC SELECT grants | **Not authorized** |
| Platform organization APIs / platform-admin UI | **Not authorized** |
| Platform authentication / SSA changes | **Not authorized** |
| `user_roles` write product APIs / owner bootstrap | **Not authorized** |
| Invitations | **Not authorized** |
| Locations / departments | **Not authorized** (P3-M2+) |
| Domains / hostname resolution | **Not authorized** |
| Licensing / device activation | **Not authorized** |
| GAP-005 / BFF | **Not authorized** |
| Schema / SQL / grants / RLS / fixture permanent changes | **Not authorized** |
| Production cutover | **Not authorized** |

---

## Notes carried from Phase 3 readiness

- Role mapping grants `customer.settings.update` to **ORG_OWNER** (not ORG_ADMIN). P3-M1 does not change that catalogue.
- Login-time organization selection remains the active-tenant model (no tenant switcher).
- Phase 2 accepted limitations remain in force outside this slice.

---

## Next

Separate Product Owner authorization is required for **P3-M2** (locations/departments) and all later Phase 3 milestones.
