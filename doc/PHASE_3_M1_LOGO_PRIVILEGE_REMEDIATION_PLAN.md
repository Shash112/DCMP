# P3-M1 — Logo Privilege and Validation Fixture Remediation Plan

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Mode | **READ-ONLY** planning (no remediation executed) |
| Trigger | Live suite **8/10**; cases 3 & 6 fail on `organizations.logo_url` UPDATE (`42501`) |
| PO architectural decision | Retain `organizations.logo_url` as canonical logo storage; prefer narrow column privilege correction + migration alignment |
| P3-M2 | **Not authorized** |
| Changes made in this task | **Documentation only** — this plan |

---

## 1. Privilege mismatch (inspection)

### 1.1 Files and statements inspected

| Artifact | Finding |
| --- | --- |
| `infrastructure/database-validation/full-schema/migrations/S09_grants_and_auth_helpers.sql` L27–30 | `REVOKE ALL` → `GRANT SELECT` → `GRANT UPDATE (display_name, timezone, locale, updated_at)` — **`logo_url` omitted** |
| `infrastructure/database-validation/sql/07_apply_grants_and_triggers.sql` L8 | Historical 2.1.13: `GRANT UPDATE (display_name, logo_url, timezone, locale, updated_at)` |
| `doc/PHASE_2_1_12_FINAL_ARCHITECTURE_CORRECTIONS.md` §4 Correction C | Customer profile UPDATE columns include **`logo_url`** |
| `doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md` ADR-029 | Column-level app profile grants; 2.1.12 is authoritative for column set |
| `apps/backend/src/modules/organizations/organizations.service.ts` `patchBranding` | Writes `logoUrl` → `organizations.logo_url`; other branding keys → `organization_settings.settings.branding` |
| Live evidence (`doc/PHASE_3_M1_LIVE_POSTGRES_VERIFICATION_REPORT.md`) | `dcmp_app` UPDATE columns: `display_name`, `timezone`, `locale`, `updated_at` only — **not** `logo_url` |

### 1.2 Smallest correct privilege change

Yes — the authoritative grant alignment should include exactly:

```sql
GRANT UPDATE (logo_url) ON public.organizations TO dcmp_app;
```

Narrow incorporation options (do **not** broaden table DML):

| Approach | SQL shape | Unrelated privileges |
| --- | --- | --- |
| **A — Additive column grant (preferred for live DB)** | `GRANT UPDATE (logo_url) ON public.organizations TO dcmp_app;` | Leaves existing column grants untouched |
| **B — Replace full app UPDATE list in S09 source** | `GRANT UPDATE (display_name, logo_url, timezone, locale, updated_at) ON public.organizations TO dcmp_app;` | Same end state for greenfield; must not re-run full S09 `REVOKE ALL` against live DB without a deliberate stage |

**Do not** re-apply S09’s leading `REVOKE ALL ON public.organizations FROM dcmp_app` as a one-off against a populated validation DB unless the full intended SELECT + column UPDATE set is re-granted in the same authorized operation.

### 1.3 Product alignment

P3-M1 branding implementation and PO decision agree: logo remains on `organizations.logo_url`. The defect is **missing privilege**, not wrong API storage design.

---

## 2. Migration safety

### 2.1 Has S09 already been applied to `dcmp_c2_rbac`?

**Yes (by construction and prior validation history).**

- `dcmp_c2_rbac` is an allowlisted target of `apply-full-schema-migrations.mjs`.
- Live privileges match the **current S09 file contents** (no `logo_url` UPDATE), not the older 2.1.13 `07_…` script.
- C2.1 / C2.2 provisioners and prior gates assumed full-schema S00–S18 already present.

This plan does **not** re-query the ledger (no DB/SQL execution in this task). Before any apply, an authorized operator should confirm:

```sql
SELECT filename, sha256, applied_at
FROM dcmp_migration.schema_migrations
WHERE filename = 'S09_grants_and_auth_helpers.sql';
```

### 2.2 Is editing S09 alone sufficient for existing databases?

**No.**

`apply-full-schema-migrations.mjs`:

1. Records each stage’s **SHA-256** in `dcmp_migration.schema_migrations`.
2. On every run, **reconciles** ledger SHA vs on-disk file; mismatch → **hard fail**.
3. Skips already-recorded filenames; **does not re-execute** S09.
4. `EXPECTED_STAGES` is a **fixed S00–S18** list; unknown ledger filenames fail; final count must equal `EXPECTED_STAGES.length`.

Therefore:

| Action | Effect on existing `dcmp_c2_rbac` |
| --- | --- |
| Edit S09 GRANT list only | Checksum mismatch on next apply; **no** privilege change applied |
| Edit S09 + rewrite ledger `sha256` for S09 | Avoids mismatch but **does not** grant `logo_url` (stage not re-run) |
| Additive new stage (e.g. S19) with the GRANT | Applies to existing DB once pending; records new ledger row |

### 2.3 Recommended migration pattern

Follow existing correction style (S11, S13, S14, S16…): **append a narrowly scoped stage**.

Proposed authoritative sequence (when authorized):

1. **Additive migration** (required for existing DBs), e.g.  
   `infrastructure/database-validation/full-schema/migrations/S19_organizations_logo_url_update_grant.sql`:

   ```sql
   -- P3-M1 / ADR-029 alignment — grant dcmp_app UPDATE on organizations.logo_url
   -- (omitted from S09 relative to Phase 2.1.12 Correction C)
   \set ON_ERROR_STOP on
   GRANT UPDATE (logo_url) ON public.organizations TO dcmp_app;
   \echo NOTICE: S19_organizations_logo_url_update_grant OK
   ```

2. **Runner / verifier inventory updates** (required with S19):
   - `infrastructure/database-validation/tools/apply-full-schema-migrations.mjs` — extend `EXPECTED_STAGES` (and success messages that say “S00–S18”).
   - `infrastructure/database-validation/tools/verify-c21a-catalogue.mjs` — its parallel `EXPECTED_STAGES` list.
   - Any other hard-coded stage-count assumptions (e.g. older “15 rows” wording in role verifiers) reviewed and updated only where they would false-fail.

3. **Optional S09 source alignment** (greenfield clarity, not sufficient alone):
   - Change S09 L30 to include `logo_url` in the UPDATE column list so **new** databases match ADR-029 even before reading S19 intent.
   - **If S09 bytes change:** every already-applied DB needs an authorized **ledger SHA update** for `S09_grants_and_auth_helpers.sql` to the new file hash **before** the next apply, **or** apply will refuse to proceed. Editing S09 still does **not** mutate live privileges.

**Recommended default for PO authorization:**  
**S19 additive GRANT + runner/verifier list updates; leave S09 file bytes unchanged** to avoid ledger-history rewrite. Document in S19 that it corrects the S09 omission vs Correction C / ADR-029.  
Optionally authorize S09 text alignment + ledger SHA repair as a **separate** greenfield-hygiene item.

### 2.4 Rollback / revocation

| Layer | Rollback idea | Risk |
| --- | --- | --- |
| Live privilege | `REVOKE UPDATE (logo_url) ON public.organizations FROM dcmp_app;` | Restores pre-fix deny; branding writes fail again |
| Ledger | Deleting `schema_migrations` rows is **unsafe** and not recommended | Breaks apply invariants / out-of-order detection |
| Forward fix | Prefer a later revoke migration if product reverses the grant | Keeps ledger append-only |

No unrelated privileges should be revoked as part of this remediation.

---

## 3. Incomplete test cleanup

### 3.1 File inspected

`apps/backend/src/modules/organizations/__tests__/organizations.controller.postgres.integration.spec.ts`

### 3.2 How cleanup is designed today

| Concern | Mechanism |
| --- | --- |
| Org A profile snapshot | `before`: `findFirst` → `originalOrgA` (`display_name`, `timezone`, `locale`, `logo_url`) |
| Org A restore | `after`: single `organizations.update` with all four fields + `updated_at` |
| `organization_settings` | **Not snapshotted.** `after` always `deleteMany` for Org A. Case 6 best-effort `deleteMany` for Org B after isolation |
| Temporary `ORG_OWNER` | `before`: create `user_roles` for Admin A if missing; set `ownerRoleAssigned = true` only when created |
| Owner reverse | `after`: if `ownerRoleAssigned`, `user_roles.deleteMany` for that role |
| Failure handling | Entire restore wrapped in `try { … } catch { /* best-effort */ }` — **errors swallowed** |

