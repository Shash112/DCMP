/**
 * P3-M1 — Customer organization profile and branding API shapes.
 * Field allowlists are intentional; do not expand without Product Owner approval.
 */

export interface OrganizationCurrentProfile {
  id: string;
  orgCode: string;
  displayName: string;
  timezone: string;
  locale: string;
  /** Read-only. Customer endpoints must not mutate status. */
  status: string;
}

export interface OrganizationBrandingView {
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
  supportEmail: string | null;
}
