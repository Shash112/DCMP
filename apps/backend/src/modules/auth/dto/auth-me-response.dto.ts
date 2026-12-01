import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * C2.2-S4 — Locked GET /auth/me data payload (D-C22-S4-01).
 * Wrapped by ResponseTransformInterceptor as { success, data, meta }.
 */
export class AuthMeResponseDto {
  @ApiProperty({ format: 'uuid', description: 'Authenticated user id (sub)' })
  sub!: string;

  @ApiProperty({ format: 'uuid', description: 'Trusted organization id' })
  orgId!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Live session id when present on verified auth context',
  })
  sid?: string;

  @ApiProperty({
    type: [String],
    example: ['ORG_ADMIN'],
    description: 'Assigned customer role names from user_roles (sorted ascending)',
  })
  roles!: string[];

  @ApiProperty({
    type: [String],
    example: ['customer.roles.read', 'customer.users.read'],
    description: 'Effective customer permission keys from PostgreSQL (sorted ascending)',
  })
  permissions!: string[];
}
