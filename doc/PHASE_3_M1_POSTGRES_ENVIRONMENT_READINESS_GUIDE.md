# P3-M1 — Validation PostgreSQL Environment Readiness Guide

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Mode | **READ-ONLY** investigation (no start/stop/connect/migrate) |
| Purpose | Explain how the DCMP validation Postgres environment is intended to become available for `test:p3:m1:postgres` |
| Live availability claimed | **No** — last check found `127.0.0.1:55432` unreachable |
| P3-M1 status | Conditionally accepted; live suite still outstanding |
| P3-M2 | **Not authorized** |

---

## 1. Current known configuration

### 1.1 What P3-M1 live tests expect

From `apps/backend/src/modules/roles/__tests__/set-c22-rbac-env.ts` and the P3-M1 postgres suite:

| Setting | Intended value |
| --- | --- |
| Host | `127.0.0.1` |
| Port | `55432` |
| Database | `dcmp_c2_rbac` |
| Runtime role (Prisma / Nest) | `dcmp_app` (non-owner, NOBYPASSRLS) |
| Env flags | `NODE_ENV=test`, `DCMP_PRISMA_RUNTIME=true` |
| Command | `pnpm --filter @dcmp/backend test:p3:m1:postgres` |

Secrets are not recorded here. Local validation historically used trust auth on `127.0.0.1` for disposable credentials documented only in validation scripts (not production).

### 1.2 How PostgreSQL is intended to run

There are **two documented validation paths** for port **55432**, plus a **separate** root Compose stack that must **not** be confused with them.

| Path | Mechanism | Port | Bootstrap DB | Notes |
| --- | --- | --- | --- | --- |
| **A — Local binaries (primary on this Windows repo)** | `infrastructure/database-validation/start-pg16-validation.ps1` | `55432` | Ensures `dcmp_validation` | Uses local PG 16 under `infrastructure/database-validation/.tools/…`; data dir `infrastructure/database-validation/data/pgdata` |
| **B — Docker validation compose** | `infrastructure/docker/docker-compose.pg16-validation.yml` | `127.0.0.1:55432→5432` | `dcmp_validation` | Container `dcmp-pg16-validation`; named volume `dcmp_pg16_validation_data` |
| **C — Root app Compose (NOT validation)** | root `docker-compose.yml` | default **5432** | `dcmp_dev` | Dev Postgres/Redis — **wrong stack** for P3-M1 / C2 suites |

**Conclusion:** The service expected to expose **`55432`** is the **Phase 2.1.13 validation cluster** (local `start-pg16-validation.ps1` **or** Docker file `docker-compose.pg16-validation.yml`), **not** root `docker-compose.yml`.

Historical live inspections (e.g. C2.2-S1 preflight) observed **multiple databases on the same validation cluster**, including `dcmp_c2_rbac`, `dcmp_validation`, `dcmp_b5_tenant_isolation`, etc. That implies a **persistent multi-database cluster**, not a per-test throwaway container, when Path A/B data is retained.

### 1.3 Containerized vs locally installed

| Aspect | Finding |
| --- | --- |
| Preferred Windows path in repo scripts | **Local PostgreSQL 16 binaries** + `pg_ctl` (`start-pg16-validation.ps1`) |
| Docker alternative | Explicitly documented in compose comments and `stop-pg16-validation.ps1` |
| Root Compose | Local **development** Postgres on 5432 — unrelated to C2 RBAC validation |

Which path was last used on this workstation is **not live-verified** in this investigation (port closed). Both can bind `55432`; only one should own the port at a time.

### 1.4 How `dcmp_c2_rbac` is created and maintained

**Not created by `start-pg16-validation.ps1` alone.**

That script only:

1. `initdb` if data dir empty.
2. Starts the cluster on `55432`.
3. Ensures database **`dcmp_validation`** exists.

`dcmp_c2_rbac` is an **allowlisted isolated validation database** created/maintained by later Phase 2.1 / 2.2 full-schema tooling, notably:

- `infrastructure/database-validation/tools/apply-full-schema-migrations.mjs` (allowlists `dcmp_c2_rbac`; optional `--create-database` — **CREATE only, never DROP** per tool comments).
- Subsequent C2.1 / C2.2 provisioners and verifiers that hard-target `dcmp_c2_rbac` (catalogue, org baselines, S1 user fixtures, etc.).

Historical docs state `dcmp_c2_rbac` already held S00–S18 ledger, RBAC seeds, and C2.2-S1 fixtures when the cluster was up. **This investigation did not connect to Postgres**, so current presence of `dcmp_c2_rbac` after a restart is **unknown until an authorized operator verifies**.

