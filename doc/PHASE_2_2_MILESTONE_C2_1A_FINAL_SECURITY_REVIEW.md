# Phase 2.2 Milestone C2.1a — Final Security Review (Read-Only)

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Nature | **Read-only** review of prepared C2.1a artifacts |
| Scope | S17 proposal, runner patch doc, verify script, live runner, implementation plan |
| Recommendation | **PASS WITH LIMITATIONS** |

---

## 1. Executive summary

Prepared C2.1a artifacts are **security-acceptable** for separate product-owner execution authorization. The proposed S17 SQL correctly seeds split catalogues, grants **SELECT-only** on `public.permissions` to `dcmp_app`, introduces **no** `platform_*` grants to `dcmp_app`, and stays within C2.1a scope (no role↔permission mappings, no org bootstrap helper, no SECURITY DEFINER).

The proposed runner patch is **complete and minimal** relative to the current runner: all five `S00–S16` operator strings are covered; S00–S16 stage ordering is preserved; `dcmp_c2_rbac` is the only new allowlist entry; dual confirmation and forbidden-database refusals remain intact.

Limitations are confined to **validation depth** (not SQL privilege design): UPDATE/DELETE/TRUNCATE denials are asserted via `has_table_privilege` rather than live `dcmp_app` sessions (INSERT is live); and the verify script header claims “never mutates” while attempting a denied INSERT. These do **not** require revising S17 SQL before authorization, but should be addressed or accepted explicitly at execute time.

---

## 2. Findings by severity

### High

*None.*

### Medium

*None blocking.*

### Low

| ID | Finding | Location | Impact |
| --- | --- | --- | --- |
| **L1** | Negative privilege coverage is mixed: INSERT denial uses a live `dcmp_app` session; UPDATE/DELETE/TRUNCATE rely only on `has_table_privilege` | `verify-c21a-catalogue.mjs` L362–371 vs L383–391 | ACL design is still correct; defense-in-depth session proof is incomplete for non-INSERT DML |
| **L2** | Script header states “Never mutates data” but issues an INSERT probe that would mutate if grants were wrong | `verify-c21a-catalogue.mjs` L12–13, L383–391 | Documentation inconsistency; if INSERT unexpectedly succeeded, a probe row could remain (test would FAIL) |
| **L3** | Platform role **count** `= 4` is brittle if unrelated `platform_roles` rows ever exist; mitigated by exact name-set check | `verify-c21a-catalogue.mjs` L252–259, L289–301 | Acceptable for fresh `dcmp_c2_rbac`; exact-set check is authoritative |

### Informational

| ID | Note |
| --- | --- |
| **I1** | C2.1b role→permission mapping ambiguity remains deferred by design — correct for C2.1a |
| **I2** | Optional namespace CHECK constraints on `permissions` / `platform_permissions` were not included — acceptable; structure already separates tables |
| **I3** | S17 not yet in `migrations/`; live runner still S00–S16 — correct preparation posture |
| **I4** | `public.permissions` has no RLS (S08); SELECT grant makes the full customer key catalogue visible to `dcmp_app` — intended for D2 |

---

## 3. SQL review results

**File:** `infrastructure/database-validation/full-schema/proposals/S17_rbac_catalogue_seed_and_permissions_select_grant.sql`

### 3.1 Customer keys (41) vs Matrix §7

Compared line-by-line to `docs/DCMP_User_Roles_and_Permissions_Matrix_v1.0.docx` §7 customer sections.

| Check | Result |
| --- | --- |
| Count | **41** (L30–70) |
| Keys exact | **PASS** — matches matrix / C2.0 catalogue |
| Descriptions | **PASS** — match Matrix §7 text (including trailing periods) |
| Target table | `public.permissions` only |
| Namespace | All `customer.*` — **no** `platform.*` mixed in |

### 3.2 Platform keys (24) vs Matrix §7

| Check | Result |
| --- | --- |
| Count | **24** (L78–101) |
| Keys exact | **PASS** |
| Descriptions | **PASS** — match Matrix §7 |
| Target table | `public.platform_permissions` only |
| Namespace | All `platform.*` |

