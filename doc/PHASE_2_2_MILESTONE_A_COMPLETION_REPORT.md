# Phase 2.2 — Milestone A Completion Report

| Field                      | Value                                              |
| -------------------------- | -------------------------------------------------- |
| Milestone                  | **A — Architecture Decision Records (governance)** |
| Date                       | 2026-11-23                                         |
| Baseline commit            | `32b6b1a`                                          |
| Branch                     | `main`                                             |
| Scope                      | Documentation only                                 |
| Application implementation | **None performed**                                 |

---

## 1. Four approved decisions

| Decision                | Product-owner outcome                          | ADR         |
| ----------------------- | ---------------------------------------------- | ----------- |
| Tenant isolation        | PostgreSQL RLS **+** application authorization | **ADR-031** |
| Web authentication      | Next.js BFF + Secure HttpOnly cookies          | **ADR-032** |
| Backend database access | Prisma Client default + raw SQL specialized    | **ADR-033** |
| Migration authority     | Staged SQL authoritative; Prisma synchronized  | **ADR-034** |

All four are **Status: Accepted** dated **2026-11-23**, with **Implementation status: NOT IMPLEMENTED**.

---

## 2. ADR files created

New directory: `doc/adr/`

| File                                                                    |
| ----------------------------------------------------------------------- |
| `doc/adr/ADR-031-TENANT-ISOLATION-RLS-AND-APPLICATION-AUTHORIZATION.md` |
| `doc/adr/ADR-032-WEB-AUTHENTICATION-NEXTJS-BFF.md`                      |
| `doc/adr/ADR-033-DATABASE-ACCESS-PRISMA-AND-RAW-SQL.md`                 |
| `doc/adr/ADR-034-DATABASE-MIGRATION-AUTHORITY-STAGED-SQL.md`            |
| `doc/adr/README.md` (index)                                             |

### Numbering rationale

Phase 2.1 already assigned **ADR-001 … ADR-030** in `doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md` (e.g. ADR-001 = staged RLS rollout, ADR-004 = Prisma multi-file schema). Reusing 001–004 would conflict.

Therefore Milestone A used the next free IDs: **031–034**. A continuation pointer was appended to the Phase 2.1 register (§4) without altering prior decision text.

---

## 3. Existing decisions reviewed

| Source                                                        | Use                                                                        |
| ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Phase 2.1 ADR register (001–030)                              | Confirmed numbering; linked ADR-031 to ADR-001/025; ADR-033/034 to ADR-004 |
| `PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md`              | Milestone A checklist items 2–4                                            |
| `DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md`                     | Current implementation honesty                                             |
| `ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md`                     | GAP-002 / GAP-005 updated                                                  |
| Approved `docs/*.docx` (Master Plan, TAD, Security, Database) | Alignment with Phase 2 isolation and auth expectations                     |
| Untracked `packages/database/`                                | Inspected for Prisma layout only — **not modified**                        |

---

## 4. Gap register updates

Updated `doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md`:

| Gap           | New status                                                                     |
| ------------- | ------------------------------------------------------------------------------ |
| GAP-002       | **ACCEPTED** → ADR-031; implementation **NOT IMPLEMENTED**                     |
| GAP-005       | **ACCEPTED** → ADR-032; implementation **NOT IMPLEMENTED**                     |
| GAP-010 (new) | **ACCEPTED** Prisma + raw SQL → ADR-033; **NOT IMPLEMENTED**                   |
| GAP-011 (new) | **ACCEPTED** staged SQL authority → ADR-034; apply tooling **NOT IMPLEMENTED** |

Unrelated open gaps **preserved**: GAP-004 (Drift), GAP-008 (outbox), GAP-009 (toolchain). GAP-001/003/006/007 remain as previously resolved/recorded.

---

## 5. Security and implementation implications

- Target architecture now **requires** both RBAC and RLS; client org headers must never authorize (ADR-031).
- Web browsers must not hold tokens in LocalStorage; BFF owns cookie/DPoP client duties (ADR-032).
- Domain data access will converge on Prisma with mandatory transaction-local tenant GUC helpers (ADR-033).
- Schema evolution remains SQL-first; Prisma must not fork history (ADR-034).
- **None** of the above is live in Nest/Next runtime yet — claiming “tenant isolation complete” or “BFF auth complete” would be incorrect.

---

## 6. Remaining technical prerequisites (before/during Milestone B)

1. Explicit go-ahead to start Milestone B engineering (schema runtime adoption).
2. Decide packaging/promotion of `packages/database/` (still untracked).
3. Design `withTenantTransaction` / Prisma DI module (implement in B, not A).
4. Migration apply tooling + audit ledger for staged SQL.
5. Later: BFF/cookie work (can track as separate web milestone after B foundations).
6. CI: eventual SQL/Prisma consistency and auth regression jobs.

---

## 7. Confirmation — no application implementation

Milestone A did **not**:

- Modify TypeScript/JavaScript/Dart/Flutter application source
- Wire Prisma into NestJS
- Modify Prisma schema or generated client
- Modify or apply SQL migrations
- Change AWS/IAM/KMS
- Change GitHub Actions
- Install/upgrade dependencies
- Stage/commit/push

`packages/database/` was left untouched and untracked.

---

## 8. Recommended next milestone

**Milestone B — Schema Runtime Adoption**

Per `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md` §4: establish ordered apply path for Stage 1 (+ needed stages), Nest connection lifecycle with non-owner role, transaction-local tenant GUC, and pool non-leakage smoke tests — implementing ADR-031/033/034 runtime prerequisites without building checklist/inspection product features.

---

## 9. Git status expectation (documentation-only working tree)

Untracked / modified documentation paths expected after this milestone (not committed by this task):

- `doc/adr/*` (new)
- `doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md` (updated)
- `doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md` (continuation pointer only)
- `doc/PHASE_2_2_MILESTONE_A_COMPLETION_REPORT.md` (this file)
- Prior untracked: `doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md`, `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md`, `packages/database/`

**Stop for product-owner review. Do not start Milestone B until authorized.**
