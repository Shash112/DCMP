# ADR-032 — Web Authentication: Next.js BFF + Secure HttpOnly Cookies

| Field                 | Value                                                                         |
| --------------------- | ----------------------------------------------------------------------------- |
| ADR                   | **ADR-032**                                                                   |
| Title                 | Web Authentication — Next.js Backend-for-Frontend and Secure HttpOnly Cookies |
| Status                | **Accepted**                                                                  |
| Date                  | 2026-11-23                                                                    |
| Milestone             | Phase 2.2 Milestone A (governance)                                            |
| Implementation status | **NOT IMPLEMENTED** (no BFF routes, cookies, or middleware yet)               |
| Supersedes gap        | GAP-005                                                                       |
| Related prior ADRs    | ADR-015, ADR-017, ADR-022 (DPoP / refresh protocols in Phase 2.1 register)    |

---

## 1. Context

DCMP exposes two Next.js web surfaces (`apps/customer-web`, `apps/platform-admin`) and a NestJS API that already implements RFC 9449 DPoP, rotating refresh tokens, Redis replay controls, and optional AWS KMS signing.

Browsers must not hold long-lived refresh material in JavaScript-accessible storage. GAP-005 left cookie vs LocalStorage strategies open. The product owner approved a **Next.js BFF** that manages authentication server-side with **Secure HttpOnly cookies**, while NestJS remains the authoritative identity and token issuer.

This ADR defines responsibilities only. It does **not** implement BFF routes, cookies, or middleware.

---

## 2. Decision

**Adopt a Next.js Backend-for-Frontend (BFF) authentication pattern:**

1. The browser talks to the Next.js app (Route Handlers / server actions / middleware), not directly to Nest with browser-held refresh tokens.
2. Authentication secrets and tokens are handled **server-side** in the BFF.
3. Access tokens are **not** stored in `localStorage`, `sessionStorage`, or other JS-readable browser storage.
4. Refresh tokens are protected in the server-side authentication flow (HttpOnly cookies and/or server-only encrypted session store).
5. Cookies use **`Secure`**, **`HttpOnly`**, and an appropriate **`SameSite`** policy for the deployment topology.
6. CSRF protections are required for cookie-authenticated state-changing requests.
7. Session rotation, logout, and revocation remain driven by NestJS auth semantics.
8. DPoP compatibility with NestJS must be preserved (BFF participates as the HTTP client that presents DPoP proofs where required).
9. Customer web and platform-admin keep **separate authentication boundaries** (separate cookie names/domains/paths or separate apps’ session namespaces).

---

## 3. Detailed architecture

### 3.1 Responsibility split

| Concern                   | Next.js BFF                                         | NestJS backend                               |
| ------------------------- | --------------------------------------------------- | -------------------------------------------- |
| Render UI / RSC           | Yes                                                 | No                                           |
| Browser cookie jar        | Sets/clears HttpOnly cookies                        | Does not set browser cookies for web BFF     |
| Login form submission     | Receives credentials; calls Nest                    | Validates credentials; issues tokens         |
| DPoP key material for web | Held server-side in BFF session (not in browser JS) | Validates proofs on API calls                |
| Access token lifetime     | May cache briefly server-side                       | Issues short-lived ES256 access JWTs         |
| Refresh / rotation        | Invokes Nest refresh with stored refresh token      | Authoritative rotation + Redis/PG durability |
| Logout / revoke           | Clears cookies; calls Nest logout/revoke            | Revokes session server-side                  |
| RBAC / tenant data APIs   | Proxies authorized calls                            | Enforces authz + RLS context (ADR-031)       |
| JWKS / crypto             | Consumes                                            | Publishes JWKS; KMS/local signing            |

### 3.2 Cookie requirements

- **`HttpOnly`:** mandatory for refresh (and any session cookie containing secrets).
- **`Secure`:** mandatory in all non-local HTTPS deployments; document local HTTP exception carefully.
- **`SameSite`:** prefer `Lax` or `Strict` for first-party BFF; if cross-site is ever required, document CSRF + `None; Secure` explicitly (default assumption: first-party).
- Separate cookie namespaces for **customer-web** vs **platform-admin**.

