import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { PermissionKey } from '@dcmp/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import type { TenantRequest } from '../../common/middleware/tenant.middleware';
import { trustedTenantFromVerifiedAuth } from '../../database/tenant-context/trusted-tenant-from-auth';
import { DpopBoundAuthGuard } from '../auth/guards/dpop-bound-auth.guard';
import {
  LocationListResponseDto,
  LocationViewDto,
  SoftDeleteAckDto,
} from './dto/location.dto';
import { LocationsService } from './locations.service';

/**
 * P3-M2.1 — Flat locations HTTP API.
 * Maps to API_ROUTES.ORGANIZATIONS.LOCATIONS / LOCATION(id).
 */
@ApiTags('Organization')
@ApiBearerAuth()
@Controller('locations')
export class LocationsController {
  constructor(
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_LOCATIONS_MANAGE],
  })
  @ApiOperation({
    summary: 'List organization locations',
    description:
      'P3-M2 — Flat locations for the authenticated tenant. ' +
      'Requires customer.locations.manage. Soft-deleted rows are excluded. ' +
      'Pagination defaults page=1, pageSize=50 (max 100).',
  })
  @ApiOkResponse({ type: LocationListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid list query' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  async list(
    @Req() req: TenantRequest,
    @Query() query: Record<string, unknown>,
  ): Promise<LocationListResponseDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.locations.list(tenant, query);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_LOCATIONS_MANAGE],
  })
  @ApiOperation({
    summary: 'Create location',
    description:
      'Creates a flat location (code + name). Duplicate code → 409. ' +
      'Requires customer.locations.manage.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['code', 'name'],
      properties: {
        code: { type: 'string', minLength: 1, maxLength: 64 },
        name: { type: 'string', minLength: 1, maxLength: 200 },
      },
    },
  })
  @ApiOkResponse({ type: LocationViewDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiConflictResponse({ description: 'Duplicate location code' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  async create(
    @Req() req: TenantRequest,
    @Body() body: unknown,
  ): Promise<LocationViewDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.locations.create(tenant, body);
  }

  @Get(':locationId')
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_LOCATIONS_MANAGE],
  })
  @ApiOperation({
    summary: 'Get location by id',
    description:
      'Returns an active location for the authenticated tenant. ' +
      'Missing, soft-deleted, or cross-tenant → 404.',
  })
  @ApiOkResponse({ type: LocationViewDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  @ApiNotFoundResponse({ description: 'Location not found' })
  async getById(
    @Req() req: TenantRequest,
    @Param('locationId') locationId: string,
  ): Promise<LocationViewDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.locations.getById(tenant, locationId);
  }

  @Patch(':locationId')
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_LOCATIONS_MANAGE],
  })
  @ApiOperation({
    summary: 'Update location',
    description:
      'Patches allowlisted fields (code, name). Missing/soft-deleted/cross-tenant → 404. ' +
      'Duplicate code → 409. Requires customer.locations.manage.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        code: { type: 'string', minLength: 1, maxLength: 64 },
        name: { type: 'string', minLength: 1, maxLength: 200 },
      },
    },
  })
  @ApiOkResponse({ type: LocationViewDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiConflictResponse({ description: 'Duplicate location code' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  @ApiNotFoundResponse({ description: 'Location not found' })
  async patch(
    @Req() req: TenantRequest,
    @Param('locationId') locationId: string,
    @Body() body: unknown,
  ): Promise<LocationViewDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.locations.patch(tenant, locationId, body);
  }

  @Delete(':locationId')
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_LOCATIONS_MANAGE],
  })
  @ApiOperation({
    summary: 'Soft-delete location',
    description:
      'Sets deleted_at. Already soft-deleted or missing → 404. ' +
      'Does not cascade to departments or teams. Requires customer.locations.manage.',
  })
  @ApiOkResponse({ type: SoftDeleteAckDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  @ApiNotFoundResponse({ description: 'Location not found' })
  async softDelete(
    @Req() req: TenantRequest,
    @Param('locationId') locationId: string,
  ): Promise<SoftDeleteAckDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.locations.softDelete(tenant, locationId);
  }
}
