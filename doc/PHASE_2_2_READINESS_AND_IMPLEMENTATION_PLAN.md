# DCMP — Phase 2.2 Readiness and Implementation Plan

| Field                 | Value                                                                            |
| --------------------- | -------------------------------------------------------------------------------- |
| Related audit         | `doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md`                                    |
| Authoritative roadmap | `docs/DCMP_AI_Implementation_Master_Plan_v1.0.docx` (Phases 0–10)                |
| Current checkpoint    | Operational **Phase 2.1** complete through 2.1.25.1 + CI remediation (`32b6b1a`) |
| Plan date             | 2026-11-23                                                                       |
| Status (historical)   | Originally **planning only** pending product-owner authorization                 |
| Status (updated 2026-11-27) | **Master Plan Phase 2 CLOSED** (D-MP-P2-CLOSE). Milestones A–D (as executed via B1–B5, C1–C2.2, D-lite) satisfied under accepted limitations. **Milestone E** = preparation for official **Phase 3** kickoff — not started by this update. |

> **Update note (27 November 2026):** Official Master Plan phases remain **0–10**. Internal labels “Phase 2.2 / Milestone A–F” are operational packaging only — they are **not** new Master Plan phases. See `doc/PHASE_2_CLOSURE_DECISION_RECORD.md` and `doc/PHASE_2_FINAL_CLOSURE_AUDIT_REPORT.md`.

---

## 1. Phase 2.2 objective

### Naming (critical)

The AI Implementation Master Plan **does not define a Phase 2.2**. Official phases are **0–10**. Repository docs historically used **“Phase 2.2”** to mean _start Stage 1+ schema/application implementation after Phase 2.1 validation_.

**For this plan, “Phase 2.2” means:**

1. Close remaining **Master Plan Phase 2** acceptance gaps (identity, authorization, tenant isolation).
2. Adopt validated schema into the **application runtime** (Stage 1+, Prisma/`pg` strategy).
3. Deliver the first slice of **Master Plan Phase 3** (organization and platform administration) once Phase 2 exit criteria pass.

This preserves Master Plan numbering while matching the team’s “2.2” label for post-validation build work.

### Objective statement

Enable **secure, tenant-isolated application development** on top of the Phase 2.1 auth/database foundation: finish authz and membership, wire TenantContext to data access, prove two-tenant isolation on real resources, then onboard organizations and platform-admin controls — **without** prematurely building checklists, inspections, or offline Flutter.

---

## 2. Scope

### In scope

- Remaining Master Plan §7.3 items (forgot/reset password; permission catalogue enforcement; org membership / active tenant; TenantContext; tenant-aware data access; two-tenant API isolation suite).
- Runtime use of Stage 1 (and agreed subsequent stages) of the validated SQL/Prisma schema for **platform + identity + organization** tables needed by Phase 2–3.
- Nest modules: flesh out `organizations`, `users`, `roles`, `platform-admin` beyond placeholders.
- Minimal Customer Web and Platform Admin surfaces required to exercise onboarding (not full UI/UX polish).
- Web auth client strategy decision implementation (GAP-005) for those surfaces.
- CI jobs for auth regression (and selected DB-SEC smoke) so Phase 2.1 gains do not regress.
- Documentation updates: ADR notes, gap resolutions, OpenAPI alignment for new routes.

### Explicitly deferred (out of Phase 2.2)

- Phase 4 checklist builder / publish.
- Phase 5 assignments/schedules.
- Phase 6–7 inspections, evidence, corrective actions.
- Phase 8 Flutter offline sync (beyond a DPoP client spike if needed for auth testing).
- Phase 9 reporting/notifications.
- Phase 10 pilot/pen-test/production cutover.
- Broad AWS IaC (beyond existing non-prod KMS usage).
- FarmersWing production configuration.
- Committing untracked `packages/database/` without an explicit promotion decision.

---

## 3. Dependencies

