# DCMP — Architecture Gaps, Inconsistencies & Open Decisions

**Product:** Digital Checklist Management Platform (DCMP)  
**Author / Governance:** Senior Software Architect & DevOps Lead  
**Document Status:** Architecture Decisions & Risk Register  
**Last Updated:** 2026-11-23 (Phase 2.2 Milestone A ADRs accepted; implementation pending)

---

## 1. Purpose

This document formally records all architectural discrepancies, documentation gaps, technical trade-offs, and open engineering decisions identified during Phase 1 inspection of the DCMP documentation baseline.

Per project engineering rules, important architectural decisions and conflicts must not be silently resolved. Each item below requires explicit stakeholder sign-off or architectural consensus prior to production deployment.

---

## 2. Identified Discrepancies and Open Decisions

### GAP-001: Documentation Directory Naming (`docs/` vs `doc/`)

- **Context:** The existing repository structure on disk contains documentation under `DCMP/docs/`. The Phase 1 specification prompt and SRS Section 10 refer interchangeably to `doc/` and `docs/`.
- **Impact:** Potential path confusion for automated CI scripts and developers.
- **Resolution Strategy Adopted in Phase 1:**
  - Preserved the existing 16 specification documents inside `docs/` completely intact (no files renamed, moved, or deleted).
  - Created `doc/` to house the operational governance documentation (`PROJECT_DOCUMENTATION_INDEX.md`, `ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md`, `REPOSITORY_STRUCTURE.md`, `LOCAL_DEVELOPMENT_SETUP.md`).
  - Documented both paths in the README and build scripts.
- **Decision Status:** Resolved for Phase 1. Recommend keeping `docs/` as the primary folder and aliasing `doc/` in CI.

---

### GAP-002: Tenant Isolation Enforcement — Logical Query Filtering vs PostgreSQL Row-Level Security (RLS)

- **Context:**
  - The Database Design Document (DDD Section 3) specifies a shared database and schema with mandatory `organization_id UUID NOT NULL` on all 47 tenant-owned tables, supported by composite unique constraints `(organization_id, id)` and composite foreign keys.
  - The Security Design Document recommends logical application-level scoping via NestJS repositories and query services, with PostgreSQL RLS cited as a future defense-in-depth option.
  - Phase 2.1 validated dual-tier RLS SQL in disposable PostgreSQL 16 harnesses; NestJS product repositories do not yet set transaction-local tenant GUCs.
- **Trade-off (historical):**
  - _Option A (Logical Isolation only):_ NestJS query filters only.
  - _Option B (PostgreSQL RLS only):_ Database policies without application RBAC.
  - _Option C (Both):_ Application authorization + PostgreSQL RLS defense in depth.
- **Decision (2026-11-23):** **ACCEPTED — Option C.** See [ADR-031](adr/ADR-031-TENANT-ISOLATION-RLS-AND-APPLICATION-AUTHORIZATION.md).
- **Implementation status:** **NOT IMPLEMENTED** in NestJS runtime. Do not treat tenant isolation as complete until Milestone B+ wiring and two-tenant API suites pass.
- **Prior recommendation superseded:** Application-only MVP with deferred RLS is no longer the approved target.

---

### GAP-003: Shared Packages Taxonomy — `permissions` Package

- **Context:**
  - SRS Section 10 proposed: `packages/shared-types`, `packages/api-contracts`, `packages/validation-schemas`, `packages/permissions`, `packages/design-tokens`.
  - Phase 1 prompt proposed: `packages/shared-types`, `packages/api-contracts`, `packages/validation-schemas`, `packages/design-tokens`.
- **Resolution Strategy Adopted in Phase 1:**
  - Placed permission enums, role-permission matrices, and scope evaluation interfaces inside `@dcmp/shared-types/permissions` and corresponding validation schemas in `@dcmp/validation-schemas/permissions`.
  - Avoided proliferation of tiny packages during project initialization while keeping permission definitions decoupled from business logic.
- **Decision Status:** Resolved for Phase 1; can be split into a standalone `@dcmp/permissions` package if permission evaluation needs to be embedded in standalone worker microservices in the future.

---

### GAP-004: Mobile Local Persistence Driver — Drift vs sqflite

