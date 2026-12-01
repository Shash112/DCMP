# P3-M1 — S19 Live PostgreSQL Validation Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Target database | `dcmp_c2_rbac` only |
| Host / port | `127.0.0.1:55432` |
| Conclusion | **P3-M1 LIVE VALIDATION BLOCKED** |

---

## 1. Phase A — Read-only baseline

### Database identity

| Check | Result |
| --- | --- |
| Target database | **`dcmp_c2_rbac`** |
| Bootstrap connect | `dcmp_val_super` / `dcmp_val_super` @ port `55432` |
| App connect | `dcmp_app` / `dcmp_app` @ `dcmp_c2_rbac` |
| `dcmp_app` superuser | **false** |
| `dcmp_app` BYPASSRLS | **false** |

### Migration ledger (before S19 apply)

| Item | Result |
| --- | --- |
| Row count | **19** (S00–S18) |
| Unknown / unexpected stages | **None** |
| S19 present | **No** (pending) |
| All S00–S18 SHA-256 vs on-disk | **Match** |

### S09 checksum verification

| Source | SHA-256 |
| --- | --- |
| Ledger | `d96eda6d8c6b950c6610cb2b8f75724e36a5fae7d48fa8c994fc2de3380fe7ff` |
| On-disk `S09_grants_and_auth_helpers.sql` | `d96eda6d8c6b950c6610cb2b8f75724e36a5fae7d48fa8c994fc2de3380fe7ff` |
| Match | **PASS** |

### Pre-S19 `logo_url` privilege

| Check | Result |
| --- | --- |
| `has_column_privilege(...,'logo_url','UPDATE')` | **false** |
| `dcmp_app` UPDATE columns | `display_name`, `locale`, `timezone`, `updated_at` only |

### Captured fixture baseline (Phase A snapshot — authoritative for restore/compare)

| Entity | Field | Phase A value |
| --- | --- | --- |
| Org A `c21baaaa-…` | `display_name` | `Org A P3-M1` |
| Org A | `logo_url` | `NULL` |
| Org A | `timezone` | `Europe/London` |
| Org A | `locale` | `en-GB` |
| Org A | `organization_settings` | **none** |
| Org B `c21bbbbb-…` | `display_name` | `C2.1b Fixture Organization B` |
| Org B | `logo_url` | `NULL` |
| Org B | `timezone` | `UTC` |
| Org B | `locale` | `en-US` |
| Org B | `organization_settings` | **none** |
| Admin A `c22a0001-…` | roles | **`ORG_ADMIN`**, **`ORG_OWNER`** (`role_id` `0d2c7ffe-…` / `80edd4d5-…`) |

**Phase A stop conditions:** none triggered. Proceeded to Phase B.

---

## 2. Phase B — S19 apply

### Command

```text
node infrastructure/database-validation/tools/apply-full-schema-migrations.mjs --database dcmp_c2_rbac --confirm-database dcmp_c2_rbac
```

### Result

```text
Pending stages: S19_organizations_logo_url_update_grant.sql
Applied S19_organizations_logo_url_update_grant.sql (66ms)
SUCCESS: S00–S19 applied/verified with matching checksums.
```

| Check | Result |
| --- | --- |
| Only pending stage | **S19** (S09 not re-run) |
| S19 ledger occurrences | **1** |
| Ledger SHA-256 | `f4a4d5b9aad421e68f0a4d2aa116416dfa0d55579ad46e3f74fcb6f3dde6b826` |
| On-disk S19 SHA-256 | `f4a4d5b9aad421e68f0a4d2aa116416dfa0d55579ad46e3f74fcb6f3dde6b826` |
| Ledger total rows | **20** |
| Existing ledger rows rewritten | **No** |

### Column privilege verification (post-apply)

| Check | Result |
| --- | --- |
| `logo_url` UPDATE for `dcmp_app` | **true** |
| UPDATE columns | `display_name`, `locale`, `logo_url`, `timezone`, `updated_at` |
| Table ACL for `dcmp_app` | `dcmp_app=r/…` (**SELECT only** at table level — no table-level UPDATE/`w`) |

---

## 3. Phase C — Fixture restoration to Phase A baseline

Restored using **exact Phase A values** (not reinvented C2.1b names).

| Action | Detail |
| --- | --- |
| Org A profile + logo | Set to Phase A (`Org A P3-M1`, `NULL`, `Europe/London`, `en-GB`) |
| Org B logo | Set to `NULL` |
| Settings A/B | `DELETE` where org in A/B — **0 rows deleted** (already empty) |
| Admin A `ORG_OWNER` | **Not removed** — present in Phase A baseline |

### Pre-suite verification vs Phase A

| Check | Match? |
| --- | --- |
| Org A profile/logo/tz/locale | **Yes** |
| Org B logo + profile fields | **Yes** |
| Settings A/B none | **Yes** |
| Admin A `ORG_ADMIN` + `ORG_OWNER` | **Yes** |

---

## 4. Phase D — Live suite results

### Command

```text
pnpm --filter @dcmp/backend test:p3:m1:postgres
```

### Aggregate

| Metric | Value |
| --- | --- |
| Tests | 10 |
| Pass | **10** |
| Fail | **0** |
| Skipped | 0 |
| Exit | **0** |

### Case-by-case