| Dependency                                 | State                         | Action                                       |
| ------------------------------------------ | ----------------------------- | -------------------------------------------- |
| Phase 2.1 auth (DPoP, refresh, Redis, KMS) | Done locally + CI build green | Keep; add CI test jobs                       |
| Full-schema SQL + RLS validation           | Done in disposable PG harness | Apply stages carefully to app DB strategy    |
| Product-owner authorization                | Required                      | Written go-ahead before coding               |
| GAP-002 (RLS vs app-level)                 | Open                          | Decide before TenantContext implementation   |
| GAP-005 (web session)                      | Open                          | Decide before Customer Web login             |
| Prisma vs raw `pg` for Nest                | Nest auth uses `pg` today     | Decide for domain repositories               |
| Flutter DPoP                               | Misaligned                    | Spike optional; full offline remains Phase 8 |
| Preserve `packages/database/`              | Untracked local               | Do not delete; promote only if approved      |

---

## 4. Ordered implementation milestones

### Milestone A — Governance and decisions (1–3 days)

1. Product-owner authorizes Phase 2.2 work under this definition.
2. Resolve **GAP-002**: enforce RLS in runtime (Master Plan) vs app-only MVP (gap register).
3. Resolve **GAP-005**: cookie BFF vs in-memory + HTTP-only refresh.
4. Choose Nest data access: Prisma Client (`@dcmp/database`) vs continue `pg` with shared repositories.
5. Publish short ADR addendum; update `ARCHITECTURE_GAPS` statuses.

**Exit:** Written decisions; no feature code yet.

### Milestone B — Schema runtime adoption (Stage 1 focus)

1. Inventory Stage 1 tables required for identity + org admin (from Phase 2.1 design review Stages).
2. Establish migration apply path for developer/validation DBs (do **not** invent divergent schemas).
3. Wire Nest connection lifecycle to the chosen ORM/driver with **non-owner** DB role.
4. Transaction-local `app.current_organization_id` (or agreed equivalent) for tenant queries.
5. Smoke: pool reuse does not leak tenant GUC (reuse Phase 2.1.19 lessons).

**Exit:** App can migrate/apply Stage 1 and open a tenant-scoped connection safely.

### Milestone C — Complete Master Plan Phase 2 authz surface

1. Permission catalogue + role assignment APIs (customer roles).
2. Guards / policy helpers on new routes; fail closed.
3. Organization membership + active-tenant selection (if multi-org).
4. Forgot/reset password flows per Security Design / OpenAPI.
5. Align OpenAPI + `@dcmp/api-contracts` + validation schemas.
6. Expand CI: at least `test:auth:kms-unit` + memory gateway; ideally postgres/redis when secrets available.

**Exit:** Authz enforceable; password recovery exists; CI covers auth unit/gateway.

### Milestone D — Two-tenant isolation proof (Phase 2 exit gate)

1. Seed Tenant A and Tenant B with users, membership, and **one** sample tenant-owned resource type (e.g. department or location — Phase 3 entity, minimal).
2. Automated suite: neither tenant can read/mutate/infer the other’s resources via API, nested relations, or ID manipulation.
3. Include negative tests for header spoofing (`X-Organization-Id` must not authorize).

**Exit:** Master Plan Phase 2 acceptance criterion satisfied.

#### Milestone D status (updated 2026-11-27) — **SATISFIED via D-lite**

Executed as **Milestone D-lite** (PO-authorized thin HTTP acceptance):

| Item | Outcome |
| --- | --- |
| Evidence | `doc/PHASE_2_2_MILESTONE_D_LITE_EXECUTION_REPORT.md` — **11/11 PASS** |
| Resource | Existing authenticated `GET /api/v1/roles` (collection) |
| Path | Real DPoP login → `DpopBoundAuthGuard` → `PermissionsGuard` → trusted tenant → Prisma/`dcmp_app` → RLS |
| Complementary DB proof | B5 locations RLS suite (15/15) remains valid for DB-path isolation |

**Accepted limitations (must not be claimed as completed):**

