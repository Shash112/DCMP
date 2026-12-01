/**
 * C2.2-S3 — Customer GET /roles list item (D-C22-S3-01).
 * Only these fields are exposed on the pilot endpoint.
 */
export interface RoleListItem {
  id: string;
  name: string;
  description: string | null;
}