### 3.3 Why `after` failed

1. Restore `UPDATE` includes **`logo_url`**.
2. `dcmp_app` lacks `UPDATE (logo_url)` → Prisma/`42501`.
3. That statement is **first** in the same tenant transaction as settings delete and owner revoke.
4. Transaction aborts → **settings delete and ORG_OWNER revoke never run**.
5. Outer `catch` hides the failure.

Case 6’s Org B seed path also calls `organizations.update({ logo_url })` after a 403 branding PATCH; that seed fails for the same privilege reason (case 6 FAIL).

### 3.4 After a narrow grant correction — can cleanup become reliable?

**Mostly yes**, if `UPDATE (logo_url)` is granted:

- Suite restore of `logo_url` (including restore-to-`NULL`) can succeed.
- Case 6 Org B logo seed/cleanup can succeed.
- Remaining reliability gaps still worth fixing under separate test-edit authorization:
  - Split restore steps so role revoke / settings cleanup cannot be blocked by a single column update failure.
  - Do not swallow restore errors silently (at least assert/log).
  - Snapshot Org A `organization_settings` (presence + JSON) instead of unconditional `deleteMany` if fixtures ever carry settings rows.
  - Snapshot/restore Org A `timezone`/`locale`/`display_name` remains correct **only if** `before` runs against a clean baseline (see §3.5).

### 3.5 Recoverability of original fixtures

#### Current residual state (from live verification report — read-only observation)

| Item | Observed after failed suite |
| --- | --- |
| Org A `display_name` | `Org A P3-M1` (case 2 mutation) |
| Org A `logo_url` | `NULL` |
| Org A `organization_settings` | `0` rows |
| Admin A roles | `ORG_ADMIN` **and residual** `ORG_OWNER` |
| Org B `display_name` | Still `C2.1b Fixture Organization B` (per identity check) |

#### Baseline evidence (files — not invented)

| Field | Authoritative baseline source | Confidence |
| --- | --- | --- |
| Org A `display_name` | `provision-c21b-org-baselines.mjs`: `'C2.1b Fixture Organization A'` | **High** |
| Org B `display_name` | Same script: `'C2.1b Fixture Organization B'` | **High** (matches live Org B) |
| Org A/B `logo_url` | Provisioners do not set logo; column nullable | **High** that baseline is `NULL` |
| Org A `timezone` / `locale` | Table defaults in `S01_stage1_foundation.sql`: `'UTC'` / `'en-US'`; C2.1b INSERT does not override | **High** for original provisioned state; **not proven** that nothing else changed them before P3-M1 runs |
| Admin A roles | `provision-c22-s1-user-fixtures.mjs` assigns **`ORG_ADMIN` only** (not `ORG_OWNER`) | **High** that residual `ORG_OWNER` should be removed |
| Org A `organization_settings` | No C2.1b/S1 provisioner creates branding settings for these orgs | **Medium–high** that empty is correct; **not** a cryptographic proof no prior manual row existed |

#### Critical planning note

`before` snapshots **whatever is currently in the DB**. After the failed runs, a future suite without prior fixture repair would snapshot `display_name = 'Org A P3-M1'` (and likely `timezone`/`locale` from case 2: `Europe/London` / `en-GB`) as “original” and “restore” to that dirty state even if teardown starts working.

**Conclusion:** Returning `dcmp_c2_rbac` to the **C2.1b / C2.2-S1 baseline** requires a **separately authorized fixture restoration** using the high-confidence values above (and a read-only confirm of current `timezone`/`locale` before UPDATE). This plan does **not** invent live `updated_at` / surrogate IDs. If PO wants absolute certainty on timezone/locale, authorize a read-only SELECT first, then a narrow UPDATE/DELETE only for confirmed drift.

---

## 4. Proposed safe remediation sequence

Separate **source/migration edits** from **live privilege apply** from **fixture repair** from **test hardening** from **re-verification**.