| Case | Result |
| --- | --- |
| 1. Authorized read own organization | **PASS** |
| 2. Authorized update profile fields | **PASS** |
| 3. Read/update branding | **PASS** |
| 4. Missing authentication denied | **PASS** |
| 5. Missing read/update permission denied | **PASS** |
| 6. Org A / Org B isolation (incl. branding/logo) | **PASS** |
| 7. Spoofed organization claim denied | **PASS** |
| 8. Disallowed / malformed fields rejected | **PASS** |
| 9. Status / privileged fields immutable | **PASS** |
| 10. Transaction failure → 503 | **PASS** |

Note: Suite overrides `DpopBoundAuthGuard`; not proof of full production DPoP login.

Case 10 logs an expected simulated `database_or_transaction` failure.

---

## 5. Phase E — Post-suite residual verification

### Comparison to Phase A baseline

| Item | Phase A | Post-suite | Match? |
| --- | --- | --- | --- |
| Org A `display_name` | `Org A P3-M1` | `Org A P3-M1` | **Yes** |
| Org A `logo_url` | `NULL` | `NULL` | **Yes** |
| Org A `timezone` | `Europe/London` | `Europe/London` | **Yes** |
| Org A `locale` | `en-GB` | `en-GB` | **Yes** |
| Org A settings | none | none | **Yes** |
| Org B `display_name` | `C2.1b Fixture Organization B` | same | **Yes** |
| Org B `logo_url` | `NULL` | `NULL` | **Yes** |
| Org B `timezone`/`locale` | `UTC` / `en-US` | same | **Yes** |
| Org B settings | none | none | **Yes** |
| Admin A roles | `ORG_ADMIN`, **`ORG_OWNER`** | **`ORG_ADMIN` only** | **NO** |
| S19 ledger once + SHA | n/a (applied in B) | present, SHA match, count 20 | **Yes** |
| `logo_url` UPDATE | granted in B | still **true** | **Yes** |
| Table-level UPDATE for `dcmp_app` | none | still `r` only | **Yes** |

### Blocking discrepancy

**Admin A lost `ORG_OWNER`** relative to the Phase A baseline.

Likely cause (test harness interaction, not speculative DB repair):

1. Phase A / pre-suite: Admin A already had `ORG_OWNER` → suite `before` sets `ownerRoleAssigned = false`.
2. Case 5 temporarily deletes `ORG_OWNER`, then in `finally` re-creates it and sets **`ownerRoleAssigned = true`**.
3. Suite `after` therefore treats the role as suite-created and **deletes** it.

Per authorization: **no additional corrective writes** were performed after detecting this mismatch.

---

## 6. Exact commands executed

1. Read-only `psql` identity / role / ledger / privilege / fixture queries (Phase A).
2. Offline SHA-256 of migration files vs ledger (Phase A).
3. `node …/apply-full-schema-migrations.mjs --database dcmp_c2_rbac --confirm-database dcmp_c2_rbac` (Phase B).
4. Post-apply privilege / ledger verification `psql` (Phase B).
5. Targeted restore SQL on Org A/B fields + empty settings delete (Phase C); **no** Admin A role deletion.
6. `pnpm --filter @dcmp/backend test:p3:m1:postgres` (Phase D).
7. Post-suite residual `psql` comparisons (Phase E).

---

## 7. Warnings / deviations

1. **BLOCKING:** Post-suite Admin A roles ≠ Phase A (`ORG_OWNER` missing).
2. Phase A fixture values already reflected prior suite residue (`Org A P3-M1`, London/en-GB, residual `ORG_OWNER`). Restoration correctly used that snapshot; historical C2.1b display name was **not** silently substituted.
3. Case 5 / `ownerRoleAssigned` interaction is a **test cleanup design defect** relative to pre-existing `ORG_OWNER`; fix requires separate PO authorization (test-only or fixture re-add).

---

## 8. Restrictions honored

| Restriction | Honored? |
| --- | --- |
| `dcmp_c2_rbac` only | **Yes** |
| No S09 modify / checksum repair | **Yes** |
| No schema / RLS / catalogue / unrelated grants | **Yes** |
| No table-level UPDATE grant | **Yes** |
| No fixture writes outside listed records | **Yes** |
| No Docker wipe / `down -v` | **Yes** |
| No AWS / KMS / `.env` / Git mutations | **Yes** |
| No service start/stop/reconfigure | **Yes** (cluster already listening) |
| Dirty/untracked preserved | **Yes** |
| No P3-M2 | **Yes** |
| No post-mismatch corrective role restore | **Yes** (stopped per Phase E) |

---

## 9. Final conclusion

### P3-M1 LIVE VALIDATION BLOCKED

| Gate | Status |
| --- | --- |
| S19 apply + `logo_url` UPDATE privilege | **PASS** |
| Live suite 10/10 | **PASS** |
| Post-suite fixtures match Phase A baseline | **FAIL** — Admin A `ORG_OWNER` removed |

**Do not close P3-M1** until PO authorizes either:

1. Re-insert Admin A `ORG_OWNER` to match Phase A and/or harden case 5 so `ownerRoleAssigned` is not set when the role pre-existed; then re-verify residuals, or  
2. Explicitly accept Phase A baseline revision without `ORG_OWNER` (not recommended without decision record).

---

## 10. Stop

Awaiting Product Owner review. No P3-M2. No further remediation under this authorization.