- **Context:**
  - `DCMP_Mobile_Offline_Sync_Specification_v1.0.docx` specifies a local SQLite database for the Flutter Android client.
  - Two leading Flutter/Dart SQLite libraries are available:
    1. **Drift (formerly Moor):** Type-safe Dart SQLite abstraction with compile-time query verification, automatic migrations, and reactive streams.
    2. **sqflite:** Raw SQLite wrapper with direct SQL execution and lighter compile-time footprint.
- **Recommendation:** Adopt **Drift** (`drift` + `drift_flutter`). The complex relational schema of checklists, sections, questions, conditional branches, assignments, and sync queue benefits significantly from compile-time type safety and migration tooling.
- **Decision Status:** Open for mobile lead confirmation.

---

### GAP-005: Web Authentication Session Strategy

- **Context:**
  - TAD and Security Design specify short-lived access JWTs (15 min) and rotating refresh tokens (7-30 days).
  - Next.js web applications (Customer Web and Platform Admin) can store tokens either:
    1. In-memory (access token) + HTTP-only `SameSite=Lax` cookie (refresh token).
    2. Next.js BFF / Route Handlers managing Secure HttpOnly cookies server-side.
    3. Web LocalStorage (vulnerable to XSS, discouraged by Security Design).
- **Decision (2026-11-23):** **ACCEPTED — Next.js BFF + Secure HttpOnly cookies** (option 2 family). See [ADR-032](adr/ADR-032-WEB-AUTHENTICATION-NEXTJS-BFF.md).
- **Implementation status:** **NOT IMPLEMENTED.** No BFF routes, cookie session layer, or CSRF middleware exist yet in `apps/customer-web` / `apps/platform-admin`.
- **Constraints recorded:** Access tokens must not be stored in LocalStorage; NestJS remains authoritative issuer/validator; DPoP compatibility required; customer-web and platform-admin session boundaries must remain separate.

---

### GAP-006: Local Subdomain Routing in Development

- **Context:**
  - Customer Web uses subdomains (`<tenant>.app.yourproduct.com`) to resolve tenant context.
  - In local development (`localhost`), subdomains such as `acme.localhost:3001` are supported by modern browsers (RFC 6761), but require special handling on some operating systems and development tooling.
- **Recommendation:** Support both:
  1. Subdomain parsing (`<tenant>.localhost:3001` or `lvh.me:3001`).
  2. Fallback header `X-Tenant-Slug: acme` in development and API testing.
- **Decision Status:** Accepted baseline convention for development.

---

### GAP-007: Docker Host Availability in Local Environment

- **Context:**
  - Docker Compose configuration is required for local PostgreSQL 16 and Redis 7.
  - On the current development host environment, Docker CLI / Docker daemon is not installed.
- **Impact:** Live container execution cannot be executed directly on this machine during Phase 1 verification.
- **Mitigation:**
  - Validated `docker-compose.yml` against Docker Compose v2 specification.
  - Provided clear instructions in `doc/LOCAL_DEVELOPMENT_SETUP.md` for launching services once Docker Desktop or an external Docker host is connected.
  - Documented as an active environment limitation.
- **Decision Status:** Recorded as an external environment dependency blocker.

---

### GAP-010: Backend Database Access Strategy — Prisma vs Raw SQL

- **Context:** NestJS auth currently uses raw `pg`. A local untracked `packages/database/` Prisma multi-file schema and generated client exist (Phase 2.1 ADR-004 layout). Phase 2.2 required a product-owner choice for domain data access.
- **Decision (2026-11-23):** **ACCEPTED — Prisma Client default + raw SQL for specialized operations** (RLS GUC, advanced PG features). See [ADR-033](adr/ADR-033-DATABASE-ACCESS-PRISMA-AND-RAW-SQL.md).
- **Implementation status:** **NOT IMPLEMENTED.** `@dcmp/database` is not wired into NestJS; do not claim Prisma runtime integration is complete.
- **Note:** `packages/database/` remains untracked until an explicit promotion decision.

---

### GAP-011: Database Migration Authority — Staged SQL vs Prisma Migrate

