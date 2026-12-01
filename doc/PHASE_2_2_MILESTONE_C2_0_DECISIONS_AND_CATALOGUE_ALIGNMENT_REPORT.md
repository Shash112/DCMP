# Phase 2.2 Milestone C2.0 — Decisions Lock and Catalogue Alignment Report

| Field | Value |
| --- | --- |
| Date | 2026-11-23 |
| Branch | `main` |
| HEAD | `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9` |
| Authorized stage | **C2.0 only** |
| Recommendation | **PASS** |

---

## 1. Summary of changes

C2.0 locked product-owner decisions D1–D8 and aligned the TypeScript roles/permissions catalogue in `@dcmp/shared-types` to the official Roles & Permissions Matrix v1.0 (dot-notation keys; Appendix A role codes). Deterministic catalogue unit tests were added. No database, migration, grant, AuthService, JWT, guard, or runtime authorization work was performed. C2.1 was not started.

---

## 2. Approved D1–D8 decisions

Recorded in `doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md`:

| ID | Decision | C2.0 action |
| --- | --- | --- |
| D1 | Matrix dot-notation permission keys | Applied in `permissions.ts` |
| D2 | SELECT-only `dcmp_app` on `public.permissions` (design); no `platform_*` | Documented only — **no grant/migration** |
| D3 | `user_roles` graph authoritative; `users.roles` deprecated for authz | Documented in code + decisions doc |
| D4 | Guards, role APIs, `/auth/me` perms, thin proof route (later); defer full CRUD | Documented — **not implemented** |
| D5 | Login-time org binding; no mid-session switch | Documented |
| D6 | Revalidate every sensitive request; AT expiry unchanged | Documented |
| D7 | Include Platform Auditor + Checklist Author | Present in role enums |
| D8 | New isolated DB `dcmp_c2_rbac` (design) | Documented — **DB not created** |

Design approval ≠ execution authorization for D2/D8 database operations.

---

## 3. Exact permission and role counts

| Catalogue | Count | Official source |
| --- | --- | --- |
| Platform permission keys | **24** | Matrix §7 — Platform administration + operations/support |
| Customer permission keys | **41** | Matrix §7 — Customer sections |
| **Total permissions** | **65** | Matrix §7 complete catalogue |
| Platform baseline roles | **4** | Appendix A (`PLATFORM_SUPER_ADMIN`, `PLATFORM_OPS_ADMIN`, `PLATFORM_SUPPORT`, `PLATFORM_AUDITOR`) |
| Customer baseline roles | **7** | Appendix A (`ORG_OWNER` … `ORG_AUDITOR`, including `CHECKLIST_AUTHOR`) |
| **Total baseline roles** | **11** | Appendix A |

Source document: `docs/DCMP_User_Roles_and_Permissions_Matrix_v1.0.docx`.

---

## 4. Catalogue alignment evidence

- Canonical values live in `packages/shared-types/src/permissions.ts`.
- Ordered exports: `PLATFORM_PERMISSION_KEYS`, `CUSTOMER_PERMISSION_KEYS`, `ALL_PERMISSION_KEYS`, `PLATFORM_ROLE_CODES`, `CUSTOMER_ROLE_CODES`, `ALL_BASELINE_ROLE_CODES`.
- No colon-notation keys remain in the canonical catalogue.
- Platform vs customer namespaces remain distinct (`platform.*` / `customer.*`).
- `ROLE_STORE_AUTHORITY` documents D3 without changing runtime behavior.
- Unit tests compare against a hardcoded expected list copied from the matrix (not a non-empty check).

---

## 5. Consumer / reference changes

| Area | Result |
| --- | --- |
| `PermissionKey` / `PlatformRole` / `CustomerRole` imports outside `permissions.ts` | **None** in application code (pre-search) |
| `@dcmp/shared-types` consumers (`AuthService`, web clients, filters) | Import envelope/auth/tenancy types only — **unchanged** |
| AuthService / JWT / `/auth/me` | **Intentionally untouched** |
| SQL / Prisma / login helpers / `users.roles` | **Intentionally untouched** |
| Colon-key compatibility aliases | **Not added** (per D1) |

Deferred to later authorized stages: seed SQL, `dcmp_app` SELECT grant, permission resolver, guards, role APIs, AuthService permission population, cutover from `users.roles`.

---

## 6. Tests executed and exact results

