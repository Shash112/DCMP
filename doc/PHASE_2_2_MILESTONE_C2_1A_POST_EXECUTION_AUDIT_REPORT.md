# Phase 2.2 Milestone C2.1a — Post-Execution Audit Report (Read-Only)

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Nature | **Independent read-only audit** |
| Execution report | `doc/PHASE_2_2_MILESTONE_C2_1A_EXECUTION_REPORT.md` |
| Overall verdict | **PASS** |
| C2.1a closed? | **Yes — with stated audit limitations** |

Evidence labels used below:

- **IV** = Independently verified in this audit  
- **ER** = Supported by execution report only (not re-proven here)

---

## 1. Overall verdict

**PASS**

Repository artifacts and live read-only inspection of `dcmp_c2_rbac` corroborate the execution report’s catalogue, grant, ledger, and protected-DB claims. The execution-time verifier fix (`checksum` → `sha256`) is limited to the ledger column reference and does not weaken assertions.

**Audit limitation (method, not product defect):** This audit did **not** re-run `verify-c21a-catalogue.mjs` (forbidden: contains disposable DML probes). Live INSERT/UPDATE/DELETE session denials are therefore **ER**; equivalent ACL metadata and all catalogue/ledger facts are **IV**.

---

## 2. S17 proposal / promoted migration hash comparison

| Artifact | SHA-256 (**IV**) |
| --- | --- |
| `proposals/S17_rbac_catalogue_seed_and_permissions_select_grant.sql` | `A460616E168F411EF4C17E4E622418435DBCB1051A7782E73F724A8DF994D982` |
| `migrations/S17_rbac_catalogue_seed_and_permissions_select_grant.sql` | `A460616E168F411EF4C17E4E622418435DBCB1051A7782E73F724A8DF994D982` |
| Identical | **Yes** |

---

## 3. SQL catalogue and privilege audit

### 3.1 File contents (**IV**)

| Check | Proposal | Migrated | Evidence |
| --- | --- | --- | --- |
| Customer keys in VALUES | **41** | **41** | Regex count on both files |
| Platform keys in VALUES | **24** | **24** | Regex count |
| Platform role codes | **4** (`PLATFORM_SUPER_ADMIN`, `PLATFORM_OPS_ADMIN`, `PLATFORM_SUPPORT`, `PLATFORM_AUDITOR`) | Same | L109–112 |
| Catalogues separate | customer → `permissions`; platform → `platform_permissions` | Same | L29–72 / L77–103 |
| Only SELECT grant | `GRANT SELECT ON public.permissions TO dcmp_app` (L119) | Same | Sole GRANT |
| No `platform_*` grants to `dcmp_app` | Absent | Absent | Comments L121–123 only |
| No `platform_role_permissions` inserts | Absent | Absent | Scope comments + no SQL |
| No customer `roles` / `role_permissions` / `user_roles` seeds | Absent | Absent | |
| No SECURITY DEFINER / functions | Absent | Absent | |
| S00–S14 tracked migration dirtiness | **None** | — | `git status` on S00–S14 clean |
| S15–S17 | Untracked additions (S15/S16 pre-C2.1a; S17 from C2.1a) | — | Working tree |

### 3.2 Live database `dcmp_c2_rbac` (**IV**, read-only)

| Check | Result |
| --- | --- |
| PostgreSQL | **16.10** |
| Ledger rows | **18** |
| Ledger SHA-256 vs files S00–S17 | **18/18 MATCH** |
| `permissions` count | **41** |
| `platform_permissions` count | **24** |
| `platform_roles` count / names | **4** — AUDITOR, OPS_ADMIN, SUPER_ADMIN, SUPPORT |
| `platform_role_permissions` | **0** |
| Non-`customer.*` in permissions | **0** |
| Non-`platform.*` in platform_permissions | **0** |
| Leftover `__c21a_verify%` probe keys | **0** |
| `dcmp_app` SELECT on permissions | **true** |
| INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER | **all false** |
| SELECT on `platform_permissions` / `platform_roles` | **false** / **false** |
| `dcmp_app` rolsuper, rolbypassrls | **false,false** |
| `dcmp_app` owns public relations | **0** |
| FORCE RLS `roles` / `role_permissions` / `user_roles` | **true,true** each |

Protected ledger counts (**IV**): b2=**15**, b5=**15**, C11=**17** (unchanged vs execution report).

---

## 4. Runner diff audit (**IV**)

File: `tools/apply-full-schema-migrations.mjs` (directory is untracked in this working tree; content inspected as present on disk).

