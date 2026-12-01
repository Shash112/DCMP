# P3-M3.1 Phase A — Execution Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Scope | Domain schema + permission foundation only |
| Migration applied | **No** — SQL authored; **not executed** against any database |
| Phase B / Nest APIs | **Not started** |
| Conclusion | **PHASE A SOURCE COMPLETE — AWAITING PO REVIEW** |

---

## 1. Migration identifier and filename

| Item | Value |
| --- | --- |
| Identifier | **S20** |
| Filename | `infrastructure/database-validation/full-schema/migrations/S20_organization_domains_lifecycle_and_domains_manage.sql` |
| Prior stage | S19 (`S19_organizations_logo_url_update_grant.sql`) |
| Ledger expectation after apply | **21** rows (S00–S20) |

Numbering was taken from the on-disk migration directory and `EXPECTED_STAGES` in `apply-full-schema-migrations.mjs` (last entry was S19). No ambiguous ledger conflict.

---

## 2. Exact schema changes

### Additive columns on `public.organization_domains`

| Column | Type | Null | Default | Purpose |
| --- | --- | --- | --- | --- |
| `verification_status` | `TEXT` | NOT NULL | `'pending_verification'` | Lifecycle: `pending_verification` \| `verified` \| `revoked` |
| `challenge_kind` | `TEXT` | NULL | NULL | `dns_txt` \| `dev_only` while outstanding |
| `challenge_secret_hash` | `TEXT` | NULL | NULL | Hash only; plaintext never stored |
| `challenge_expires_at` | `TIMESTAMPTZ` | NULL | NULL | API `challengeExpiresAt` |
| `challenge_consumed_at` | `TIMESTAMPTZ` | NULL | NULL | Single-use confirm marker |
| `verified_at` | `TIMESTAMPTZ` | NULL | NULL | Set on enter `verified` |
| `revoked_at` | `TIMESTAMPTZ` | NULL | NULL | Set on enter `revoked` |

Preserved: `id`, `organization_id`, `hostname` (**GLOBAL UNIQUE**), `is_primary`, `created_at`, FK to `organizations`, table owner `dcmp_migrator`, existing FORCE RLS policies/grants.

### Constraints

| Name | Rule |
| --- | --- |
| `organization_domains_verification_status_check` | status ∈ pending/verified/revoked |
| `organization_domains_challenge_kind_check` | NULL or dns_txt/dev_only |
| `organization_domains_primary_requires_verified_check` | `is_primary` ⇒ `verification_status = 'verified'` |
| `organization_domains_lifecycle_timestamps_check` | pending: both timestamps NULL; verified: `verified_at` set, `revoked_at` NULL; revoked: `revoked_at` set |

### Indexes

| Name | Definition |
| --- | --- |
| `organization_domains_one_primary_per_org` | `UNIQUE (organization_id) WHERE is_primary = true` |
| `organization_domains_org_verification_status_idx` | `(organization_id, verification_status)` |

---

## 3. Backfill behavior and rationale

**FACT:** Current SQL/Prisma rows (and validation seeds such as `seed_tenant_pairs.sql`) can have `is_primary = true` with **no** verification evidence. There is no safe basis to mark those rows `verified`.

**Fail-closed backfill in S20:**

```sql
UPDATE public.organization_domains
   SET is_primary = false
 WHERE is_primary = true
   AND verification_status IS DISTINCT FROM 'verified';
```

Then CHECK + partial unique index are applied.

**User-visible implications (after authorized apply):**

- Existing primary hostnames become **non-primary** and remain `pending_verification`.
- Organizations may temporarily have **no** primary domain until Phase B verification + primary assignment.
- Public branding resolve (M3.2) would not treat these hostnames as verified until Nest confirmation completes.
- No automatic primary replacement.

---

## 4. Permission and role mapping

| Action | Detail |
| --- | --- |
| Catalogue insert | `customer.domains.manage` into `public.permissions` (`ON CONFLICT DO UPDATE` description) |
| Role mapping | `INSERT … SELECT` joining `roles.name IN ('ORG_OWNER','ORG_ADMIN')` — **no invented UUIDs** |
| Conflict | `ON CONFLICT (role_id, permission_id) DO NOTHING` |
| Assert | Every existing ORG_OWNER/ORG_ADMIN role has the mapping; exactly one permission row |
| Not granted | Employees, other customer roles, all platform roles |

### Inventory / fixture exact-set alignment

C2.1b inventory extended by **+2** pairs (ORG_OWNER + ORG_ADMIN → `customer.domains.manage`):

