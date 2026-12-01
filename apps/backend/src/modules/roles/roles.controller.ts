import { Controller, Get, Inject, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { PermissionKey } from '@dcmp/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import type { TenantRequest } from '../../common/middleware/tenant.middleware';
import { trustedTenantFromVerifiedAuth } from '../../database/tenant-context/trusted-tenant-from-auth';
import { DpopBoundAuthGuard } from '../auth/guards/dpop-bound-auth.guard';
import { RoleListItemDto } from './dto/role-list-item.dto';
import { RolesService } from './roles.service';

/**
 * C2.2-S3 — Customer-only GET /roles authorization pilot.
 * Maps to API_ROUTES.USERS.ROLES (`/api/v1/roles`).
 */
@ApiTags('Roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(@Inject(RolesService) private readonly roles: RolesService) {}

  @Get()
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({
    mode: 'allOf',
    permissions: [PermissionKey.CUSTOMER_ROLES_READ],
  })
  @ApiOperation({
    summary: 'List organization roles (customer pilot)',
    description:
      'Returns tenant-scoped roles for the authenticated customer organization. ' +
      'Requires customer.roles.read (allOf). Does not expose permissions or internal fields.',
  })
  @ApiOkResponse({
    description:
      'Wrapped by ResponseTransformInterceptor as { success, data: RoleListItemDto[], meta }',
    type: RoleListItemDto,
    isArray: true,
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid authentication' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions or tenant mismatch' })
  async listRoles(@Req() req: TenantRequest): Promise<RoleListItemDto[]> {
    const tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
      tenantClaim: req.tenantClaim,
    });
    return this.roles.listRolesForTenant(tenant);
  }
}
