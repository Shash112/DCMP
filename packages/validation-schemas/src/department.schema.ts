import { z } from 'zod';
import { OrgStructureCodeSchema, OrgStructureNameSchema } from './location.schema';

const uuid = z.string().uuid();

/**
 * P3-M2 — Departments may set optional same-organization parentId.
 * Self-parent and cycles are rejected by the service layer (HTTP 400).
 * Soft-deleted or cross-tenant parents are treated as not found (HTTP 400/404).
 */
export const CreateDepartmentSchema = z
  .object({
    code: OrgStructureCodeSchema,
    name: OrgStructureNameSchema,
    parentId: uuid.nullable().optional(),
  })
  .strict();

export type CreateDepartmentInput = z.infer<typeof CreateDepartmentSchema>;

export const PatchDepartmentSchema = z
  .object({
    code: OrgStructureCodeSchema.optional(),
    name: OrgStructureNameSchema.optional(),
    /** Set to a UUID to reparent; null clears parent; omit leaves unchanged. */
    parentId: uuid.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'At least one of code, name, parentId is required',
  });

export type PatchDepartmentInput = z.infer<typeof PatchDepartmentSchema>;

export const DepartmentViewSchema = z
  .object({
    id: uuid,
    organizationId: uuid,
    code: z.string(),
    name: z.string(),
    parentId: uuid.nullable(),
    createdAt: z.string().datetime({ offset: true }),
  })
  .strict();

export type DepartmentView = z.infer<typeof DepartmentViewSchema>;

export const DepartmentListResponseSchema = z
  .object({
    items: z.array(DepartmentViewSchema),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().min(0),
  })
  .strict();

export type DepartmentListResponse = z.infer<typeof DepartmentListResponseSchema>;
