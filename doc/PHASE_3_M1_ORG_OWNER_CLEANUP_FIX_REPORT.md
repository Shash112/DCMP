# P3-M1 — ORG_OWNER Test Cleanup Fix Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Mode | Test-only source correction (PO-authorized) |
| Target | `apps/backend/src/modules/organizations/__tests__/organizations.controller.postgres.integration.spec.ts` |
| Live DB / SQL / fixtures | **Not touched** |

---

## 1. Root cause

1. Phase A baseline already had Admin A → `ORG_OWNER`.
2. Suite `before` correctly left `ownerRoleAssigned = false` (role pre-existed).
3. Case 5 temporarily deleted `ORG_OWNER` to prove `ORG_ADMIN`-only denial.
4. Case 5 `finally` re-created the assignment **and incorrectly set** `ownerRoleAssigned = true`.
5. Suite `after` then deleted `ORG_OWNER` because the flag claimed the suite originally created it.

---

## 2. Exact correction

**Removed** `ownerRoleAssigned = true` from case 5’s restore `finally` block.

Case 5 still:

- Deletes Admin A’s `ORG_OWNER` assignment temporarily.
- Asserts PATCH → 403 / `PERMISSION_DENIED`.
- Re-creates the assignment if missing.

It no longer mutates `ownerRoleAssigned`. That flag remains solely the signal that **`before` created** `ORG_OWNER` because it was absent at suite start.

`after` still removes `ORG_OWNER` only when `ownerRoleAssigned` is true. Authz assertions unchanged.

---

## 3. Role lifecycle review (both initial states)

### A — ORG_OWNER present before suite (Phase A residual / baseline)

| Step | Behavior after fix |
| --- | --- |
| `before` | Finds existing assignment → `ownerRoleAssigned = false` |
| Case 5 | Deletes → assert 403 → restores assignment; flag stays **false** |
| `after` | Skips owner delete → **pre-existing ORG_OWNER retained** |

### B — ORG_OWNER absent before suite (clean fixture)

| Step | Behavior after fix |
| --- | --- |
| `before` | Creates assignment → `ownerRoleAssigned = true` |
| Case 5 | Deletes → assert 403 → restores assignment; flag stays **true** |
| `after` | Deletes suite-created `ORG_OWNER` → **back to absent** |

---

## 4. Tests run

| Command | Result |
| --- | --- |
| `pnpm --filter @dcmp/backend test:p3:m1:unit` | **15/15 PASS** (mocked; no Postgres) |
| `pnpm --filter @dcmp/backend test:p3:m1:postgres` | **Not run** (not authorized) |

---

## 5. Prohibited operations

| Restriction | Honored? |
| --- | --- |
| Only target integration test file modified | **Yes** |
| No production code | **Yes** |
| No PostgreSQL / SQL / fixture mutation | **Yes** |
| No live postgres suite | **Yes** |
| No migrations / grants | **Yes** |
| No services / `.env` / AWS / KMS | **Yes** |
| No Git mutations | **Yes** |
| Dirty/untracked preserved | **Yes** |
| No P3-M2 | **Yes** |

---

## 6. Remaining PO follow-up (out of scope)

Live Admin A currently lacks `ORG_OWNER` from the prior blocked residual. Re-adding that fixture row and re-running residual verification / optional live suite requires **separate** PO authorization.

---

## 7. Stop

Test cleanup fix complete. Awaiting Product Owner review.