### 1.5 How `dcmp_app` is configured

- Application / least-privilege runtime role created as part of staged full-schema migrations (S00 family) on validation DBs.
- Nest Prisma must authenticate **directly as `dcmp_app`** when `DCMP_PRISMA_RUNTIME=true` (see `.env.example` comments — no elevated `SET SESSION AUTHORIZATION` fallback).
- Role posture historically verified as NOSUPERUSER / NOBYPASSRLS with tenant GUC required for RBAC reads.
- P3-M1 suite uses `dcmp_app` via `DATABASE_URL` from `set-c22-rbac-env.ts`.

### 1.6 Persistent vs disposable

| Store | Persistence |
| --- | --- |
| Path A data dir `infrastructure/database-validation/data/` | **Gitignored** (`.gitignore`); survives stop/start **unless** wiped |
| Path B volume `dcmp_pg16_validation_data` | Docker named volume; survives `down` **without** `-v` |
| Tooling language | Often calls the cluster “disposable validation” — meaning **not production**, not “always safe to wipe” |

**Important:** Existing C2 fixtures and `dcmp_c2_rbac` content live **inside** that persistent data. A wipe recreates an empty (or bootstrap-only) cluster and **destroys** validation databases unless rebuilt under separate authorization.

---

## 2. Approved / documented startup procedure

### 2.1 Documented commands (NOT EXECUTED by this investigation)

#### Path A — Local binaries (documented in Phase 2.1.13 / auth reports)

```powershell
# NOT EXECUTED — requires separate Product Owner / operator authorization
powershell -ExecutionPolicy Bypass -File infrastructure/database-validation/start-pg16-validation.ps1
```

Stop (without wipe):

```powershell
# NOT EXECUTED
powershell -ExecutionPolicy Bypass -File infrastructure/database-validation/stop-pg16-validation.ps1
```

Destructive wipe (high risk):

```powershell
# NOT EXECUTED — DESTROYS validation data directory
powershell -ExecutionPolicy Bypass -File infrastructure/database-validation/stop-pg16-validation.ps1 -Wipe
```

**Prerequisites (from scripts/docs):**

- Local PG 16 binaries available under `infrastructure/database-validation/.tools/pgsql16/pgsql` or path in `.tools/pgroot.txt`.
- Port `55432` free.
- Operator authorization to start the validation cluster.

#### Path B — Docker validation compose

```text
# NOT EXECUTED — requires Docker Desktop + separate authorization
docker compose -f infrastructure/docker/docker-compose.pg16-validation.yml up -d
```

Destructive teardown (high risk):

```text
# NOT EXECUTED — `-v` REMOVES named volume dcmp_pg16_validation_data
docker compose -f infrastructure/docker/docker-compose.pg16-validation.yml down -v
```

Safer stop without volume delete (if Compose supports continuing without `-v`):

```text
# NOT EXECUTED — still requires authorization; does not use -v
docker compose -f infrastructure/docker/docker-compose.pg16-validation.yml down
```

#### Incorrect path for P3-M1

```text
# NOT the P3-M1 validation cluster (port 5432 / dcmp_dev)
docker compose up -d
```

### 2.2 Documentation gap

There is **no single P3-M1-specific operator runbook** that says:

1. Start validation cluster (A or B).  
2. Verify `dcmp_c2_rbac` still exists.  
3. Verify `dcmp_app` can connect.  
4. Run `test:p3:m1:postgres`.

Operators must assemble that sequence from Phase 2.1.13 / C2 preflight reports and the scripts above. **This guide does not invent missing recreate/fixture steps.** If `dcmp_c2_rbac` is missing after a wipe or fresh init, rebuilding requires **separate authorized** migration/fixture procedures — not covered as “just start Postgres.”

---

## 3. Data and security risks of starting the environment

| Action | Risk | Authorization needed? |
| --- | --- | --- |
| `start-pg16-validation.ps1` when data dir **already populated** | Starts existing cluster; should **not** drop DBs; should **not** apply migrations | **Yes** — service start |
| `start-pg16-validation.ps1` on **empty** data dir | `initdb` + creates **`dcmp_validation` only** — **`dcmp_c2_rbac` absent** until rebuilt | **Yes** — and further rebuild auth |
| `stop-pg16-validation.ps1 -Wipe` | **Deletes** `data/` — all validation DBs/fixtures lost | **Explicit wipe approval** |
| Docker `up -d` with existing volume | Restores prior volume contents if volume intact | **Yes** — service start |
| Docker `down -v` | **Destroys** `dcmp_pg16_validation_data` | **Explicit wipe approval** |
| Root `docker compose up` | Starts **wrong** Postgres (5432); does not satisfy 55432 gate | Avoid for this gate |
| Re-running migrations / provisioners | Can change schema, grants, RLS, fixtures | **Separate PO authorization** — **not** implied by “start cluster” |
| Grant changes / S5-D | Out of scope; still not approved | Do not perform |

