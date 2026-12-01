# `@dcmp/database`

Prisma schema and generated Client for DCMP.

## Authority (ADR-034)

Staged SQL migrations under
`infrastructure/database-validation/full-schema/migrations/` (S00–S14) are
**authoritative**. This Prisma schema is a synchronized representation for
application data access. Do not treat Prisma Migrate as the schema source of
truth.

SQL-managed features (not fully expressible in Prisma) include RLS / FORCE RLS,
CHECK constraints, partial indexes, deferred constraints, triggers, SECURITY
DEFINER functions, and role privileges.

## Scripts

```bash
pnpm --filter @dcmp/database prisma:validate
pnpm --filter @dcmp/database prisma:generate
pnpm --filter @dcmp/database build
pnpm --filter @dcmp/database typecheck
```

`prisma:generate` / `build` require `DATABASE_URL` in the environment (or
`packages/database/.env`, which is gitignored). Generation does not connect to
or mutate the database; a placeholder URL is sufficient for CI.

## Generated Client

Output: `src/generated/client` (gitignored). Regenerate before typecheck/build
consumers. Do not commit generated artifacts (P1).

## Runtime note

Prisma does not apply PostgreSQL RLS. NestJS/B4 must authenticate as `dcmp_app`
and set transaction-local `app.current_organization_id` (ADR-031 / B3).
