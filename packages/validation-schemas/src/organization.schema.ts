import { z } from 'zod';

const hexColor = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid hex color code');

/** Customer-managed branding allowlist (no customCss / arbitrary keys). */
export const OrganizationBrandingSchema = z
  .object({
    primaryColor: hexColor.optional(),
    secondaryColor: hexColor.optional(),
    accentColor: hexColor.optional(),
    logoUrl: z.string().url('Must be a valid URL').optional(),
    faviconUrl: z.string().url('Must be a valid URL').optional(),
    supportEmail: z.string().email('Must be a valid email').optional(),
  })
  .strict();

export type OrganizationBrandingInput = z.infer<typeof OrganizationBrandingSchema>;

export const CreateOrganizationSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  slug: z
    .string()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain only lowercase alphanumeric characters and hyphens'),
  adminEmail: z.string().email(),
  adminFirstName: z.string().min(1),
  adminLastName: z.string().min(1),
  branding: OrganizationBrandingSchema.optional(),
});

export type CreateOrganizationInput = z.infer<typeof CreateOrganizationSchema>;

/** P3-M1 — PATCH /organizations/current allowlist (status and privileged fields excluded). */
export const PatchOrganizationCurrentSchema = z
  .object({
    displayName: z.string().min(2).max(100).optional(),
    timezone: z.string().min(1).max(64).optional(),
    locale: z
      .string()
      .min(2)
      .max(35)
      .regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, 'Must be a BCP 47-like locale tag')
      .optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'At least one of displayName, timezone, locale is required',
  });

export type PatchOrganizationCurrentInput = z.infer<typeof PatchOrganizationCurrentSchema>;

/** P3-M1 — PATCH /organizations/branding allowlist (strict; empty patch rejected). */
export const PatchOrganizationBrandingSchema = OrganizationBrandingSchema.refine(
  (v) => Object.keys(v).length > 0,
  { message: 'At least one branding field is required' },
);

export type PatchOrganizationBrandingInput = z.infer<typeof PatchOrganizationBrandingSchema>;