1. Collection-only HTTP proof — no role detail, mutation, attachment, or nested-resource HTTP scenarios.
2. Consume-only `user_roles` (assignment write APIs deferred).
3. Production platform authentication fail-closed; SSA mandatory.
4. No S5-D / no `dcmp_app` platform RBAC SELECT grants.
5. Broader resource-level authorization ships with future product modules.

Formal Phase 2 closure: **D-MP-P2-CLOSE** (27 November 2026) — `doc/PHASE_2_CLOSURE_DECISION_RECORD.md`.

### Milestone E — Preparation for official Master Plan Phase 3 (organization & platform admin)

1. Organization create / status / config (timezone, language).
2. Owner invitation / initial admin bootstrap.
3. Branding settings persistence (API first; minimal UI).
4. Locations/departments CRUD (scoped).
5. Platform-admin: customer list/detail, status, license **assignment stubs** if schema ready (full licensing UX may continue later).
6. Hostname/subdomain → tenant resolution (dev header fallback per GAP-006).

**Exit:** Master Plan Phase 3 acceptance partially met: same app can resolve branding by domain while membership remains authority for data access (minimal UI acceptable).

#### Milestone E status (updated 2026-11-27)

**Not started.** Retargeted as the preparation / first-slice track for official Master Plan **Phase 3** after Phase 2 closure. Requires a **separate** Phase 3 Product Owner kickoff — Phase 2 closure does **not** authorize Milestone E coding, S5-D, or production cutover.

### Milestone F — Hardening before Phase 4

1. Security review of new org/RBAC surfaces (internal).
2. Update Phase 2.1 gate language / readiness checklist.
3. Product-owner sign-off that Phase 2 is **closed** and Phase 4 may start.

#### Milestone F note (updated 2026-11-27)

Item 3 (Phase 2 closed) is satisfied by **D-MP-P2-CLOSE**. Remaining Milestone F work applies after Phase 3 surfaces exist and before Phase 4.

---

## 5. Database / API changes

### Database

- Apply **staged** migrations from `infrastructure/database-validation/full-schema/migrations/` (and auth SQL as already validated) — do not fork a second schema.
- Prefer promoting a controlled Prisma migrate history **or** documenting SQL-apply as source of truth; avoid dual-write drift.
- Tables emphasized in 2.2: organizations, users, memberships/roles, departments/locations, branding, sessions/tokens (already present), platform-admin support tables already validated.
- Do **not** require Stages for checklists/inspections to be “feature complete” before Phase 4 — but applying broader schema early is acceptable if migrations stay reversible and RLS-safe.

### API (expected new/expanded groups)

- Auth: `forgot-password`, `reset-password` (per OpenAPI).
- Organizations / users / roles membership endpoints.
- Platform admin org lifecycle endpoints (permission-gated).
- Keep `/api/v1` envelope, request IDs, error catalogue.

Contracts to update: `docs/DCMP_API_OpenAPI_v1.0.yaml`, `packages/api-contracts`, `packages/validation-schemas`.

---

## 6. Security considerations

- Maintain DPoP + refresh rotation + Redis fail-closed; no Bearer-only backslide for protected APIs.
- Never accept client-supplied organization IDs as authorization.
- KMS hooks remain `NODE_ENV=test` only; wrapping KeyId allowlist remains strict.
- Support SSA path stays grant-bound and audited.
- Web clients: no LocalStorage access tokens (GAP-005).
- RLS and/or repository filters per GAP-002 decision — document residual risk.
- Secrets: continue non-prod AWS profile patterns; no production key changes in this phase unless separately authorized.
- Add security regression tests for every new mutate endpoint.

---

## 7. Test strategy

| Layer              | Requirement                                                                           |
| ------------------ | ------------------------------------------------------------------------------------- |
| Unit               | RBAC policy helpers; password reset token hashing; tenant context setters             |
| Integration (Nest) | Org CRUD isolation; membership; platform-admin permission denials                     |
| Auth regression    | Existing `test:auth:*` suites remain green                                            |
| DB                 | Pool GUC isolation; RLS policy spot-checks on new tables                              |
| Contract           | OpenAPI path parity for implemented routes                                            |
| CI                 | Format/lint/typecheck/build + auth unit (+ optional postgres service container later) |
| Manual             | Two-browser Tenant A/B demo script (Backlog Appendix B style)                         |

