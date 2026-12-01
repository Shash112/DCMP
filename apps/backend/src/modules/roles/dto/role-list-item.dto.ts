import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { RoleListItem } from '@dcmp/shared-types';

/**
 * C2.2-S3 — Approved GET /roles item fields (D-C22-S3-01).
 */
export class RoleListItemDto implements RoleListItem {
  @ApiProperty({ format: 'uuid', description: 'Role UUID' })
  id!: string;

  @ApiProperty({ example: 'ORG_ADMIN', description: 'Organization-scoped role name' })
  name!: string;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    description: 'Role description; null when unset in the database',
  })
  description!: string | null;
}
