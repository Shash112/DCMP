# ADR-034 — Database Migration Authority: Staged SQL as Source of Truth

| Field                 | Value                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------- |
| ADR                   | **ADR-034**                                                                            |
| Title                 | Database Migration Authority — Staged SQL Authoritative; Prisma Synchronized           |
| Status                | **Accepted**                                                                           |
| Date                  | 2026-11-23                                                                             |
| Milestone             | Phase 2.2 Milestone A (governance)                                                     |
| Implementation status | **NOT APPLIED to application runtime DBs by this milestone** (authority decision only) |
| Related prior ADRs    | ADR-001, ADR-004, ADR-013; complements ADR-033                                         |

---

## 1. Context

Phase 2.1 produced a validated ordered SQL migration sequence under:

`infrastructure/database-validation/full-schema/migrations/` (`S00` … `S14`)

plus auth-focused SQL under `infrastructure/database-validation/sql/`.

Prisma models in `packages/database/prisma/` (local) mirror the 63-entity design (ADR-004 multi-file layout). There is **no** independent Prisma Migrate history checked in as a competing evolution track.

Product owner decision: **staged SQL migrations are the source of truth** for database evolution. Prisma schema and generated client must **remain synchronized** with that SQL. Do not independently evolve a second Prisma migration history that can diverge.

This ADR does **not** apply migrations or modify databases.

---

## 2. Decision

1. **Authoritative artifact:** The validated **staged SQL migration sequence** governs DDL, roles, grants, RLS, triggers, and constraints.
2. **Prisma schema** is a **synchronized representation** of the same structure for Client generation and typed access (ADR-033).
3. **Generated Prisma Client** must correspond to the synchronized Prisma schema after every accepted schema change.
4. **Do not** introduce a parallel Prisma Migrate timeline as a second source of truth.
5. Migration application must be **ordered, reproducible, and auditable**.
6. Existing migration history (filenames, checksums, evidence from Phase 2.1) must be **preserved**.
7. Rollback/recovery procedures must be documented (forward-fix preferred; restore from backup when destructive).
8. Schema changes must be validated against **SQL**, **Prisma**, and **database constraints**.
9. **CI should eventually** verify SQL/Prisma consistency (not yet implemented).

---

## 3. Detailed architecture

### 3.1 Change workflow (future schema changes)

```text
1. Propose SQL change as a new ordered stage file (or additive patch in sequence)
2. Peer review: RLS, grants, FKs, triggers, idempotency
3. Apply to disposable validation DB; run DB-SEC / smoke suites
4. Update Prisma models to match (same PR or tightly coupled follow-up)
5. Regenerate Prisma Client; run typecheck / compat smoke
6. Record evidence (checksums, apply logs)
7. Only then apply to shared integration / higher environments via controlled process
```

### 3.2 Ordering and auditability

- Keep lexical/numeric stage ordering (`S00`, `S01`, …).
- Never rewrite applied historical stages in place on shared environments; prefer additive corrective stages.
- Store apply metadata (who/when/environment/git SHA) in ops runbooks or migration ledger (to be introduced in Milestone B tooling).

### 3.3 Prisma synchronization rules

- Model names, fields, nullability, uniques, and relations must match SQL.
- If Prisma cannot express a PG feature, SQL remains authoritative; document the gap in the Prisma file comments or ADR notes.
- Regenerated client must be produced from the synchronized schema (ADR-033 packaging decisions separate).

### 3.4 Rollback / recovery

| Situation                               | Procedure                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| Failed apply mid-stage on disposable DB | Drop/recreate validation DB; reapply from S00                                               |
| Failed apply on durable env             | Stop; restore from last verified backup/PITR; do not “partially fix” by hand without review |
| Logical mistake after apply             | Add a new forward stage that corrects state; avoid destructive undocumented edits           |
| Prisma out of sync                      | Block merge; fix Prisma or SQL until consistency checks pass                                |

Forward-fix is the default. Destructive down-migrations are not part of the Phase 2.1 validated set and require explicit security/DBA approval if ever introduced.

### 3.5 Relationship to ADR-004

- ADR-004 decided **multi-file Prisma schema layout**.
- ADR-034 decides **which artifact owns evolution** (SQL) and how Prisma stays aligned.
- Both remain in force.

---

## 4. Alternatives considered

| Option                                               | Outcome                                                                                         |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A. Prisma Migrate as sole authority                  | **Rejected** — Phase 2.1 security DDL (RLS, roles, triggers) is SQL-first and already validated |
| B. Dual independent histories (SQL + Prisma Migrate) | **Rejected** — drift risk                                                                       |
| C. Staged SQL authoritative; Prisma synchronized     | **Accepted**                                                                                    |
| D. Hand-edit production without stages               | **Rejected**                                                                                    |

---

## 5. Consequences

### Positive

- Preserves Phase 2.1 validation investment.
- Clear review path for security DDL.
- Prisma remains useful without becoming a second truth.

### Negative / costs

- Developers must update SQL and Prisma together.
- CI consistency checks required to prevent silent drift.
- Prisma Migrate conveniences are limited by policy.

### Non-claims

- Migrations are **not** applied to application environments by this documentation milestone.
- CI SQL/Prisma consistency job is **planned**, not live.

---

## 6. Security implications

- Stages that change RLS, grants, or SECURITY DEFINER functions require security review.
- No migration may grant `dcmp_app` superuser-equivalent rights.
- Rollback via backup must protect audit log integrity expectations (append-oriented audit design).

---

## 7. Implementation requirements (future)

1. Documented apply script/tooling for Stage sequences (Milestone B).
2. Prisma sync checklist in PR template.
3. Optional checksum manifest for stage files.
4. CI job: compare Prisma models to information_schema or SQL parse heuristics.
5. Explicit decision when/if to commit `packages/database/` generated artifacts.

---

## 8. Testing requirements (future)

- Fresh DB: apply S00–S14 succeeds.
- Re-apply idempotency policy (document which stages are idempotent).
- After Prisma sync: `prisma validate` + compat smoke.
- RLS spot checks after any policy-touching stage.

---

## 9. Dependencies

- Phase 2.1 migration tree and evidence.
- ADR-031 / ADR-033 for runtime consumers.
- Milestone B — Schema Runtime Adoption.

---

## 10. Migration considerations

- Preserve all existing stage files; do not renumber history casually.
- Auth SQL under `infrastructure/database-validation/sql/` remains part of the authoritative security baseline; reconcile naming with full-schema stages when consolidating apply tooling.

---

## 11. Related documents

- `infrastructure/database-validation/full-schema/migrations/`
- `doc/PHASE_2_1_18_FULL_SCHEMA_AND_DB_SEC_VALIDATION_REPORT.md`
- `doc/PHASE_2_1_19_PRISMA_COMPATIBILITY_REPORT.md`
- `doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md`
- `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md`
