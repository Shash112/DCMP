import { Body, Controller, Get, Inject, Patch, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiBadRequestResponse,
} from '@nestjs/swagger';
import { PermissionKey } from '@dcmp/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import type { TenantRequest } from '../../common/middleware/tenant.middleware';
import { trustedTenantFromVerifiedAuth } from '../../database/tenant-context/trusted-tenant-from-auth';
import { DpopBoundAuthGuard } from '../auth/guards/dpop-bound-auth.guard';
import {
  OrganizationBrandingViewDto,
  OrganizationCurrentProfileDto,
} from './dto/organization-current.dto';
import { OrganizationsService } from './organizations.service';

/**
 * P3-M1 — Customer organization profile and branding APIs.
 * Maps to API_ROUTES.ORGANIZATIONS.CURRENT / BRANDING.
 */
@ApiTags('Organizations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
  ) {}

  @Get('current')
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_SETTINGS_READ],
  })
  @ApiOperation({
    summary: 'Get current organization profile',
    description:
      'Returns the authenticated customer organization profile. ' +
      'Requires customer.settings.read. Tenant comes from verified auth only.',
  })
  @ApiOkResponse({ type: OrganizationCurrentProfileDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  async getCurrent(@Req() req: TenantRequest): Promise<OrganizationCurrentProfileDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.organizations.getCurrent(tenant);
  }

  @Patch('current')
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_SETTINGS_UPDATE],
  })
  @ApiOperation({
    summary: 'Update current organization profile',
    description:
      'Updates allowlisted profile fields (displayName, timezone, locale). ' +
      'Status and privileged fields are rejected. Requires customer.settings.update.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        displayName: { type: 'string', minLength: 2, maxLength: 100 },
        timezone: { type: 'string', minLength: 1, maxLength: 64 },
        locale: { type: 'string', example: 'en-US' },
      },
    },
  })
  @ApiOkResponse({ type: OrganizationCurrentProfileDto })
  @ApiBadRequestResponse({ description: 'Validation failed or disallowed fields' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  async patchCurrent(
    @Req() req: TenantRequest,
    @Body() body: unknown,
  ): Promise<OrganizationCurrentProfileDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.organizations.patchCurrent(tenant, body);
  }

  @Get('branding')
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_SETTINGS_READ],
  })
  @ApiOperation({
    summary: 'Get current organization branding',
    description:
      'Returns allowlisted branding fields for the authenticated organization. ' +
      'Requires customer.settings.read.',
  })
  @ApiOkResponse({ type: OrganizationBrandingViewDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  async getBranding(@Req() req: TenantRequest): Promise<OrganizationBrandingViewDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.organizations.getBranding(tenant);
  }

  @Patch('branding')
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_SETTINGS_UPDATE],
  })
  @ApiOperation({
    summary: 'Update current organization branding',
    description:
      'Updates allowlisted branding fields only (strict). ' +
      'logoUrl maps to organizations.logo_url; other fields merge into organization_settings.settings.branding. ' +
      'Requires customer.settings.update.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        primaryColor: { type: 'string', example: '#0B5FFF' },
        secondaryColor: { type: 'string' },
        accentColor: { type: 'string' },
        logoUrl: { type: 'string', format: 'uri' },
        faviconUrl: { type: 'string', format: 'uri' },
        supportEmail: { type: 'string', format: 'email' },
      },
    },
  })
  @ApiOkResponse({ type: OrganizationBrandingViewDto })
  @ApiBadRequestResponse({ description: 'Validation failed or disallowed fields' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  async patchBranding(
    @Req() req: TenantRequest,
    @Body() body: unknown,
  ): Promise<OrganizationBrandingViewDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.organizations.patchBranding(tenant, body);
  }
}
