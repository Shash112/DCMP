import { z } from 'zod';

const uuid = z.string().uuid();

/**
 * P3-M3.0 — Canonical hostname (D-P3-M3-04).
 *
 * Rules:
 * - Input is rejected unless already a lowercase ASCII FQDN (or punycode A-label).
 * - No ports, paths, query, userinfo, scheme, trailing dots, or IP literals.
 * - Exact-match only (no suffix / parent-domain resolution).
 * - IDN must be supplied as punycode (`xn--…`); raw Unicode labels are rejected.
 */
export const CanonicalHostnameSchema = z
  .string()
  .min(1)
  .max(253)
  .regex(
    /^(?=.{1,253}$)(?!-)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/,
    'Hostname must be a lowercase canonical FQDN (punycode for IDN); no ports, paths, or IP literals',
  )
  .refine((h) => !/^\d{1,3}(\.\d{1,3}){3}$/.test(h), {
    message: 'IP literals are not allowed',
  })
  .refine((h) => !h.includes(':') && !h.includes('/') && !h.includes('?') && !h.includes('#'), {
    message: 'Ports, paths, and fragments are not allowed',
  })
  .refine((h) => h === h.toLowerCase(), {
    message: 'Hostname must already be lowercase',
  })
  .refine((h) => !h.endsWith('.'), {
    message: 'Trailing dots are not allowed',
  });

export type CanonicalHostname = z.infer<typeof CanonicalHostnameSchema>;

/** Domain verification / lifecycle status (logical contract — schema columns TBD in M3.1). */
export const DomainVerificationStatusSchema = z.enum([
  'pending_verification',
  'verified',
  'revoked',
]);

export type DomainVerificationStatus = z.infer<typeof DomainVerificationStatusSchema>;

export const DomainChallengeKindSchema = z.enum(['dns_txt', 'dev_only']);

export type DomainChallengeKind = z.infer<typeof DomainChallengeKindSchema>;

export const RegisterDomainSchema = z
  .object({
    hostname: CanonicalHostnameSchema,
    /** When true, atomically become the sole primary after successful registration. */
    setAsPrimary: z.boolean().optional().default(false),
  })
  .strict();

export type RegisterDomainInput = z.infer<typeof RegisterDomainSchema>;

export const DomainViewSchema = z
  .object({
    id: uuid,
    organizationId: uuid,
    hostname: z.string(),
    isPrimary: z.boolean(),
    verificationStatus: DomainVerificationStatusSchema,
    /** Present when a challenge is outstanding; null when none. */
    challengeKind: DomainChallengeKindSchema.nullable(),
    challengeExpiresAt: z.string().datetime({ offset: true }).nullable(),
    verifiedAt: z.string().datetime({ offset: true }).nullable(),
    revokedAt: z.string().datetime({ offset: true }).nullable(),
    createdAt: z.string().datetime({ offset: true }),
  })
  .strict();

export type DomainView = z.infer<typeof DomainViewSchema>;

export const DomainListResponseSchema = z
  .object({
    items: z.array(DomainViewSchema),
  })
  .strict();

export type DomainListResponse = z.infer<typeof DomainListResponseSchema>;

/**
 * Verification challenge instructions returned to the authenticated admin.
 * Never includes the raw secret after issuance response (token shown once where applicable).
 */
export const DomainVerificationChallengeSchema = z
  .object({
    domainId: uuid,
    hostname: z.string(),
    verificationStatus: DomainVerificationStatusSchema,
    challengeKind: DomainChallengeKindSchema,
    /** DNS TXT record name (e.g. `_dcmp-challenge.example.com`). Null for dev_only. */
    dnsTxtName: z.string().nullable(),
    /**
     * Plaintext challenge — returned ONLY on issue/refresh (C1).
     * Server persists hash only; never appear on DomainView / list / confirm.
     */
    challengeValue: z.string().min(16).max(256),
    /** Canonical challenge expiry (C2) — same name as DomainView.challengeExpiresAt. */
    challengeExpiresAt: z.string().datetime({ offset: true }),
    /** True when this challenge is development-only and not DNS ownership proof. */
    developmentOnly: z.boolean(),
  })
  .strict();

export type DomainVerificationChallenge = z.infer<typeof DomainVerificationChallengeSchema>;

/** Empty body — confirm uses server-stored challenge + DNS/dev check. */
export const ConfirmDomainVerificationSchema = z.object({}).strict();

export type ConfirmDomainVerificationInput = z.infer<typeof ConfirmDomainVerificationSchema>;

export const SetPrimaryDomainSchema = z
  .object({
    /** Must be true to acknowledge atomic primary switch. */
    confirm: z.literal(true),
  })
  .strict();

export type SetPrimaryDomainInput = z.infer<typeof SetPrimaryDomainSchema>;

export const PublicBrandingByHostnameQuerySchema = z
  .object({
    hostname: CanonicalHostnameSchema,
  })
  .strict();

export type PublicBrandingByHostnameQuery = z.infer<typeof PublicBrandingByHostnameQuerySchema>;

/**
 * D-P3-M3-07 — Public branding allowlist (dedicated schema; not M1 authenticated view).
 * Excludes supportEmail and all private org/membership fields.
 */
export const PublicBrandingViewSchema = z
  .object({
    primaryColor: z.string().nullable(),
    secondaryColor: z.string().nullable(),
    accentColor: z.string().nullable(),
    logoUrl: z.string().nullable(),
    faviconUrl: z.string().nullable(),
  })
  .strict();

export type PublicBrandingView = z.infer<typeof PublicBrandingViewSchema>;
