# P3-M3.1 S20 — Validation Database Application & Post-Apply Verification Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Target database | **`dcmp_c2_rbac` only** |
| Stage applied | **S20** (`S20_organization_domains_lifecycle_and_domains_manage.sql`) |
| Result | **PASS — S20 applied and verified** |
| Phase B | **Not started** |

Evidence classes below are labeled: **Static**, **Live PG**, **Unit**, **Integration/HTTP** (none for Nest).

---

## 1. Target identity and connection verification (Live PG)

| Check | Result |
| --- | --- |
| Database name | `dcmp_c2_rbac` |
| Host / port | `127.0.0.1` / `55432` |
| Connected user | `dcmp_val_super` |
| Server address | `127.0.0.1/32` |
| Version | PostgreSQL 16.10 (Visual C++ build 1944, 64-bit) |
| Intended isolated validation DB | **Yes** (allowlisted runner target; local validation port) |
| Production-like indicators | **None** (port ≠ 5432/5433; env label `local-validation`; name is fixture RBAC DB) |

Identity probe (no credentials logged):

```text
dcmp_c2_rbac|dcmp_val_super|127.0.0.1/32|55432|PostgreSQL 16.10...
```

**STOP criteria not triggered.** No other database was connected for apply.

---

## 2. Pre-apply migration ledger and checksum (Live PG + Static)

### Ledger (pre)

| Metric | Value |
| --- | --- |
| Row count | **20** (S00–S19) |
| S19 present | **Yes** |
| S20 present | **No** |
| Next expected stage | **S20** |

S19 ledger sha256: `f4a4d5b9aad421e68f0a4d2aa116416dfa0d55579ad46e3f74fcb6f3dde6b826`

### S20 source (Static)

| Metric | Value |
| --- | --- |
| Path | `infrastructure/database-validation/full-schema/migrations/S20_organization_domains_lifecycle_and_domains_manage.sql` |
| Bytes | 7557 |
| SHA-256 | `c8add43a116bd45fbd29453c92c01b758d74b0931e9b53e464efd2f6d31f4677` |
| On-disk stages | 21 files; runner `EXPECTED_STAGES` includes S20 |
| S00–S19 modified during this task | **No** |

Full S20 SQL inspected: additive columns, fail-closed primary clear, CHECKs, indexes, `customer.domains.manage` seed, ORG_OWNER/ORG_ADMIN mapping by exact role name, post-asserts. No SECURITY DEFINER / RLS / grant changes.

---

## 3. Pre-apply data impact snapshot (Live PG)

| Metric | Value |
| --- | --- |
| Total `organization_domains` rows | **0** |
| Primary rows | **0** |
| Orgs with primary | **0** |
| Duplicate primaries | **0** |
| Hostname duplicates | **0** |
| Lifecycle columns present | **No** (only `id`, `organization_id`, `hostname`, `is_primary`, `created_at`) |

**Backfill impact:** clearing unverified primaries affects **0** rows. No conflict with approved constraints. No improvised data repair required.

---

## 4. Pre-apply role/permission mapping analysis (Live PG + Static)

| Metric | Value |
| --- | --- |
| `customer.domains.manage` rows | **0** (not yet seeded) |
| Customer permission count | **41** |
| `role_permissions` total | **322** (161 × 2 orgs) |
| ORG_OWNER + ORG_ADMIN role rows | **4** (2 orgs × 2) |
| EMPLOYEE role rows | **2** |
| Platform roles | **4** |
| Ambiguous names matching `%ORG_OWNER%` / `%ORG_ADMIN%` besides exact | **0** |

S20 maps via `r.name IN ('ORG_OWNER','ORG_ADMIN')` on `public.roles` only — cannot touch `platform_roles`. Scope unambiguous.

---

## 5. Pre-apply RLS and privilege snapshot (Live PG)

