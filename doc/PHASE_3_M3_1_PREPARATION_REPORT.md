# P3-M3.1 Preparation Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Mode | Design / documentation (+ essential C2 contract rename) |
| M3.1 implementation | **Not started** |
| Conclusion | **PREPARATION COMPLETE — AWAITING PO REVIEW** |

---

## 1. What was inspected

| Artifact | Finding |
| --- | --- |
| M3.0 decision + alignment reports | Authoritative API surface and D-P3-M3-01…11 |
| M3 readiness assessment | FORCE RLS chicken-and-egg for public hostname lookup |
| Prisma `organization_domains` | Only `id`, `organization_id`, `hostname`, `is_primary`, `created_at` |
| S00 roles | `dcmp_sec_definer`: `NOLOGIN`, `NOSUPERUSER`, `NOBYPASSRLS`, `NOINHERIT` (**from source**) |
| S08 RLS | FORCE RLS; `dcmp_app` restrictive org GUC policies |
| S15 password recovery | Pattern: definer role + `USING (true)` policies for that role + `SECURITY DEFINER` + EXECUTE to `dcmp_app` |
| S10 catalog validate | Runtime roles must not be SUPERUSER/BYPASSRLS |
| Nest module conventions | Locations/departments gated modules |
| Domain Zod/OpenAPI | `expiresAt` vs `challengeExpiresAt` inconsistency (resolved C2) |

Live `pg_roles` attributes on a running cluster: **not queried** (no DB connection in this task) → reported **unverified at runtime**.

---

## 2. Decisions proposed (C1–C4)

| ID | Summary |
| --- | --- |
| **C1** | Plaintext challenge only on issue/refresh; hash at rest; never on DomainView; single-use + replace invalidates prior |
| **C2** | Canonical API/DB naming: `challengeExpiresAt` / `challenge_expires_at` |
| **C3** | Lifecycle field `verification_status` (not bare `status`); enums pending/verified/revoked; challenge columns separate |
| **C4** | Reuse `dcmp_sec_definer` + explicit SELECT policies (NOBYPASSRLS); function returns 5 public fields only; no TrustedTenant from hostname |

Full text: `doc/PHASE_3_M3_1_PREPARATION_DECISION_RECORD.md`.

---

## 3. Architecture and schema gaps

| Gap | Impact |
| --- | --- |
| No lifecycle/challenge columns on `organization_domains` | Blocks Nest domain APIs until migration |
| No primary partial unique index | Two primaries possible today |
| No DB permission seed for `customer.domains.manage` | Authz mapping incomplete at DB |
| No public resolve function | Blocks M3.2 anonymous branding |
| `@Public` unused / no APP_GUARD | Public route wiring must be explicit |
| `setAsPrimary` on register vs verified-only primary | Micro-decision flagged for PO in implementation plan |

---

## 4. Security findings (FORCE RLS)

**FACT:** `SECURITY DEFINER` does **not** automatically bypass `FORCE ROW LEVEL SECURITY`.

**FACT (source):** `dcmp_sec_definer` is created with `NOBYPASSRLS`. S15 grants table privileges to that role and adds permissive policies `TO dcmp_sec_definer USING (true)` so definer functions can operate without GUC.

**RECOMMENDATION:** Mirror that pattern for public branding resolve — smallest safe alternative that does not disable FORCE RLS or grant `dcmp_app` cross-tenant table SELECT.

**Rejected:** BYPASSRLS on app role; disabling FORCE RLS; broad anonymous grants.

---

## 5. Conflicts with current code / database

| Conflict | Resolution in prep |
| --- | --- |
| Challenge response used `expiresAt` while DomainView used `challengeExpiresAt` | **C2 applied** to Zod, shared-types, OpenAPI |
| M3.0 logical model vs thin SQL table | Documented; migration required in authorized M3.1 |
| TypeScript permission key exists; DB seed does not | Plan Phase A3–A4 |

---

## 6. Essential contract correction (explicit)

Per C2 and task allowance for essential contract consistency:

| File | Change |
| --- | --- |
| `packages/validation-schemas/src/domain.schema.ts` | `expiresAt` → `challengeExpiresAt` on challenge schema; C1 comments |
| `packages/shared-types/src/domain.ts` | Same rename; notes `challenge_consumed_at` |
| `docs/DCMP_API_OpenAPI_v1.0.yaml` | Same rename + description |
| `doc/PHASE_3_M3_0_CONTRACT_ALIGNMENT_REPORT.md` | Traceability update for C2 |

No Nest/Prisma/SQL/implementation beyond this rename.

---

## 7. Files created or modified

### Created

- `doc/PHASE_3_M3_1_PREPARATION_DECISION_RECORD.md`
- `doc/PHASE_3_M3_1_IMPLEMENTATION_PLAN.md`
- `doc/PHASE_3_M3_1_PREPARATION_REPORT.md`

### Modified (essential C2 only + alignment note)

- `packages/validation-schemas/src/domain.schema.ts`
- `packages/shared-types/src/domain.ts`
- `docs/DCMP_API_OpenAPI_v1.0.yaml`
- `doc/PHASE_3_M3_0_CONTRACT_ALIGNMENT_REPORT.md`

### Preserved / untouched

- `packages/database/**` (still untracked package; not edited)
- Nest modules, SQL migrations, RLS, seeds, frontend, `.env`, Git history

---

## 8. Commands / checks executed

```text
# Read-only inspection via search/read tools (roles, RLS, domain contracts, OpenAPI)
git status --short -- doc/PHASE_3_M3_1_*.md packages/validation-schemas/src/domain.schema.ts ...
git diff --stat -- docs/DCMP_API_OpenAPI_v1.0.yaml ...
# pnpm build/typecheck intentionally not re-run in final pass (design-only gate; no new package edits in that pass)
```

| Check | Result |
| --- | --- |
| Source inspection (Zod/types/OpenAPI C2 field) | **Confirmed** `challengeExpiresAt` on DomainView + DomainVerificationChallenge; remaining OpenAPI `expiresAt` is UploadUrlResponse (unrelated) |
| Read-only `git status` / `git diff --stat` | **OK** — three prep docs untracked; C2 contract files present; `packages/database/` still untracked/untouched |
| Package rebuild / typecheck (final pass) | **Not re-executed** (blocked by design-only scope gate) |
| DB mutations / migrations / services | **Not run** |
| Git mutations | **None** |

---

## 9. Unresolved PO decisions

1. Accept C1–C4 as written.  
2. Accept C4 reuse of `dcmp_sec_definer` + SELECT `USING (true)` policies for that role.  
3. Bundle public resolve function in M3.1 vs defer to M3.2 (plan default: **M3.2**).  
4. Primary allowed only when `verified` (recommended) vs pending primary on register.  
5. Assign next migration ledger ID under existing process.

---

## 10. Confirmation — no implementation started

| Restriction | Honored? |
| --- | --- |
| No Prisma/SQL function/RLS/seed execution | **Yes** |
| No Nest domain module implementation | **Yes** |
| No DNS / Redis / frontend / AWS / `.env` | **Yes** |
| No service start/stop | **Yes** |
| No Git add/commit/push/reset/clean/stash | **Yes** |
| `packages/database/` preserved | **Yes** |
| Dirty/untracked preserved | **Yes** |
| M3.2 / M3.3 not begun | **Yes** |

---

## Conclusion

### PREPARATION COMPLETE — AWAITING PO REVIEW

Clarifications C1–C4 are documented; M3.1 implementation plan is dependency-ordered; essential C2 contract rename applied and reported. **Stop. Do not implement M3.1 until Product Owner explicitly authorizes.**