| Step | Action | Kind | Needs separate PO auth? |
| --- | --- | --- | --- |
| **0** | Read-only confirm ledger row for S09 + current column privileges + Org A timezone/locale/roles | Inspect only | Yes if DB connect not already authorized |
| **1** | Add `S19_…logo_url_update_grant.sql` with sole `GRANT UPDATE (logo_url)…` | Migration **source** | **Yes** |
| **2** | Update `EXPECTED_STAGES` (apply runner + catalogue verifier / related counts) | Tooling **source** | **Yes** (with step 1) |
| **3** | Optional: align S09 GRANT list + repair ledger SHA for S09 on applied DBs | Source + ledger | **Yes — separate**, optional |
| **4** | Apply pending migrations to `dcmp_c2_rbac` via allowlisted runner (`--database dcmp_c2_rbac --confirm-database dcmp_c2_rbac`) **or** equivalent authorized one-shot GRANT that matches S19 | **DB privilege** | **Yes** |
| **5** | Verify `has_column_privilege('dcmp_app', …, 'logo_url', 'UPDATE')` / information_schema | Read-only | With step 4 |
| **6** | Restore fixture baseline (see §3.5): Org A `display_name` → `C2.1b Fixture Organization A`; timezone/locale → confirmed baseline (likely `UTC`/`en-US`); `logo_url` NULL; remove Admin A `ORG_OWNER` if still present; ensure no stray Org A/B branding settings from failed seeds | **DB fixture** | **Yes — separate** from grant |
| **7** | Optional test hardening: split `after` cleanup; fail loud on restore errors; snapshot settings | Test **source** | **Yes — separate** |
| **8** | Re-run `pnpm --filter @dcmp/backend test:p3:m1:postgres` | Verification | **Yes** |
| **9** | Post-suite read-only confirm: no residual `ORG_OWNER` on Admin A; Org A name/timezone/locale/logo/settings match baseline | Read-only | With step 8 |
| **10** | Update live verification report / P3-M1 acceptance recommendation | Docs | After 10/10 |

**Do not** combine wipe/recreate, Docker `down -v`, or unrelated grant/RLS changes into this sequence.

---

## 5. Risks

| Risk | Mitigation |
| --- | --- |
| Edit S09 without S19 → checksum fail, no live fix | Prefer S19; treat S09 edit as optional hygiene with ledger SHA repair |
| Re-running full S09 including `REVOKE ALL` | Avoid; use additive `GRANT UPDATE (logo_url)` only |
| Fixture restore skipped → suite “restores” dirty snapshot | Authorize baseline repair **before** re-run |
| Silent `after` catch masks future failures | Authorize teardown hardening |
| Over-grant (table-level UPDATE) | Out of scope; reject |
| Branding storage redesign | Rejected by PO for this remediation |
| Ledger row delete “rollback” | Do not; use REVOKE migration if needed |

---

## 6. Operations requiring separate Product Owner authorization

This planning task authorizes **none** of the following. Each needs an explicit follow-up mandate:

1. Creating/editing migration SQL (`S19` and/or `S09`).
2. Editing apply/verify tooling (`EXPECTED_STAGES`, messages, counts).
3. Executing migrations or any `GRANT`/`REVOKE` against `dcmp_c2_rbac` (or other DBs).
4. Mutating `dcmp_migration.schema_migrations` (SHA repair).
5. Fixture SQL/updates (display_name, timezone, locale, logo_url, `user_roles`, `organization_settings`).
6. Editing the postgres integration spec teardown.
7. Re-running `test:p3:m1:postgres`.
8. Service start/stop/reconfigure, Docker, `.env`, AWS/KMS, Git mutations, P3-M2.

---

## 7. Recommendation summary

| Question | Answer |
| --- | --- |
| Correct narrow grant? | `GRANT UPDATE (logo_url) ON public.organizations TO dcmp_app;` |
| Should authoritative migrations include it? | **Yes** — via **additive S19** (required for existing DBs); optional S09 text alignment for greenfield |
| Edit S09 alone enough? | **No** |
| Fixture baseline recoverable? | **Yes for display_name / logo NULL / remove ORG_OWNER** from provisioner evidence; timezone/locale **high-confidence defaults** — confirm with authorized SELECT before UPDATE |
| Next PO decision | Authorize steps **1–2 + 4–6 + 8–9** (minimal path); optionally **3** and **7** |

---

## 8. Stop

Remediation plan complete. **No grants, migrations, fixture repairs, test edits, or suite re-runs were performed.**

Awaiting Product Owner review and explicit authorization before any change.