| Metric | Before | After |
| --- | --- | --- |
| Customer pairs | 161 | **163** |
| Overall pairs | 216 | **218** |
| `canonical_sha256` | `7153e029…` (retained as `C21B_BASELINE_INVENTORY_SHA256`) | `02dc3cb3dd03b3f7a0dd980853182dbbc068aa855d5bbd59a305c660017b51b4` |

---

## 5. Prisma alignment

Updated `packages/database/prisma/models/01_platform.prisma` model `organization_domains` with the seven new fields, check-constraint doc comments, and the org/status index map name matching S20. Unrelated models untouched. Generated client **not** regenerated (validate-only).

`pnpm --filter @dcmp/database prisma:validate` → **PASS**.

---

## 6. RLS / privilege impact assessment

| Area | Impact |
| --- | --- |
| FORCE RLS on `organization_domains` | **Unchanged** |
| Existing app/restrictive policies | **Unchanged** |
| `dcmp_sec_definer` / S15 password recovery | **Unchanged** |
| SECURITY DEFINER public resolver | **Not created** (deferred M3.2) |
| `USING (true)` policies | **None added** |
| New EXECUTE / cross-tenant SELECT for `dcmp_app` | **None** |
| Permission table privileges | Unchanged (`SELECT` for `dcmp_app` from S17); new catalogue **row** only |
| `role_permissions` DML | Additive mapping rows for existing ORG_OWNER/ORG_ADMIN only |

---

## 7. Runner / verifier inventory updates

Required so S20 is recognized (same pattern as S19 remediation):

- `apply-full-schema-migrations.mjs` — EXPECTED_STAGES + S00–S20 messages
- `verify-c21a-catalogue.mjs` — stages, customer key list (42), count assertions
- `verify-dcmp-app-runtime-role.mjs` — ledger count 21
- `provision-c22-s1-user-fixtures.mjs` — ledger 21, RP/org 163
- `provision-c21b-org-baselines.mjs` — 163 / 326 expectations
- `verify-c21b-mappings.mjs` — ledger 21
- `c21b-mapping-exact-set.mjs` + unit tests
- `generate-c21b-mapping-inventory.mjs` — appends M3.1 pairs; new digest
- `full-schema/generated/c21b_mapping_inventory.json`

---

## 8. Files created or modified

### Created

- `infrastructure/database-validation/full-schema/migrations/S20_organization_domains_lifecycle_and_domains_manage.sql`
- `doc/PHASE_3_M3_1_PHASE_A_EXECUTION_REPORT.md`

### Modified (Phase A)

- `packages/database/prisma/models/01_platform.prisma`
- Runner/verifier/inventory/provision tools listed in §7
- Related unit tests under `infrastructure/database-validation/tools/__tests__/`

### Not modified

- Nest modules, frontend, Flutter, `.env` / secrets, AWS/KMS
- S00–S19 SQL bytes
- RLS policy definitions / grants beyond ordinary permission row insert
- Prisma generated client output

---

## 9. Checks executed and results

| Check | Result |
| --- | --- |
| Offline migration inventory (21 files S00–S20) | **PASS** |
| `node generate-c21b-mapping-inventory.mjs` | **PASS** (digest match) |
| `node --test …/c21b-mapping-exact-set.unit.test.mjs` | **14/14 PASS** |
| `node --test …/provision-c22-s1-user-fixtures.unit.test.mjs` | **17/17 PASS** |
| `pnpm --filter @dcmp/database prisma:validate` | **PASS** |
| Migration apply / DB connect / live seed | **Not executed** |
| Git add/commit/push/reset/clean/stash | **Not executed** |

---

## 10. Migration execution status

**No migration was run.** No database was connected for apply, seed, or live privilege verification. S20 exists as source only.

---

## 11. Unresolved issues / follow-ons

1. **Authorized apply** of S20 to allowlisted validation DBs (e.g. `dcmp_c2_rbac`) under separate PO approval.
2. After apply: existing primary domains will be cleared until Phase B verification — communicate to operators of seeded fixtures.
3. **Phase B** Nest authenticated domain APIs remain unauthorized.
4. **M3.2** public SECURITY DEFINER resolver remains deferred.
5. Live `pg_roles` / FORCE RLS re-verify still required at apply time (not done here).
6. Context7 MCP was unavailable this session; work followed repo ADR/migration conventions and PO prompt.

---

## Conclusion

### PHASE A SOURCE COMPLETE — AWAITING PO REVIEW

Schema, constraints, permission seed/mapping, Prisma alignment, and runner inventory are prepared. **Stop. Do not start Phase B until Product Owner authorizes.**
