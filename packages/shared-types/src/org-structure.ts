/**
 * P3-M2 — Location and department API view shapes.
 * Field allowlists are intentional; do not expand without Product Owner approval.
 */

export interface LocationView {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  createdAt: string;
}

export interface DepartmentView {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  parentId: string | null;
  createdAt: string;
}

/** Soft-delete acknowledgement (DELETE success body). */
export interface SoftDeleteAck {
  id: string;
  deletedAt: string;
}

/** Paginated list envelope — identical for locations and departments (D-P3-M2-09). */
export interface OrgStructureListResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export type LocationListResponse = OrgStructureListResponse<LocationView>;
export type DepartmentListResponse = OrgStructureListResponse<DepartmentView>;
