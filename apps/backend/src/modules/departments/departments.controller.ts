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
  DepartmentListResponseDto,
  DepartmentViewDto,
  SoftDeleteAckDto,
} from './dto/department.dto';
import { DepartmentsService } from './departments.service';

/**
 * P3-M2.2 — Departments HTTP API (optional same-org parent + soft-delete deps).
 * Maps to API_ROUTES.ORGANIZATIONS.DEPARTMENTS / DEPARTMENT(id).
 */
@ApiTags('Organization')
@ApiBearerAuth()
@Controller('departments')
export class DepartmentsController {
  constructor(
    @Inject(DepartmentsService) private readonly departments: DepartmentsService,
  ) {}

  @Get()
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_DEPARTMENTS_MANAGE],
  })
  @ApiOperation({
    summary: 'List departments',
    description:
      'P3-M2 — Departments for the authenticated tenant (optional parentId hierarchy). ' +
      'Soft-deleted rows excluded. Same pagination as locations. ' +
      'Requires customer.departments.manage.',
  })
  @ApiOkResponse({ type: DepartmentListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid list query' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  async list(
    @Req() req: TenantRequest,
    @Query() query: Record<string, unknown>,
  ): Promise<DepartmentListResponseDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.departments.list(tenant, query);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_DEPARTMENTS_MANAGE],
  })
  @ApiOperation({
    summary: 'Create department',
    description:
      'Creates a department with optional same-organization parentId. ' +
      'Invalid parent → 400. Duplicate code → 409. Requires customer.departments.manage.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['code', 'name'],
      properties: {
        code: { type: 'string', minLength: 1, maxLength: 64 },
        name: { type: 'string', minLength: 1, maxLength: 200 },
        parentId: { type: 'string', format: 'uuid', nullable: true },
      },
    },
  })
  @ApiOkResponse({ type: DepartmentViewDto })
  @ApiBadRequestResponse({ description: 'Validation failed or invalid parent' })
  @ApiConflictResponse({ description: 'Duplicate department code' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  async create(
    @Req() req: TenantRequest,
    @Body() body: unknown,
  ): Promise<DepartmentViewDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.departments.create(tenant, body);
  }

  @Get(':departmentId')
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_DEPARTMENTS_MANAGE],
  })
  @ApiOperation({
    summary: 'Get department by id',
    description:
      'Returns an active department for the authenticated tenant. ' +
      'Missing, soft-deleted, or cross-tenant → 404.',
  })
  @ApiOkResponse({ type: DepartmentViewDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  @ApiNotFoundResponse({ description: 'Department not found' })
  async getById(
    @Req() req: TenantRequest,
    @Param('departmentId') departmentId: string,
  ): Promise<DepartmentViewDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.departments.getById(tenant, departmentId);
  }

  @Patch(':departmentId')
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_DEPARTMENTS_MANAGE],
  })
  @ApiOperation({
    summary: 'Update department',
    description:
      'Patches allowlisted fields. Parent changes reject self-parent and cycles. ' +
      'Missing/soft-deleted/cross-tenant → 404. Duplicate code → 409.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        code: { type: 'string', minLength: 1, maxLength: 64 },
        name: { type: 'string', minLength: 1, maxLength: 200 },
        parentId: { type: 'string', format: 'uuid', nullable: true },
      },
    },
  })
  @ApiOkResponse({ type: DepartmentViewDto })
  @ApiBadRequestResponse({ description: 'Validation failed, invalid parent, or cycle' })
  @ApiConflictResponse({ description: 'Duplicate department code' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  @ApiNotFoundResponse({ description: 'Department not found' })
  async patch(
    @Req() req: TenantRequest,
    @Param('departmentId') departmentId: string,
    @Body() body: unknown,
  ): Promise<DepartmentViewDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.departments.patch(tenant, departmentId, body);
  }

  @Delete(':departmentId')
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_DEPARTMENTS_MANAGE],
  })
  @ApiOperation({
    summary: 'Soft-delete department',
    description:
      'Sets deleted_at when safe. Rejects with HTTP 400 / RESOURCE_HAS_DEPENDENCIES ' +
      'when active child departments or referencing teams exist. Never cascades. ' +
      'Already soft-deleted or missing → 404.',
  })
  @ApiOkResponse({ type: SoftDeleteAckDto })
  @ApiBadRequestResponse({
    description: 'RESOURCE_HAS_DEPENDENCIES — active children or referencing teams',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  @ApiNotFoundResponse({ description: 'Department not found' })
  async softDelete(
    @Req() req: TenantRequest,
    @Param('departmentId') departmentId: string,
  ): Promise<SoftDeleteAckDto> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.departments.softDelete(tenant, departmentId);
  }
}
