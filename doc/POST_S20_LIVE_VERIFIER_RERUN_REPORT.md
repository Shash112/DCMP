# Post-S20 Live Verifier Re-Run Report

| Field | Value |
| --- | --- |
| Date | 2 December 2026 |
| Mode | Verification only |
| Target | `dcmp_c2_rbac` @ `127.0.0.1:55432` |
| Result | **BLOCKED — PostgreSQL unavailable** |
| Phase B | **Not started** |

---

## 1. Database identity and availability

| Check | Result |
| --- | --- |
| Intended database | `dcmp_c2_rbac` |
| Host / port | `127.0.0.1` / `55432` |
| TCP probe (`Test-NetConnection`) | **`TcpTestSucceeded=False`** |
| `psql` identity probe | **Failed** — connection refused (`0x0000274D/10061`) |

```text
psql: error: connection to server at "127.0.0.1", port 55432 failed: Connection refused
	Is the server running on that host and accepting TCP/IP connections?
```

Identity (database name / user / version) could **not** be established because the server did not accept connections.

**Per task boundaries:** PostgreSQL was **not** started or restarted; Docker/service configuration was **not** changed. Live verification stopped here.

---

## 2. Commands executed

### Availability

```text
Test-NetConnection -ComputerName 127.0.0.1 -Port 55432
psql -h 127.0.0.1 -p 55432 -U dcmp_val_super -d dcmp_c2_rbac -Atc "SELECT current_database() || ..."
```

Exit: **non-zero** (connection refused).

### Live verifiers — **not run**

These approved commands were **not executed** because the pre-check failed:

```bash
node infrastructure/database-validation/tools/verify-c21b-mappings.mjs
node infrastructure/database-validation/tools/verify-c21a-catalogue.mjs --database dcmp_c2_rbac --confirm-database dcmp_c2_rbac
```

Allowlists were not bypassed. No alternate database was used.

---

## 3. Expected versus actual counts

| Metric | Expected (accepted Post-S20) | Actual (this re-run) |
| --- | --- | --- |
| Customer RP total | 326 | **Not observed** (DB down) |
| Customer RP per org | 163 | **Not observed** |
| Platform RP total | 55 | **Not observed** |
| Customer permission catalogue | 42 | **Not observed** |
| Platform permission catalogue | 24 | **Not observed** |
| Exact-set / isolation / privilege / FORCE RLS / ledger | Pass | **Not observed** |

No verifier expectations were modified.

---

## 4. Failures / blockers

1. **Primary blocker:** Validation PostgreSQL on `127.0.0.1:55432` is not accepting connections.
2. Live C2.1b and C2.1a re-verification remains **pending** until the database is already available without this task starting services.

---

## 5. Mutation confirmation

| Restriction | Honored? |
| --- | --- |
| No database writes | **Yes** |
| No migrations applied/altered | **Yes** |
| No source / verifier / allowlist changes | **Yes** (only this report created) |
| No Prisma / seed / fixture / RLS / grant changes | **Yes** |
| No Nest / Phase B / M3.2 resolver | **Yes** |
| No service start/stop/reconfigure | **Yes** |
| No `.env` / AWS / KMS | **Yes** |
| No Git add/commit/push/reset/clean/stash | **Yes** |
| Dirty/untracked preserved (`packages/database/` included) | **Yes** |

---

## Conclusion

### BLOCKED — LIVE RE-VERIFY NOT EXECUTED

PostgreSQL at the approved target refused connections. Verifiers were not run. No mutations occurred.

**Stop. Await Product Owner review** (and a later re-run only when `dcmp_c2_rbac` on `55432` is already up).