**Starting the cluster alone** (Path A with existing data, or Path B without `-v`) is the lowest-risk path to restore **listener** availability **if** persistent data still holds `dcmp_c2_rbac`. It still requires **Product Owner / operator authorization** because prior gates forbade service start/stop.

---

## 4. Security and permission considerations

- Validation superuser historically: `dcmp_val_super` (bootstrap / provision tools).
- Nest/Prisma for P3-M1: **`dcmp_app` only**.
- Do not point Nest at `dcmp_val_super`, `dcmp_migrator`, or owner roles.
- Do not use root Compose credentials (`dcmp_user` / `dcmp_dev`) for this suite.
- Trust auth on `127.0.0.1` is a **local validation** pattern — not a production posture.
- Dual-track note (from Phase 2 D-lite): auth store often uses `dcmp_validation` while Prisma uses `dcmp_c2_rbac`. P3-M1 postgres suite (as written) focuses on Prisma/`dcmp_c2_rbac` with DPoP guard overridden — it does **not** require re-proving the D-lite login bridge for its cases.

---

## 5. Readiness checklist before running P3-M1 postgres suite

Perform only under authorization that allows **non-destructive** checks / suite execution. Items marked **live** require the listener to be up.

1. Confirm `127.0.0.1:55432` accepts TCP connections.  
2. Confirm current database name for the suite target is **`dcmp_c2_rbac`** (not `dcmp_dev`, not only `dcmp_validation`).  
3. Confirm session/runtime user for Nest URL is **`dcmp_app`**.  
4. Confirm role is not superuser / not BYPASSRLS (use existing verify tooling if authorized — e.g. patterns in `verify-dcmp-app-runtime-role.mjs` / C2 preflights; adapt target DB carefully).  
5. Confirm C2 fixtures still present (Org A/B UUIDs used by the suite).  
6. Then run:

```text
pnpm --filter @dcmp/backend test:p3:m1:postgres
```

7. Record results in a live verification report; do not weaken assertions.

**This investigation did not perform steps 1–7 as live proof** beyond noting historical unreachability of port 55432.

---

## 6. Missing documentation / unresolved uncertainties

| Gap | Detail |
| --- | --- |
| Which path (A vs B) this workstation last used | Unknown while port is down |
| Whether `data/pgdata` or Docker volume still contains `dcmp_c2_rbac` | **Unknown** without connect / volume inspect (not done) |
| Single consolidated “start + verify + P3-M1 test” runbook | **Missing** — must be assembled from multiple Phase 2 docs |
| Automatic recreate of `dcmp_c2_rbac` on start | **Does not exist** — start scripts do not recreate C2 DB |
| Whether Docker Desktop is installed/usable here | Prior architecture notes recorded Docker as an environment limitation on some hosts; not re-verified |

---

## 7. Recommended operator decision (for Product Owner)

1. **Authorize a non-destructive start** of the **existing** validation cluster (prefer Path A `start-pg16-validation.ps1` **without** `-Wipe`, or Path B `up -d` **without** `-v`), only if the intended data store is believed intact.  
2. **Forbid** `-Wipe` / `down -v` unless accepting full rebuild of all validation DBs.  
3. After start, authorize **read-only identity checks**, then `test:p3:m1:postgres`.  
4. If `dcmp_c2_rbac` is missing or fixtures are gone, treat that as a **separate rebuild authorization**, not part of a simple start.

Until then, P3-M1 remains **conditionally accepted**. **P3-M2 remains unauthorized.**

---

## 8. Restrictions honored by this investigation

- No start/stop/restart of PostgreSQL, Docker, or other services  
- No Compose up/down executed  
- No volume delete/recreate  
- No PostgreSQL connect/modify  
- No migrations, SQL, grants, fixtures  
- No `.env` changes; no AWS/KMS; no Git mutations  
- No application/test source changes  
- Dirty/untracked files preserved  
- No P3-M2  
- No claim of current DB availability or identity beyond “port previously unreachable”

---

## 9. Stop

Readiness guide complete. Awaiting Product Owner review before any environment operation or further implementation.
