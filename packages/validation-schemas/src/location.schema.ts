import { z } from 'zod';

const uuid = z.string().uuid();

/** Location / department business code (unique per organization). */
export const OrgStructureCodeSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
    "Code must start with alphanumeric and contain only letters, digits, '.', '_' or '-'",
  );

export const OrgStructureNameSchema = z.string().min(1).max(200);

/**
 * Thin list query — soft-deleted rows are never listed.
 * Sorting: allowlisted sortBy/sortOrder, then deterministic `id ASC` tie-breaker.
 */
export const ListOrgStructureQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(50),
    sortBy: z.enum(['code', 'name', 'createdAt']).default('code'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  })
  .strict();

export type ListOrgStructureQuery = z.infer<typeof ListOrgStructureQuerySchema>;

/**
 * P3-M2 — Locations are flat (PO lock).
 * Schema column parent_id exists but must remain null; not accepted on create/update.
 */
export const CreateLocationSchema = z
  .object({
    code: OrgStructureCodeSchema,
    name: OrgStructureNameSchema,
  })
  .strict();

export type CreateLocationInput = z.infer<typeof CreateLocationSchema>;

export const PatchLocationSchema = z
  .object({
    code: OrgStructureCodeSchema.optional(),
    name: OrgStructureNameSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'At least one of code, name is required',
  });

export type PatchLocationInput = z.infer<typeof PatchLocationSchema>;

/** Response view (server-authored; organizationId is never a tenant-authority input). */
export const LocationViewSchema = z
  .object({
    id: uuid,
    organizationId: uuid,
    code: z.string(),
    name: z.string(),
    createdAt: z.string().datetime({ offset: true }),
  })
  .strict();

export type LocationView = z.infer<typeof LocationViewSchema>;

/** Paginated list envelope (identical shape for locations and departments). */
export const LocationListResponseSchema = z
  .object({
    items: z.array(LocationViewSchema),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().min(0),
  })
  .strict();

export type LocationListResponse = z.infer<typeof LocationListResponseSchema>;