| Requirement | Result |
| --- | --- |
| S17 after S16 in `EXPECTED_STAGES` | **Yes** (L56–57) |
| Only new allowlist entry `dcmp_c2_rbac` | **Yes** (L68); prior entries retained |
| Five S00–S16 → S00–S17 strings | L3, L6, L420, L477, L502 |
| Dual `--confirm-database` | Intact L229–231 |
| `FORBIDDEN_DATABASES` / allowlist refusal | Intact L71, L233–241 |
| Checksum mismatch fail path | Intact (`expected.sha256 !== row.sha256`) |
| S00–S16 order unmodified | **Yes** — append-only S17 |

No evidence of reordering or editing S00–S16 migration SQL files.

---

## 5. Verifier correction diff audit (**IV**)

File: `tools/verify-c21a-catalogue.mjs`

### Execution-time fix (ledger column)

| Item | Result |
| --- | --- |
| Query column | `sha256` (L577–578) with comment naming bootstrap/runner authority |
| Expected ledger count | Still **18** (L583) |
| Per-file hash comparisons | Still active for all `EXPECTED_STAGES` (L586–601) |
| Aggregate “all match” assertion | Still present (L602) |
| Assertions removed/skipped/weakened | **None observed** — label text “Checksum” → “SHA-256” only |

### Hardening features still present (pre-execute L1/L2 work)

| Feature | Present |
| --- | --- |
| Live INSERT/UPDATE/DELETE denial probes | **Yes** |
| `isPermissionDenied` / 42501 | **Yes** |
| Exact-key probe cleanup | **Yes** (`deleteExactProbeKey`) |
| TRUNCATE metadata-only + skip message | **Yes** (L452–456) |
| Catalogue exact sets / counts / namespaces | **Yes** |
| `ONLY_DB = dcmp_c2_rbac` + dual confirm | **Yes** |

**Other changes beyond `checksum`→`sha256`:** Only assertion label wording (`Checksum match` → `SHA-256 match`) and an explanatory comment. No privilege or catalogue assertion removed.

Live DML denial outcomes themselves: **ER** (not re-run in this audit).

---

## 6. Database verification results

**Status: RUN** (read-only against `dcmp_c2_rbac` only).

Verifier **not** executed. No INSERT/UPDATE/DELETE/TRUNCATE/DDL/grants performed by this audit.

Summary: §3.2 — all IV checks PASS.

---

## 7. Git working-tree status and preservation

| Item | Value (**IV**) |
| --- | --- |
| Branch | `main` |
| HEAD | `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9` |
| vs `origin/main` | **0 ahead / 0 behind** (`0	0`) |
| Tracked modified | Pre-existing set (auth, OpenAPI, shared-types, CI, etc.) — **no** tracked dirty under S00–S14 migrations |
| Untracked | Includes C1/C2 docs, `packages/database/`, `infrastructure/database-validation/tools/`, proposals, S15–S17, etc. |
| `packages/database/` | Still present as untracked — **preserved** |
| C2.1a-specific new/changed artifacts | S17 migration, runner/tools content, C2.1a docs — within authorized scope |

No Git stage/commit/push/reset/clean/stash performed by this audit.

---

## 8. Deviations from approved scope

| Item | Assessment |
| --- | --- |
| Mid-execute verifier column fix | **Within** execute authorization intent (enable ledger assertion); **not** a privilege/catalogue weakening |
| C2.1b mappings / Nest RBAC / bootstrap helper | **Not present** |
| Protected DB mutation | **Not evidenced**; ledger counts unchanged |
| Unrelated tracked file churn attributed to C2.1a | **None identified** beyond long-standing dirty tree |

---

## 9. Remaining limitations

1. Live INSERT/UPDATE/DELETE session denials not independently re-executed in this audit (read-only constraint) — **ER** + ACL metadata **IV**.  
2. TRUNCATE remains ACL-metadata-only by design.  
3. Role→permission mappings and org role bootstrap remain **out of scope** (C2.1b+).  
4. Success is **not** production approval.  
5. `tools/` and much of `full-schema/` remain untracked in this dirty tree — operational risk for future commit hygiene, not a C2.1a functional failure.

---

## 10. Whether C2.1a can be considered closed

**Yes.** Independently verified repository + database evidence supports closing C2.1a as complete for the authorized scope (catalogue seed + SELECT grant + four platform role names on `dcmp_c2_rbac`).

Do **not** begin C2.1b without separate product-owner authorization.

---

## 11. Audit execution confirmation

- Read-only inspection and SELECT-only SQL probes only.  
- Verifier not run; migrations not applied; no grants/roles/schema/data writes.  
- PostgreSQL/Redis not started/stopped by this audit (instance already available).  
- No AWS/KMS/SES.  
- No Git mutating operations.  
- No C2.1b preparation or mapping work.