Command:

```text
pnpm --filter @dcmp/shared-types run test:catalogue
```

(internally: `tsc && node --test __tests__/permissions.catalogue.unit.spec.cjs`)

| Metric | Result |
| --- | --- |
| Suites | 3 |
| Tests | **15** |
| Pass | **15** |
| Fail | **0** |

Coverage includes: exact key lists, uniqueness, dot namespaces, no obsolete colon keys, platform/customer separation, Appendix A roles, Platform Auditor + Checklist Author, role-store authority constant.

---

## 7. Typecheck / build / lint

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `pnpm --filter @dcmp/shared-types run typecheck` | **PASS** (exit 0) |
| Build | `pnpm --filter @dcmp/shared-types run build` | **PASS** (exit 0) |
| Lint | `pnpm --filter @dcmp/shared-types run lint` | **PASS** (exit 0) |

No monorepo-wide CI or unauthorized suites were run.

---

## 8. Files changed and intentionally untouched

### Changed / created in C2.0

| Path | Action |
| --- | --- |
| `packages/shared-types/src/permissions.ts` | Replaced catalogue with Matrix-aligned enums + ordered constants |
| `packages/shared-types/package.json` | Added `test:catalogue` script |
| `packages/shared-types/__tests__/permissions.catalogue.unit.spec.cjs` | New deterministic tests |
| `doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md` | New — D1–D8 lock |
| `doc/PHASE_2_2_MILESTONE_C2_RBAC_PREFLIGHT_AND_IMPLEMENTATION_PLAN.md` | Updated — decisions approved; C2.0 only authorized; C2.1 not authorized |
| `doc/PHASE_2_2_MILESTONE_C2_0_DECISIONS_AND_CATALOGUE_ALIGNMENT_REPORT.md` | This report |

### Intentionally untouched

- `apps/backend/**` (including AuthService, JWT, guards)
- `packages/database/**` (dirty/untracked preserved)
- All SQL migrations S00–S16; no S17
- Prisma models / generated client
- PostgreSQL databases, roles, grants, RLS
- CI workflows, AWS/KMS/SES
- OpenAPI / validation schemas (no runtime authz mapping in C2.0)
- Git history (no stage/commit/push)

---

## 9. Git status before and after

### Before (C2.0 start)

- Branch: `main` @ `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9`
- Existing dirty/untracked tree already present (~59 porcelain lines), including prior C1/C1.1 work, `packages/database/`, Phase 2.2 docs, S15/S16, etc.
- `packages/shared-types/src/permissions.ts` existed with obsolete colon-notation catalogue.

### After (C2.0 complete)

- Branch/HEAD: **unchanged** (`main` / `32b6b1ae…`)
- Additional / updated C2.0 paths listed in §8
- No `git add`, commit, push, reset, clean, or stash
- Pre-existing dirty/untracked files preserved

---

## 10. Confirmation — no unauthorized operations

Confirmed for this execution:

- [x] No database created (`dcmp_c2_rbac` or otherwise)
- [x] No migrations applied; no S17 created
- [x] No PostgreSQL grants/roles/RLS changes
- [x] No Prisma/schema/seed production changes
- [x] No PermissionsGuard / resolver / role API / proof route
- [x] No AuthService / JWT / `/auth/me` / platform auth changes
- [x] No AWS/KMS/SES
- [x] No CI workflow edits in this stage
- [x] No dependency install/upgrade
- [x] No C2.1+ / C3 / Milestone D / Phase 3 implementation
- [x] No Git staging, commit, or push

---

## 11. Remaining limitations and dependencies

1. Database catalogue seed and `GRANT SELECT ON public.permissions TO dcmp_app` still require **separate PO authorization** (C2.1).
2. Runtime authorization still missing (guards, resolver, role APIs).
3. `users.roles` still used by login helpers — cutover deferred.
4. Auth tokens still emit empty `permissions` / denormalized roles — deferred to later C2 stages.
5. Isolated DB `dcmp_c2_rbac` does not exist yet (D8 design only).

---

## 12. Recommendation

**PASS**

C2.0 objectives met: D1–D8 locked, TypeScript catalogue matches Matrix §7 / Appendix A (65 permissions, 11 roles), tests 15/15, package typecheck/build/lint green, boundaries respected.

**Stop.** Do not begin C2.1 without separate product-owner authorization.