Do not mark Phase 2 complete without the **two-tenant automated suite**.

---

## 8. Acceptance criteria

Phase 2.2 (as defined here) is **done** when:

1. GAP-002 and GAP-005 decisions are recorded.
2. Stage 1 (identity/org) schema is applied via a documented app migration path.
3. Forgot/reset password works per Security Design.
4. Roles/permissions enforce on org admin APIs.
5. TenantContext (or equivalent) scopes all new tenant queries.
6. Automated Tenant A vs B isolation suite **passes**.
7. Minimal org onboarding + platform customer list APIs work.
8. CI remains green; auth unit/gateway tests run in CI.
9. Product owner signs Phase 2 closed / Phase 4 not started prematurely.
10. No AWS production mutations; `packages/database/` handling explicit.

---

## 9. Out-of-scope items

- Checklist builder, assignments, inspections, evidence, issues, reports, notifications.
- Flutter offline Drift/SQLite and sync protocol (Phase 8).
- Full license commerce and device fleet management UX (may stub assign-only).
- Production deployment, pen-test, load test (Phase 10).
- Rewriting Phase 2.1 validation SQL.
- Starting “Phase 4” under any alias.

---

## 10. Decisions requiring product-owner approval

1. **Authorize Phase 2.2** under this Master Plan–aligned definition.
2. **GAP-002:** RLS mandatory now vs deferred (Master Plan vs gap register).
3. **GAP-005:** Web token storage / BFF approach.
4. **ORM strategy:** Prisma Client adoption vs raw `pg` repositories.
5. **Whether to commit/promote** `packages/database/` generated client into git.
6. **CI secrets:** whether to add GitHub Environments for postgres/redis/KMS integration tests.
7. **Phase naming in future tickets:** continue “2.2” label vs switch to “Phase 2 complete / Phase 3 start” only.
8. **License assignment depth** in Milestone E (stub vs full Sprint 10 scope).

---

## 11. Risks

| Risk                              | Mitigation                                                              |
| --------------------------------- | ----------------------------------------------------------------------- |
| Premature checklist work          | Enforce milestone order; reject PRs for Phase 4+ entities’ feature APIs |
| Schema drift (SQL vs Prisma)      | Single source of truth; generate or validate in CI                      |
| Auth regression                   | CI auth tests; keep KMS/Redis optional with clear skip policy           |
| Naming confusion (2.2 vs Phase 3) | Use this document in PR templates                                       |
| Web/mobile clients lag auth       | Ship BFF/cookie path before large UI; Flutter DPoP spike                |
| Over-scoping platform admin       | Limit to list/detail/status + org bootstrap                             |

---

## 12. Suggested first engineering tickets (post-authorization)

1. ADR: GAP-002 + GAP-005 + ORM choice.
2. Migration apply toolchain for Stage 1.
3. `TenantContext` middleware/interceptor + pool GUC tests.
4. RBAC guard module + permission catalogue seed.
5. Organizations + membership APIs.
6. Forgot/reset password.
7. Two-tenant isolation suite.
8. Platform-admin org list API + minimal Next page.
9. CI: run `test:auth:kms-unit` and `test:auth:memory` on every PR.

---

## 13. Stop condition

**Historical (2026-11-23):** This document was a **plan**. Implementation was not to begin until product-owner approval of §10 items (at minimum items 1–4). No Phase 2.2 code accompanied the original planning deliverable.

**Updated (2026-11-27):** Master Plan Phase 2 is **closed** (D-MP-P2-CLOSE). Do **not** begin Phase 3 / Milestone E implementation, S5-D, or production cutover without a separate Product Owner authorization. Official phase numbering remains **0–10**.