| Item | Value |
| --- | --- |
| Table owner | `dcmp_migrator` |
| RLS / FORCE RLS | `true` / `true` |
| Policies on `organization_domains` | `app_organization_domains_p` (permissive ALL `dcmp_app`, qual=`true`), `app_organization_domains_r` (restrictive org GUC), `padmin_organization_domains_p/r` |
| `dcmp_app` | super=`false`, bypassrls=`false`, login=`true` |
| `dcmp_sec_definer` | super=`false`, bypassrls=`false`, login=`false` (NOLOGIN) |
| S15 password_recovery_tokens policies | present (5) |
| `sec_definer_%` policies total | **13** |
| Branding/public resolve functions | **0** |

Note: pre-existing `app_organization_domains_p` USING (`true`) is the S08 permissive+restrictive pattern, **not** introduced by S20.

---

## 6. S20 application command and result (Live PG)

```text
node infrastructure/database-validation/tools/apply-full-schema-migrations.mjs \
  --database dcmp_c2_rbac --confirm-database dcmp_c2_rbac \
  --host 127.0.0.1 --port 55432 --user dcmp_val_super
```

```text
Pending stages: S20_organization_domains_lifecycle_and_domains_manage.sql
Applied S20_organization_domains_lifecycle_and_domains_manage.sql (84ms)
SUCCESS: S00–S20 applied/verified with matching checksums.
```

Idempotent re-run immediately after:

```text
Database is current: all S00–S20 checksums verified; no SQL applied.
```

No other stage applied. No manual partial SQL. No rollback executed.

---

## 7. Post-apply schema verification (Live PG)

### Columns

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `verification_status` | text | NO | `'pending_verification'::text` |
| `challenge_kind` | text | YES | none |
| `challenge_secret_hash` | text | YES | none |
| `challenge_expires_at` | timestamptz | YES | none |
| `challenge_consumed_at` | timestamptz | YES | none |
| `verified_at` | timestamptz | YES | none |
| `revoked_at` | timestamptz | YES | none |

Existing columns unchanged (`hostname` UNIQUE, FK to `organizations`, composite unique `(organization_id,id)`).

### Constraints present

- `organization_domains_verification_status_check`
- `organization_domains_challenge_kind_check`
- `organization_domains_primary_requires_verified_check`
- `organization_domains_lifecycle_timestamps_check`
- `organization_domains_hostname_key` (UNIQUE)
- `organization_domains_organization_id_fkey`

### Indexes present

- `organization_domains_one_primary_per_org` (UNIQUE partial `WHERE is_primary`)
- `organization_domains_org_verification_status_idx`
- Existing hostname / PK / org+id uniques preserved

Ledger S20 sha256 matches source: `c8add43a116bd45fbd29453c92c01b758d74b0931e9b53e464efd2f6d31f4677`. Ledger count **21**. Unexpected stages: **0**.

---

## 8. Backfill verification (Live PG)

| Metric | Pre | Post |
| --- | --- | --- |
| Total domains | 0 | 0 |
| Primary rows | 0 | 0 |
| Pending primary | n/a | 0 |
| Revoked primary | n/a | 0 |
| Cleared primaries | expected 0 | **0** |

No unverified primary was marked verified. No automatic primary reassignment. Matches pre-apply impact (empty table).

---

## 9. Permission mapping verification (Live PG)

| Check | Result |
| --- | --- |
| `customer.domains.manage` rows | **1** |
| Customer permission total | **42** (was 41) |
| `role_permissions` total | **326** (was 322; +4 = 2 roles × 2 orgs) |
| Per-org RP | **163** / **163** |
| ORG_OWNER mapped | **2** (one per org) |
| ORG_ADMIN mapped | **2** |
| EMPLOYEE mapped | **0** |
| Other customer roles mapped | **0** |
| Platform `platform_role_permissions` for this key | **0** |
| Platform RP total | **55** (unchanged) |

Matches approved inventory expectation of **163** customer pairs / org and **218** overall pairs (55+163).

---

## 10. Live PostgreSQL role / RLS / privilege evidence (Live PG)