### 3.3 CSRF

- State-changing cookie-authenticated requests require CSRF defense (double-submit cookie, signed CSRF token, or SameSite-strict first-party model with documented residual risk).
- Safe methods (GET) must not perform mutations.

### 3.4 Session rotation and logout

- Refresh follows Nest rotation rules (single-use refresh, replay fail-closed, durable idempotency where applicable).
- Logout clears BFF cookies **and** calls Nest logout/session revoke so server sessions cannot be reused.
- Access-token expiry triggers BFF refresh; refresh failure forces re-login.

### 3.5 DPoP compatibility

- Nest remains DPoP-bound for protected routes.
- The BFF is the party that constructs/sends DPoP proofs on outbound Nest calls.
- Browser JavaScript must not become the DPoP private-key holder for the refresh token in the web architecture.
- Mobile Flutter may continue a native DPoP client path (out of this ADR’s web scope) but must not regress Nest protocol requirements.

### 3.6 Authentication boundaries

- **Customer web:** customer memberships, tenant branding, customer RBAC.
- **Platform admin:** platform roles only; no ambient access to tenant inspection business data without approved support grants (Phase 2.1 support model).
- Shared Nest deployment is allowed; **session cookies and BFF configs must not be interchangeable** across the two apps.

---

## 4. Alternatives considered

| Option                                                            | Outcome                                                                                        |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| A. Access + refresh in LocalStorage                               | **Rejected** — XSS can exfiltrate tokens                                                       |
| B. Browser holds refresh HttpOnly cookie talking directly to Nest | **Rejected for web** — complicates DPoP private key handling in browser; weaker control vs BFF |
| C. Next.js BFF + Secure HttpOnly cookies                          | **Accepted**                                                                                   |
| D. Fully opaque server session only (no JWT to BFF)               | Deferred — may evolve later; Nest JWT/DPoP remains API standard for mobile and service clients |

---

## 5. Consequences

### Positive

- Tokens not readable by browser XSS.
- Clear seam for CSRF, cookie policy, and app-specific sessions.
- Nest stays single source of truth for identity crypto.

### Negative / costs

- BFF must correctly implement DPoP as an HTTP client.
- Extra latency hop browser → BFF → Nest.
- Operational complexity (cookie domains, environments, CSRF).

### Non-claims

- No BFF, cookies, or middleware exist yet in `apps/customer-web` / `apps/platform-admin`.

---

## 6. Security implications

- Never log cookie values or refresh tokens.
- Rotate cookies on login and refresh where applicable.
- Platform-admin cookies must not grant customer-web APIs without Nest platform authorization.
- Align TLS, HSTS, and cookie `Domain`/`Path` with deployment guide.

---

## 7. Implementation requirements (future)

1. Next.js Route Handlers for login, refresh, logout, and authenticated API proxy.
2. Server-only storage of DPoP key material / refresh secret.
3. CSRF middleware for mutating routes.
4. Distinct cookie names per app.
5. Document local-dev Secure cookie behavior.

---

## 8. Testing requirements (future)

- Cookies not present in `document.cookie`.
- Logout clears cookies and Nest session.
- Refresh rotation still fail-closed under replay.
- CSRF rejection on forged cross-site POSTs.
- Platform-admin session cannot call customer tenant APIs without platform authz.

---

## 9. Dependencies

- Existing Nest auth (Phase 2.1.15–2.1.25).
- ADR-031 for tenant context after authentication.
- GAP-006 subdomain conventions for tenant host routing (display/routing only).

---

## 10. Migration considerations

- Existing placeholder web apps have no production sessions to migrate.
- Mobile clients are out of scope for cookie BFF; they keep direct Nest auth with DPoP.

---

## 11. Related documents

- `doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md` (GAP-005)
- `docs/DCMP_Security_and_Tenant_Isolation_Design_v1.0.docx`
- `docs/DCMP_Technical_Architecture_Document_v1.0.docx`
- `doc/PHASE_2_1_15_AUTHENTICATION_GATEWAY_AND_DPOP_REPORT.md`
- `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md`
