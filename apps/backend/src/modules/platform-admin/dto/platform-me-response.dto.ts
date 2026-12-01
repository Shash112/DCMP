import { ApiProperty } from '@nestjs/swagger';

/**
 * C2.2-S5-C — Locked GET /platform/me data payload (D-C22-S5-C-01).
 * Wrapped by ResponseTransformInterceptor as { success, data, meta }.
 */
export class PlatformMeResponseDto {
  @ApiProperty({ format: 'uuid', description: 'Platform administrator id (sub)' })
  sub!: string;

  @ApiProperty({
    type: [String],
    example: ['PLATFORM_OPS_ADMIN'],
    description: 'Assigned platform role names (sorted ascending)',
  })
  roles!: string[];

  @ApiProperty({
    type: [String],
    example: ['platform.dashboard.read'],
    description: 'Effective platform permission keys from PostgreSQL (sorted ascending)',
  })
  permissions!: string[];
}
