/**
 * P3-M3.0 — Domain management and public branding-by-hostname contracts.
 * Field allowlists are intentional; do not expand without Product Owner approval.
 */

export type DomainVerificationStatus =
  | 'pending_verification'
  | 'verified'
  | 'revoked';

export type DomainChallengeKind = 'dns_txt' | 'dev_only';

/** Authenticated domain admin view (never a public resolve payload). */
export interface DomainView {
  id: string;
  organizationId: string;
  hostname: string;
  isPrimary: boolean;
  verificationStatus: DomainVerificationStatus;
  challengeKind: DomainChallengeKind | null;
  challengeExpiresAt: string | null;
  verifiedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface DomainListResponse {
  items: DomainView[];
}

/**
 * Issuance/refresh response only (C1).
 * Contains one-time plaintext `challengeValue`. Never reuse this shape for DomainView.
 */
export interface DomainVerificationChallenge {
  domainId: string;
  hostname: string;
  verificationStatus: DomainVerificationStatus;
  challengeKind: DomainChallengeKind;
  dnsTxtName: string | null;
  challengeValue: string;
  /** Canonical expiry field name (C2). */
  challengeExpiresAt: string;
  developmentOnly: boolean;
}

/**
 * D-P3-M3-07 — Public branding response.
 * Distinct from OrganizationBrandingView (authenticated M1 includes supportEmail).
 */
export interface PublicBrandingView {
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
}

/** Logical domain row fields required beyond today's SQL table (M3.1 schema dependency). */
/** Logical DB columns required beyond today's organization_domains table (M3.1). */
export const DOMAIN_SCHEMA_EXTENSION_NOTES = [
  'verification_status',
  'challenge_kind',
  'challenge_secret_hash',
  'challenge_expires_at',
  'challenge_consumed_at',
  'verified_at',
  'revoked_at',
  'is_primary unique-per-org enforcement',
] as const;
