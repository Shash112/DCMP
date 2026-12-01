# P3-M1 — Final Live Validation Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Target database | `dcmp_c2_rbac` only |
| Host / port | `127.0.0.1:55432` |
| Prior blocked residual | Admin A missing `ORG_OWNER` after earlier suite |
| Test cleanup fix | Case 5 no longer sets `ownerRoleAssigned` |
| Conclusion | **P3-M1 FINAL LIVE VALIDATION PASS** |

Baseline comparison source: `doc/PHASE_3_M1_S19_LIVE_POSTGRES_VALIDATION_REPORT.md` Phase A snapshot.

---

## 1. Phase A — Read-only state

### Identity

| Check | Result |
| --- | --- |
| Database | **`dcmp_c2_rbac`** |
| Bootstrap | `dcmp_val_super` / `dcmp_val_super` @ `55432` |
| App role connect | `dcmp_app` / `dcmp_app` |

### Admin A roles (before restore)

| Role | Present? | Role UUID |
| --- | --- | --- |
| `ORG_ADMIN` | **Yes** | `0d2c7ffe-9a37-4b48-9fb6-1dae06c0cb71` |
| `ORG_OWNER` | **No** (expected missing) | — |

### Canonical Org A `ORG_OWNER` catalogue row

| Field | Value |
| --- | --- |
| Role UUID | `80edd4d5-c3db-42a1-bc71-fcb97ea632b2` |
| Organization | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` |
| Name | `ORG_OWNER` |
| Ambiguity | **None** (single row) |

Matches prior report’s baseline role UUID.

### Org / settings vs prior Phase A baseline

| Item | Prior Phase A | Current Phase A inspect | Match? |
| --- | --- | --- | --- |
| Org A display/logo/tz/locale | `Org A P3-M1` / `NULL` / `Europe/London` / `en-GB` | same | **Yes** |
| Org B display/logo/tz/locale | `C2.1b Fixture Organization B` / `NULL` / `UTC` / `en-US` | same | **Yes** |
| Settings A/B | none | none (`0` rows) | **Yes** |

### S19 / privileges

| Check | Result |
| --- | --- |
| S19 ledger occurrences | **1** |
| S19 SHA-256 | `f4a4d5b9aad421e68f0a4d2aa116416dfa0d55579ad46e3f74fcb6f3dde6b826` |
| Ledger total | **20** |
| `logo_url` UPDATE for `dcmp_app` | **true** |
| UPDATE columns | `display_name`, `locale`, `logo_url`, `timezone`, `updated_at` |
| Table ACL `dcmp_app` | `r` only (no table-level UPDATE) |

**Stop conditions:** none triggered.

---

## 2. Phase B — ORG_OWNER restoration

### Action

```sql
INSERT INTO public.user_roles (organization_id, user_id, role_id)
SELECT 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001',
       '80edd4d5-c3db-42a1-bc71-fcb97ea632b2'
WHERE NOT EXISTS (...same triple...);
```

| Field | Value |
| --- | --- |
| User ID | `c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001` |
| Role UUID | `80edd4d5-c3db-42a1-bc71-fcb97ea632b2` |
| Insert result | `INSERT 0 1` (one row) |
| Duplicate avoided | `WHERE NOT EXISTS` |

### Verification after restore

| Role | Role UUID |
| --- | --- |
| `ORG_ADMIN` | `0d2c7ffe-9a37-4b48-9fb6-1dae06c0cb71` |
| `ORG_OWNER` | `80edd4d5-c3db-42a1-bc71-fcb97ea632b2` |
| Assignment count for Admin A | **2** |

No other roles altered. Catalogue/mappings untouched.

---

## 3. Phase C — Live suite results

### Command

```text
pnpm --filter @dcmp/backend test:p3:m1:postgres
```

Source: corrected `organizations.controller.postgres.integration.spec.ts` (case 5 does not set `ownerRoleAssigned`).

### Aggregate

| Metric | Value |
| --- | --- |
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

Note: Suite overrides `DpopBoundAuthGuard`; not full production DPoP login proof. Case 10 emits expected simulated transaction-failure log.

---

## 4. Phase D — Post-suite fixture comparison

| Item | Expected (prior Phase A) | Post-suite | Match? |
| --- | --- | --- | --- |
| Admin A roles | `ORG_ADMIN` + `ORG_OWNER` | both present; count **2** | **Yes** |
| Org A profile/logo/tz/locale | `Org A P3-M1` / `NULL` / `Europe/London` / `en-GB` | same | **Yes** |
| Org A settings | none | none | **Yes** |
| Org B profile/logo/tz/locale | baseline | same | **Yes** |
| Org B settings | none | none | **Yes** |

No unexpected extra Admin A roles.

---

## 5. S19 and privilege verification (post-suite)

| Check | Result |
| --- | --- |
| S19 once + SHA match | **PASS** |
| Ledger rows | **20** |
| `logo_url` UPDATE | **true** |
| Table-level UPDATE for `dcmp_app` | **No** (`r` only) |

S19 was **not** re-applied.

---

## 6. Exact commands executed

1. Read-only `psql` identity / roles / catalogue / orgs / settings / S19 / privileges (Phase A).
2. Single transactional `INSERT … WHERE NOT EXISTS` for Admin A `ORG_OWNER` (Phase B).
3. Role verification `psql` (Phase B).
4. `pnpm --filter @dcmp/backend test:p3:m1:postgres` (Phase C).
5. Post-suite residual `psql` comparisons (Phase D).

---

## 7. Warnings / deviations

1. Org A display name / timezone / locale remain the prior residual values (`Org A P3-M1`, London/en-GB), matching the authorized Phase A baseline — not silently rewritten to historical C2.1b provisioner strings.
2. No other deviations.

---

## 8. Restrictions honored

| Restriction | Honored? |
| --- | --- |
| Only `dcmp_c2_rbac` | **Yes** |
| Only missing Admin A `ORG_OWNER` restored | **Yes** |
| No other role/fixture/schema/RLS/grant/migration changes | **Yes** |
| No S19 re-apply / S09 / checksum repair | **Yes** |
| No Docker wipe / service ops / AWS / KMS / `.env` | **Yes** |
| No Git mutations | **Yes** |
| Dirty/untracked preserved | **Yes** |
| No source changes during this run | **Yes** |
| No P3-M2 | **Yes** |

---

## 9. Final conclusion

### P3-M1 FINAL LIVE VALIDATION PASS

All required gates passed: identity, S19/privilege posture, Admin A role restore, live suite **10/10**, and post-suite fixtures/roles matching the verified Phase A baseline (including retained `ORG_OWNER`).

---

## 10. Stop

Awaiting Product Owner review for formal P3-M1 closure. Do not begin P3-M2 under this authorization.