| Check | Post-apply evidence |
| --- | --- |
| `dcmp_app` NOSUPERUSER / NOBYPASSRLS | `false\|false` (+ login true) |
| `dcmp_sec_definer` NOLOGIN / NOSUPERUSER / NOBYPASSRLS | `false\|false\|false` (super\|bypass\|login) |
| FORCE RLS on `organization_domains` | `true\|true` |
| Owner | `dcmp_migrator` |
| Policies unchanged | same 4 policies as pre-apply |
| New `sec_definer` domain policies | **0** |
| Branding / resolve_public functions | **0** |
| New EXECUTE for branding to `dcmp_app` | **0** |
| `dcmp_app` table privs on domains | SELECT,INSERT,UPDATE,DELETE (unchanged posture) |
| S15 token policies | **5** |
| `sec_definer_%` policy count | **13** (unchanged) |

**No new USING (true) policy introduced by S20.** Pre-existing S08 permissive qual remains.

---

## 11. Existing validation suite results

### Unit (no DB)

| Suite | Result |
| --- | --- |
| `c21b-mapping-exact-set.unit.test.mjs` | **14/14 PASS** |
| `provision-c22-s1-user-fixtures.unit.test.mjs` | **17/17 PASS** |

### Live PG verifiers

| Suite | Result | Notes |
| --- | --- | --- |
| `verify-c21b-mappings.mjs` | **19 PASS / 1 FAIL** | FAIL is stale hardcode `customer total 322` while live total is correctly **326**. Exact-set per org **163** PASS. Not a schema defect. |
| `verify-c21a-catalogue.mjs` | **57/58 PASS** | FAIL is pre-existing C2.1a assertion “No platform_role_permissions rows” while S18 legitimately has **55** — unrelated to S20. Ledger/S20 checksums **PASS**. Customer count **42** **PASS**. |
| `apply-full-schema-migrations.mjs` re-run | **PASS** (no SQL applied) | Idempotent |
| `verify-dcmp-app-runtime-role.mjs` | **Not applicable** | Tool refuses `dcmp_c2_rbac` (only `dcmp_full_schema_b2`) — scoped elsewhere; not run against another DB |

### Integration/HTTP

**Not claimed.** Nest Phase B not authorized / not started.

No destructive fixture provisioning or reset commands were run.

---

## 12. Deviations, failures, warnings

1. **`verify-c21b-mappings.mjs` hardcodes `customer total 322`** while post-S20 total is correctly **326**. Phase A residual verifier line; live exact-set evidence is good. **No DB repair performed.** Recommend a separately authorized one-line verifier update.
2. **`verify-c21a-catalogue.mjs` still asserts zero `platform_role_permissions`** — obsolete since S18; pre-existing; not caused by S20.
3. **`verify-dcmp-app-runtime-role.mjs` cannot target `dcmp_c2_rbac`** — tool allowlist; role attributes verified via direct catalog queries instead.
4. **Empty `organization_domains` table** — backfill path not exercised by live rows on this DB; constraints/indexes still created and verified.

None of the above are S20 apply failures.

---

## 13. Exact files modified

| File | Change in this task |
| --- | --- |
| `doc/PHASE_3_M3_1_S20_VALIDATION_APPLY_REPORT.md` | **Created** (this report) |

**No other source files modified.** S20 SQL not altered after apply. Prisma not touched. No Git mutations.

---

## 14. Confirmation — scope boundaries

| Restriction | Honored? |
| --- | --- |
| Only database `dcmp_c2_rbac` | **Yes** |
| Only migration S20 applied | **Yes** |
| S00–S19 untouched | **Yes** |
| No SECURITY DEFINER / RLS / grant changes beyond S20 seed rows | **Yes** |
| No Nest / DNS / public resolver / Redis / frontend | **Yes** |
| No `.env` / secrets / AWS / KMS / service restarts | **Yes** |
| No Git add/commit/push/reset/clean/stash | **Yes** |
| No Docker volume wipe / `down -v` | **Yes** |
| `packages/database/` preserved | **Yes** |
| Phase B not started | **Yes** |

---

## Conclusion

### S20 VALIDATION APPLY — PASS

S20 is applied on `dcmp_c2_rbac` with matching ledger checksum, approved schema/constraints/indexes, correct ORG_OWNER/ORG_ADMIN permission mappings, and unchanged FORCE RLS / S15 / role attributes. Verifier residuals (322 hardcode; C2.1a platform RP assertion) are documented, not repaired.

**STOP. Do not begin Phase B. Await Product Owner review.**
