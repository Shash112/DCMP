# P3-M1 — Live PostgreSQL Verification Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Mode | PO-authorized non-destructive Path A cluster start + read-only identity checks + live suite |
| Target suite | `pnpm --filter @dcmp/backend test:p3:m1:postgres` |
| Database | `dcmp_c2_rbac` |
| Runtime role | `dcmp_app` |
| Host / port | `127.0.0.1:55432` |
| Source / product changes | **None** |
| Schema / grants / fixtures / migrations modified | **None** |
| Suite executed | **Yes** — **8 pass / 2 fail / 0 skipped** |
| Recommendation | **Do not close P3-M1 unconditionally** — branding `logo_url` UPDATE privilege gap |

Secrets and full connection strings are **not** recorded in this report.

---

## 1. Existing data-directory inspection

| Check | Result |
| --- | --- |
| Path | `infrastructure/database-validation/data/pgdata` |
| Directory present | **Yes** |
| `PG_VERSION` | **16** (initialized cluster) |
| Ambiguous / empty / missing | **No** |
| `initdb` required | **No** — existing initialized cluster |
| Docker chosen as alternative | **No** |

### Startup script reuse vs wipe

Reviewed `infrastructure/database-validation/start-pg16-validation.ps1`:

| Behavior | Assessment |
| --- | --- |
| `initdb` | Runs **only if** `PG_VERSION` is absent |
| With existing `PG_VERSION` | Starts via `pg_ctl` on the same data dir (reuse) |
| Wipe / recreate | **Not** performed by start script |
| Ensures `dcmp_validation` exists | `CREATE DATABASE` only if missing — does **not** touch `dcmp_c2_rbac` |
| `-Wipe` / `down -v` / root Compose | **Not** used |

**Step 1 verdict:** Proceed with authorized start of the existing cluster.

---

## 2. Startup command and result

| Item | Value |
| --- | --- |
| Command | `powershell -ExecutionPolicy Bypass -File infrastructure/database-validation/start-pg16-validation.ps1` |
| Result | **Success** — `server started` on `127.0.0.1:55432` |
| Note | Script process remained attached after “server started”; listener became reachable and stayed up |
| Destructive recovery | **Not attempted** |
| Alternative environment | **Not used** |

No stop/restart/reconfiguration beyond this single authorized start.

---

## 3. Database identity and runtime role verification

| Check | Result |
| --- | --- |
| `127.0.0.1:55432` reachable | **PASS** |
| Database `dcmp_c2_rbac` exists / connectable | **PASS** |
| Application connection uses `dcmp_app` | **PASS** (`current_user` / `session_user` = `dcmp_app`) |
| Prisma runtime identity log | **PASS** — suite logged identity OK for `dcmp_app` @ `dcmp_c2_rbac` on `55432` |
| `dcmp_app` superuser | **PASS** — `rolsuper=false` |
| `dcmp_app` BYPASSRLS | **PASS** — `rolbypassrls=false` |

---

## 4. Fixture verification

| Check | Result |
| --- | --- |
| Org A (`c21baaaa-…`) | **Present** |
| Org B (`c21bbbbb-…`) | **Present** |
| C2 users (Admin/Employee A/B) | **Present** (4/4) |
| Role assignments | Org A: `ORG_ADMIN`, `EMPLOYEE` (+ harness may assign `ORG_OWNER` during suite); Org B: `ORG_ADMIN`, `EMPLOYEE` |
| Tenant roles on A/B | **14** roles across both orgs |
| C2 RBAC catalogue / prior data | **Intact** for identity purposes (no wipe/rebuild) |

Read-only probes only. No fixture rebuild.

---

## 5. Exact test command and case-by-case results

### Command

```text
pnpm --filter @dcmp/backend test:p3:m1:postgres
```

### Aggregate

| Metric | Value |
| --- | --- |
| Tests | 10 |
| Pass | **8** |
| Fail | **2** |
| Skipped | **0** |
| Exit status | **1** |

### Case results

| Case | Result | Notes |
| --- | --- | --- |
| 1. Authorized read own organization | **PASS** | Live GET `/organizations/current` under trusted tenant + RLS |
| 2. Authorized update profile fields | **PASS** | Live PATCH profile (`display_name` / `timezone` / `locale`) |
| 3. Read/update branding | **FAIL** | PATCH branding with `logoUrl` → Prisma `42501` → HTTP **503** |
| 4. Missing authentication denied | **PASS** | |
| 5. Missing read/update permission denied | **PASS** | Live PermissionsGuard allow/deny |
| 6. Org A / Org B isolation (incl. branding/logo) | **FAIL** | Org B branding seed `organizations.update(logo_url)` → Prisma `42501` before isolation assertions complete |
| 7. Spoofed organization claim denied | **PASS** | Spoofed tenant claim does not change context |
| 8. Disallowed / malformed fields rejected | **PASS** | |
| 9. Status / privileged fields immutable | **PASS** | |
| 10. Transaction failure → 503 | **PASS** | Fail-closed path exercised |

### Isolation / branding / permission summary

| Concern | Live outcome |
| --- | --- |
| Org A/B profile isolation | **Partially proven** via cases 1–2, 5, 7; case 6 aborted before full branding/logo isolation assertions |
| Org A/B branding + logo isolation | **Not proven** — blocked by `logo_url` UPDATE privilege |
| Permission allow/deny | **PASS** (case 5) |
| Spoofed tenant rejection | **PASS** (case 7) |
| Transaction failure handling | **PASS** (case 10) |

### Root cause (read-only diagnosis; no remediation applied)

PostgreSQL error on failing paths:

