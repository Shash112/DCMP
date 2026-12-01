# Post-S20 Final Live Verification Report

| Field | Value |
| --- | --- |
| Date | 2 December 2026 |
| Mode | Verification only |
| Approved target | `dcmp_c2_rbac` @ `127.0.0.1:55432` as `dcmp_val_super` |
| Result | **LIVE VERIFICATION NOT EXECUTED — PostgreSQL unavailable** |
| Phase B | **Not started** |

---

## 1. Database availability and identity

| Check | Result |
| --- | --- |
| TCP `127.0.0.1:55432` | **`TcpTestSucceeded=False`** (connection refused) |
| Database identity (`current_database` / user / version) | **Not established** — server did not accept connections |
| Confirmed target is exactly `dcmp_c2_rbac` | **Unable to confirm** (pre-check failed) |

**Actions not taken (per boundaries):** PostgreSQL was not started/restarted; Docker containers were not started; service configuration was not modified.

Live verification stopped after the availability pre-check.

---

## 2. Exact commands executed

### Executed

```text
Test-NetConnection -ComputerName 127.0.0.1 -Port 55432
```

```text
TcpTestSucceeded=False
```

### Not executed (blocked by pre-check)

```bash
node infrastructure/database-validation/tools/verify-c21b-mappings.mjs
node infrastructure/database-validation/tools/verify-c21a-catalogue.mjs --database dcmp_c2_rbac --confirm-database dcmp_c2_rbac
```

| Command | Exit code | Output |
| --- | --- | --- |
| C2.1b `verify-c21b-mappings.mjs` | **n/a** | Not run |
| C2.1a `verify-c21a-catalogue.mjs …` | **n/a** | Not run |

Allowlists were not bypassed or modified. No alternate database was used.

---

## 3. Expected versus actual counts

| Validation | Expected | Actual (this run) |
| --- | ---: | --- |
| Customer role-permission total | 326 | **Not observed** |
| Customer mappings per organization | 163 | **Not observed** |
| Platform role-permission total | 55 | **Not observed** |
| Customer permission catalogue | 42 | **Not observed** |
| Platform permission catalogue | 24 | **Not observed** |
| Migration ledger | S00–S20 | **Not observed** |
| Exact-set / cross-org isolation / privilege / FORCE RLS / checksums | Pass | **Not observed** |

No expected values were modified. No discrepancies against live data can be reported because verifiers did not run.

---

## 4. Individual verifier PASS/FAIL

| Verifier | Result |
| --- | --- |
| C2.1b mappings | **NOT RUN** |
| C2.1a catalogue | **NOT RUN** |

---

## 5. Blockers

1. Validation PostgreSQL on `127.0.0.1:55432` is not accepting TCP connections.
2. Final live confirmation of Post-S20 verifier baselines remains **pending** until the approved database is already available without this task starting services.

---

## 6. Restriction confirmation

| Restriction | Honored? |
| --- | --- |
| No database writes / SQL mutations | **Yes** |
| No migrations / ledger changes | **Yes** |
| No Prisma / seed / fixture / RLS / grant / permission changes | **Yes** |
| No verifier source changes | **Yes** |
| No allowlist changes or bypasses | **Yes** |
| No NestJS / Phase B / M3.2 public resolver | **Yes** |
| No `.env` / secrets / AWS / KMS | **Yes** |
| No service start, stop, or reconfiguration | **Yes** |
| Dirty/untracked preserved (`packages/database/`) | **Yes** |
| No Git add/commit/push/reset/clean/stash | **Yes** |

Only artifact created: this report.

---

## Conclusion

### LIVE VERIFICATION NOT EXECUTED — PostgreSQL unavailable

**Stop. Do not begin P3-M3.1 Phase B. Await explicit Product Owner approval.**
