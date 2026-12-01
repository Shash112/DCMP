import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  OrganizationBrandingView,
  OrganizationCurrentProfile,
} from '@dcmp/shared-types';

export class OrganizationCurrentProfileDto implements OrganizationCurrentProfile {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ description: 'Stable organization code (read-only)' })
  orgCode!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty({ example: 'UTC' })
  timezone!: string;

  @ApiProperty({ example: 'en-US' })
  locale!: string;

  @ApiProperty({
    description: 'Organization lifecycle status (read-only on customer endpoints)',
    example: 'ACTIVE',
  })
  status!: string;
}

export class OrganizationBrandingViewDto implements OrganizationBrandingView {
  @ApiPropertyOptional({ nullable: true, example: '#0B5FFF' })
  primaryColor!: string | null;

  @ApiPropertyOptional({ nullable: true })
  secondaryColor!: string | null;

  @ApiPropertyOptional({ nullable: true })
  accentColor!: string | null;

  @ApiPropertyOptional({ nullable: true })
  logoUrl!: string | null;

  @ApiPropertyOptional({ nullable: true })
  faviconUrl!: string | null;

  @ApiPropertyOptional({ nullable: true })
  supportEmail!: string | null;
}