- SQLSTATE **`42501`**
- Message reported by Prisma: `permission denied for table organizations`
- Occurs specifically when updating `organizations.logo_url`

Column privilege inventory for `dcmp_app` on `public.organizations` (read-only):

| Column | SELECT | UPDATE |
| --- | --- | --- |
| `display_name` | Yes | **Yes** |
| `timezone` | Yes | **Yes** |
| `locale` | Yes | **Yes** |
| `updated_at` | Yes | **Yes** |
| `logo_url` | Yes | **No** |
| Other org columns | SELECT only | No |

`organization_settings` columns used for branding JSON (`settings`, etc.) **do** grant INSERT/SELECT/UPDATE to `dcmp_app`.

Authoritative grant source that built this DB (full-schema path):

```text
infrastructure/database-validation/full-schema/migrations/S09_grants_and_auth_helpers.sql
GRANT UPDATE (display_name, timezone, locale, updated_at) ON public.organizations TO dcmp_app;
```

(`logo_url` omitted.)

Earlier Phase 2.1.13 disposable SQL (`sql/07_apply_grants_and_triggers.sql`) **did** include `logo_url` in the UPDATE column list, but that is **not** what is applied on live `dcmp_c2_rbac`.

**Conclusion:** Failures are an **existing privilege mismatch** for P3-M1 branding writes to `organizations.logo_url`, not an application assertion bug and not an RLS BYPASS issue.

### Residual suite side-effect (observed; not repaired)

Suite `after` restore includes `logo_url` and therefore hit `42501`, so teardown did not fully reverse harness mutations. Post-suite read-only observation:

| Item | Observed |
| --- | --- |
| Org A `display_name` | Left as suite value `Org A P3-M1` (not restored) |
| Org A `logo_url` | `NULL` |
| Org A `organization_settings` rows | `0` |
| Admin A roles | Still includes harness `ORG_OWNER` in addition to `ORG_ADMIN` |

**No cleanup was performed** under this authorization.

---

## 6. Live versus mocked evidence distinction

| Evidence class | Status |
| --- | --- |
| Live PostgreSQL + Prisma + `TenantTransactionService` + GUC/RLS as `dcmp_app` | **Executed** — 8/10 pass |
| Live PermissionsGuard resolution against catalogue | **PASS** (case 5) |
| Live branding `logo_url` write path | **FAIL** (privilege) |
| Mocked unit / mocked Nest HTTP | Prior reports only; **not** re-run in this gate |
| Full production DPoP login flow | **Not proven** — suite **overrides** `DpopBoundAuthGuard` with a test harness |

Do **not** treat this suite as proof of end-to-end production DPoP authentication.

---

## 7. Failures, skipped tests, remaining limitations

1. **Case 3 FAIL** — branding PATCH including `logoUrl` denied by column privileges → mapped to 503.
2. **Case 6 FAIL** — Org B logo seed UPDATE denied; branding/logo isolation assertions not completed.
3. **No skipped tests.**
4. **Grant gap:** `dcmp_app` lacks `UPDATE (logo_url)` on `organizations` in `dcmp_c2_rbac` (S09), while product API stores logo on that column.
5. **Teardown incomplete** possible due to same privilege gap (not repaired here).
6. Suite still uses DPoP guard override — production DPoP login remains out of scope for this gate.
7. No code/schema/grant changes were made to force a pass.

### Smallest remediation options (for PO decision only — **not executed**)

1. **Privilege alignment (DB):** authorize `GRANT UPDATE (logo_url) ON public.organizations TO dcmp_app` (and align `S09` / migration ledger) so runtime matches product design and earlier 2.1.13 grant intent; then re-run the suite.
2. **Storage redesign (app):** stop writing logo to `organizations.logo_url` and keep logo only under `organization_settings.settings.branding` (would require product/API decision + code/test updates under separate authorization).

---

## 8. Confirmation — no destructive or unauthorized operations

| Restriction | Honored? |
| --- | --- |
| Only authorized Path A start | **Yes** |
| No `stop-pg16-validation.ps1 -Wipe` | **Yes** |
| No Docker Compose / `down -v` / root Compose | **Yes** |
| No `initdb` / DB recreate / volume delete | **Yes** |
| No migrations, SQL changes, grants, RLS, fixture rebuild | **Yes** |
| No `.env` / AWS / KMS | **Yes** |
| No Git mutations | **Yes** |
| Dirty / untracked files preserved (incl. `packages/database/`) | **Yes** |
| No application source or test modifications | **Yes** |
| No assertion weakening / skips added | **Yes** |
| No P3-M2 | **Yes** |
| No repair after test failure | **Yes** |

---

## 9. Recommendation for final P3-M1 acceptance

**Do not grant unconditional P3-M1 closure.**

| Area | Verdict |
| --- | --- |
| Validation cluster reuse + identity + role posture | **PASS** |
| Live profile read/update, authz deny, spoof reject, fail-closed 503 | **PASS** |
| Live branding / logo write + Org A/B branding isolation | **FAIL** — blocked by missing `dcmp_app` `UPDATE (logo_url)` |
| Overall live gate | **FAIL (8/10)** |

**Recommended PO disposition:** keep P3-M1 **conditionally accepted / open** until either (a) an authorized grant/migration alignment for `logo_url` is applied and the suite re-run to **10/10**, or (b) an authorized product decision relocates logo storage and tests are updated accordingly.

**Do not begin P3-M2** until the Product Owner decides whether P3-M1 can be formally closed.

---

## 10. Stop

Live verification complete. Report filed. **Awaiting Product Owner review.** No further work under this authorization.