### 3.3 Platform roles (4) vs Appendix A

| Code | Description in SQL | Result |
| --- | --- | --- |
| `PLATFORM_SUPER_ADMIN` | Platform Super Admin | **PASS** (L109) |
| `PLATFORM_OPS_ADMIN` | Platform Operations Admin | **PASS** (L110) |
| `PLATFORM_SUPPORT` | Platform Support Agent | **PASS** (L111) |
| `PLATFORM_AUDITOR` | Platform Auditor | **PASS** (L112) |

No customer role rows. No `platform_role_permissions` inserts.

### 3.4 Idempotency and uniqueness

| Mechanism | Assessment |
| --- | --- |
| `ON CONFLICT (key) DO UPDATE SET description = EXCLUDED.description` | **PASS** — unique `key` (S01); safe re-run; does not mint new ids on conflict |
| `ON CONFLICT (name) DO UPDATE` for `platform_roles` | **PASS** — unique `name` (S01) |
| Duplicate keys in VALUES lists | **None** observed |

### 3.5 Catalogue separation

| Rule | Evidence | Result |
| --- | --- | --- |
| Customer keys only in `permissions` | L29–72 | **PASS** |
| Platform keys only in `platform_permissions` | L77–103 | **PASS** |
| No cross-insert | No `platform.*` in customer INSERT; no `customer.*` in platform INSERT | **PASS** |

### 3.6 Grants and privilege surface

| Statement | Result |
| --- | --- |
| `GRANT SELECT ON public.permissions TO dcmp_app` (L119) | **PASS** — only grant in file |
| No INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER to `dcmp_app` | **PASS** |
| No `platform_*` grants to `dcmp_app` | **PASS** (L121–123 comments + no SQL) |
| No SECURITY DEFINER | **PASS** |
| No unrelated REVOKE/ALTER ROLE/RLS policy changes | **PASS** |
| `\set ON_ERROR_STOP on` | **PASS** (L24) |

### 3.7 Scope exclusions honored

No `platform_role_permissions`, no `roles`/`role_permissions`/`user_roles` customer seeds, no bootstrap function — **PASS** (L17–21, body).

---

## 4. Runner patch completeness

**Patch doc:** `proposals/S17_C21A_RUNNER_PATCH.md`  
**Live runner (unpatched):** `tools/apply-full-schema-migrations.mjs`

### 4.1 Every `S00–S16` string in the live runner

| Line | Current text | Covered by proposed patch? |
| --- | --- | --- |
| 3 | Header `S00–S16` | **Yes** → S00–S17 |
| 6 | Ledger comment `S00–S16` | **Yes** |
| 418 | Unknown ledger entry `S00–S16` | **Yes** |
| 475 | Current DB message `S00–S16` | **Yes** |
| 500 | SUCCESS message `S00–S16` | **Yes** |

No additional `S00–S16` / `S00-S16` references remain outside this set (verified by search). Stage filename `S00_roles_and_schemas.sql` at L488 correctly remains unchanged.

### 4.2 EXPECTED_STAGES / ordering / checksums

| Check | Result |
| --- | --- |
| Proposed append only after S16 | **PASS** (patch L33–34) |
| S00–S16 filenames/order unmodified | **PASS** |
| Checksum algorithm / reconcile logic unchanged | **PASS** — patch does not touch `sha256File` / mismatch fail path |
| `discoverStages` unexpected-file refusal | Preserved — S17 must be promoted before apply |

### 4.3 Allowlist and safety gates

| Control | Live runner | After proposed patch |
| --- | --- | --- |
| Dual `--database` / `--confirm-database` (L227–229) | Intact | Intact (untouched) |
| `FORBIDDEN_DATABASES` includes `dcmp_validation` (L69, L231–236) | Intact | Intact |
| Non-allowlist refusal (L237–240) | Intact | Intact |
| New allowlist entry | none | **`dcmp_c2_rbac` only** (patch L42) |
| Port / prod-env refusals (L242–250) | Intact | Intact |
| `--create-database` never drops (L269+) | Intact | Intact |

