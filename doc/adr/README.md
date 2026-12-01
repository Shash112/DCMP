# DCMP Architecture Decision Records (ADR) Index

**Location:** `doc/adr/`  
**Last updated:** 2026-11-23

## Numbering policy

| Range                 | Authority                                                    | Location                                             |
| --------------------- | ------------------------------------------------------------ | ---------------------------------------------------- |
| **ADR-001 … ADR-030** | Phase 2.1 database / security / Prisma baseline              | `doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md` |
| **ADR-031 …**         | Phase 2.2+ product architecture decisions (individual files) | `doc/adr/ADR-XXX-*.md`                               |

Do **not** reuse numbers 001–030 for new Phase 2.2 topics. Those IDs are already assigned.

---

## Phase 2.2 ADRs (individual files)

| ADR         | Title                                                                                                               | Status       | Decision summary                                                                                           | Related milestone                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| **ADR-031** | [Tenant Isolation — RLS + Application Authorization](ADR-031-TENANT-ISOLATION-RLS-AND-APPLICATION-AUTHORIZATION.md) | **Accepted** | Application authz + PostgreSQL RLS; trusted server tenant context; fail closed                             | Milestone A (done) → implement in B+               |
| **ADR-032** | [Web Authentication — Next.js BFF + HttpOnly Cookies](ADR-032-WEB-AUTHENTICATION-NEXTJS-BFF.md)                     | **Accepted** | Browser ↔ Next.js BFF; tokens not in LocalStorage; Nest remains issuer/validator; DPoP-compatible          | Milestone A (done) → web auth implementation later |
| **ADR-033** | [Database Access — Prisma + Raw SQL](ADR-033-DATABASE-ACCESS-PRISMA-AND-RAW-SQL.md)                                 | **Accepted** | Prisma Client default; raw SQL for GUC/RLS/specialized PG; transaction-aware tenant context                | Milestone A (done) → Milestone B wiring            |
| **ADR-034** | [Migration Authority — Staged SQL](ADR-034-DATABASE-MIGRATION-AUTHORITY-STAGED-SQL.md)                              | **Accepted** | Staged SQL is source of truth; Prisma schema/client stay synchronized; no competing Prisma Migrate history | Milestone A (done) → Milestone B apply tooling     |

**Implementation reminder:** Accepted ≠ implemented. Runtime Nest RLS wiring, BFF cookies, Prisma DI, and migration apply automation remain **NOT IMPLEMENTED** until their engineering milestones complete.

---

## Phase 2.1 register (summary pointer)

Full text: [`doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md`](../PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md)

Notable related baseline IDs: ADR-001 (staged RLS), ADR-004 (Prisma multi-file schema), ADR-008 (DB roles), ADR-015/017/022 (DPoP), ADR-025 (dual-tier RLS).
