/**
 * Preload for memory auth-gateway tests — evaluated before AppModule/AuthModule.
 * Auth-store users are not C2 RBAC fixtures; disable Prisma enrichment so /auth/me
 * returns 503 after successful DPoP rather than 403 membership failures.
 */
process.env.NODE_ENV = 'test';
process.env.AUTH_ALLOW_LOCAL_KEYS = 'true';
process.env.DCMP_PRISMA_RUNTIME = 'false';
delete process.env.DCMP_PUBLIC_ORIGIN;
