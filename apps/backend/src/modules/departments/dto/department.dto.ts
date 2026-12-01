import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  DepartmentListResponse,
  DepartmentView,
  SoftDeleteAck,
} from '@dcmp/shared-types';

export class DepartmentViewDto implements DepartmentView {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  organizationId!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  parentId!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class SoftDeleteAckDto implements SoftDeleteAck {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'date-time' })
  deletedAt!: string;
}

export class DepartmentListResponseDto implements DepartmentListResponse {
  @ApiProperty({ type: [DepartmentViewDto] })
  items!: DepartmentViewDto[];

  @ApiProperty({ minimum: 1 })
  page!: number;

  @ApiProperty({ minimum: 1, maximum: 100 })
  pageSize!: number;

  @ApiProperty({ minimum: 0 })
  total!: number;
}