### 4.4 Diff minimality

Proposed diff changes only: comments/messages (5), one `EXPECTED_STAGES` append, one allowlist append. **PASS — complete and minimal.**

**Note:** Live runner is still unpatched (no `S17_` / `dcmp_c2_rbac` matches) — correct pre-authorization state.

---

## 5. Validation script review

**File:** `infrastructure/database-validation/tools/verify-c21a-catalogue.mjs`

| Requirement | Assessment | Lines |
| --- | --- | --- |
| Exact catalogue sets / counts / namespaces | **PASS** | L27–103, L239–337 |
| Target only `dcmp_c2_rbac` + dual confirm | **PASS** | L24, L228–234 |
| No protected DB allow | **PASS** — hard refuse non-`dcmp_c2_rbac` | L232–234 |
| Live `dcmp_app` SELECT | **PASS** | L373–381 |
| Live `dcmp_app` INSERT deny | **PASS** | L383–391 |
| Live `dcmp_app` platform SELECT deny | **PASS** | L393–411 |
| `has_table_privilege` SELECT true / DML false | **PASS** | L352–371 |
| Live UPDATE/DELETE/TRUNCATE deny | **Partial (L1)** — privilege catalog only | L362–371 |
| NOSUPERUSER / NOBYPASSRLS / non-owner | **PASS** | L413–433 |
| FORCE RLS on `roles` / `role_permissions` / `user_roles` | **PASS** | L435–447 |
| Ledger 18 + file checksums | **PASS** (post-promote/apply) | L449–479 |
| Asserts no `platform_role_permissions` rows | **PASS** (C2.1a scope) | L339–350 |
| Mutates protected DBs / cleanup | **PASS** — no DROP/TRUNCATE/DELETE of fixtures; no other DB names | — |
| Passwords | **PASS** — not printed | L12, L185–188 |

---

## 6. Scope and security confirmation

| Control | Result |
| --- | --- |
| No role-permission mappings in S17 | **Confirmed** |
| No customer bootstrap helper | **Confirmed** |
| No C2.1b / C2.2 Nest/runtime authz in artifacts | **Confirmed** |
| Protected DBs not accessed by this review | **Confirmed** (read-only file review; verify script not executed) |
| No AWS/KMS/SES | **Confirmed** |
| Implementation plan exclusions align | **Confirmed** (`doc/PHASE_2_2_MILESTONE_C2_1A_IMPLEMENTATION_PLAN.md` §9) |

---

## 7. Required corrections

### Before or during execute (recommended, not SQL-blocking)

1. **L1 (recommended):** Extend `verify-c21a-catalogue.mjs` with live `dcmp_app` session probes for `UPDATE` and `DELETE` (and optionally `TRUNCATE`) that must fail, mirroring the INSERT probe — **or** document PO acceptance that `has_table_privilege` is sufficient for C2.1a.
2. **L2 (recommended):** Soften the “Never mutates data” header to “Does not intentionally commit mutations; denied DML probes may attempt writes that must fail.”

### Not required for C2.1a SQL revision

- No changes to S17 key lists, grants, or role names.
- No expansion of runner patch beyond the documented diff.
- No C2.1b mappings.

---

## 8. Final recommendation

**PASS WITH LIMITATIONS**

S17 proposal and runner patch are ready for separate product-owner **execution** authorization. Limitations are validation-script depth/documentation (L1–L2), not catalogue integrity or least-privilege grant design.

**Stop.** Do not promote S17, patch the runner, create `dcmp_c2_rbac`, or apply migrations until explicit product-owner authorization.

---

## 9. Review execution confirmation

- Read-only inspection only.
- No SQL, script, runner, database, grant, or application code modifications.
- No Git stage/commit/push/reset/clean/stash.
- No AWS/KMS/SES operations.
- Verify script and migrations were **not** executed against any database during this review.