- **Context:** Phase 2.1 validated staged SQL under `infrastructure/database-validation/full-schema/migrations/`. Risk of a second competing Prisma Migrate history.
- **Decision (2026-11-23):** **ACCEPTED — Staged SQL is authoritative; Prisma schema and generated client must stay synchronized.** See [ADR-034](adr/ADR-034-DATABASE-MIGRATION-AUTHORITY-STAGED-SQL.md).
- **Implementation status:** **NOT IMPLEMENTED** as application migration apply automation / CI consistency checks. Authority decision only; migrations were not applied by Milestone A.

---

### GAP-008: Outbox Pattern & Background Event Processing

- **Context:**
  - TAD Section 3.1 states: "External side effects (email, push, PDF, S3 processing) should be queued or coordinated using an outbox pattern where delivery consistency matters."
  - BullMQ with Redis is specified for queueing.
- **Open Decision:** Determine whether an explicit `outbox_events` table is required in PostgreSQL for transactional event dispatching before BullMQ ingestion, or whether transactional BullMQ producers via Redis suffice for MVP.
- **Decision Status:** To be finalized during Backend Sprint 1.

---

### GAP-009: Workstation Toolchain Completion for Android Build and Local Container Testing

- **Context:**
  - Full end-to-end local validation on Windows requires Docker Desktop for container services (PostgreSQL 16, Redis 7) and a working Java JDK 17 / Android Virtual Device for Flutter mobile execution.
  - During Phase 1.1 verification, Node.js (v26.13.0), pnpm (v9.15.9), Git (v2.56.0), and Flutter SDK (v3.38.6) were verified operational. However, the host lacks Docker Desktop, JDK 17 binaries (`bin/java.exe`), and an active Android Virtual Device (AVD).
- **Impact:**
  - Monorepo package builds, typecheck, linting, Next.js static builds, NestJS server startup, and Flutter unit/widget tests all pass successfully.
  - Container spin-up and mobile emulator runtime launch cannot execute until the host developer installs Docker Desktop and provisions an Android Virtual Device.
- **Mitigation:**
  - Detailed remediation steps and winget commands provided in `doc/LOCAL_DEVELOPMENT_SETUP.md`.
  - CI pipeline executes containerized and isolated Linux checks independently.
- **Decision Status:** Recorded as environment operational requirements for developer onboarding.

---

## 3. Decision status summary

### Accepted (decision recorded; implementation pending)

| Decision ID | Summary             | Accepted option                                | ADR                                                                          | Implementation                         |
| ----------- | ------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------- |
| GAP-002     | Tenant isolation    | Application authorization **+** PostgreSQL RLS | [ADR-031](adr/ADR-031-TENANT-ISOLATION-RLS-AND-APPLICATION-AUTHORIZATION.md) | **NOT IMPLEMENTED**                    |
| GAP-005     | Web authentication  | Next.js BFF + Secure HttpOnly cookies          | [ADR-032](adr/ADR-032-WEB-AUTHENTICATION-NEXTJS-BFF.md)                      | **NOT IMPLEMENTED**                    |
| GAP-010     | Backend DB access   | Prisma default + raw SQL specialized           | [ADR-033](adr/ADR-033-DATABASE-ACCESS-PRISMA-AND-RAW-SQL.md)                 | **NOT IMPLEMENTED**                    |
| GAP-011     | Migration authority | Staged SQL authoritative; Prisma synchronized  | [ADR-034](adr/ADR-034-DATABASE-MIGRATION-AUTHORITY-STAGED-SQL.md)            | **NOT IMPLEMENTED** (apply tooling/CI) |

### Still open / unresolved

| Decision ID | Summary                                    | Recommended option                                      | Approver     |
| ----------- | ------------------------------------------ | ------------------------------------------------------- | ------------ |
| GAP-004     | Flutter Local SQLite Driver                | Drift (`drift_flutter`)                                 | Mobile Lead  |
| GAP-008     | Outbox table vs Direct BullMQ queueing     | Direct BullMQ for MVP; Outbox for audit-critical events | Backend Lead |
| GAP-009     | Windows Workstation Toolchain Requirements | Adopt winget standardized provisioning                  | DevOps Lead  |

ADR index: [`doc/adr/README.md`](adr/README.md).
