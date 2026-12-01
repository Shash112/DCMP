import { ApiProperty } from '@nestjs/swagger';
import type { LocationListResponse, LocationView, SoftDeleteAck } from '@dcmp/shared-types';

export class LocationViewDto implements LocationView {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  organizationId!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class SoftDeleteAckDto implements SoftDeleteAck {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'date-time' })
  deletedAt!: string;
}

export class LocationListResponseDto implements LocationListResponse {
  @ApiProperty({ type: [LocationViewDto] })
  items!: LocationViewDto[];

  @ApiProperty({ minimum: 1 })
  page!: number;

  @ApiProperty({ minimum: 1, maximum: 100 })
  pageSize!: number;

  @ApiProperty({ minimum: 0 })
  total!: number;
}
