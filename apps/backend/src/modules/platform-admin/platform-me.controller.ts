import { Controller, Get, Inject, Optional, Req, UseGuards } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import type { TenantRequest } from '../../common/middleware/tenant.middleware';
import type { RequestWithPlatformAuth } from './platform-permission-metadata.types';
import { assertVerifiedPlatformAuth } from './assert-verified-platform-auth';
import { PlatformMeResponseDto } from './dto/platform-me-response.dto';
import { VerifiedPlatformAuthGuard } from './guards/verified-platform-auth.guard';
import { PlatformPermissionResolutionService } from './platform-permission-resolution.service';
import { PlatformPermissionResolutionErrors } from './platform-permission-resolution.errors';

type PlatformMeRequest = TenantRequest & RequestWithPlatformAuth;

/**
 * C2.2-S5-C — Platform self-context pilot (D-C22-S5-C-01).
 * Authentication-only: VerifiedPlatformAuthGuard. No PlatformPermissionsGuard.
 */
@ApiTags('Platform')
@Controller('platform')
export class PlatformMeController {
  constructor(
    /** Present only when DCMP_PRISMA_RUNTIME=true and PlatformAdminModule exports the resolver. */
    @Optional()
    @Inject(PlatformPermissionResolutionService)
    private readonly permissionResolution?: PlatformPermissionResolutionService,
  ) {}

  @Get('me')
  @UseGuards(VerifiedPlatformAuthGuard)
  @ApiOperation({
    summary: 'Platform administrator self-context',
    description:
      'Returns platform admin id, assigned platform role names, and effective platform permission keys. ' +
      'Authentication-only. Does not apply PlatformPermissionsGuard. Production platform login remains fail-closed.',
  })
  @ApiOkResponse({
    description:
      'Wrapped by ResponseTransformInterceptor as { success, data: PlatformMeResponseDto, meta }',
    type: PlatformMeResponseDto,
  })
  @ApiUnauthorizedResponse({ description: 'Missing platform authentication principal' })
  @ApiForbiddenResponse({
    description: 'Malformed principal or inactive/missing platform administrator',
  })
  @ApiServiceUnavailableResponse({
    description: 'Prisma resolution unavailable or database/privilege failure',
  })
  async me(@Req() req: PlatformMeRequest): Promise<PlatformMeResponseDto> {
    const principal = assertVerifiedPlatformAuth(req.verifiedPlatformAuth);

    if (!this.permissionResolution) {
      throw PlatformPermissionResolutionErrors.prismaRuntimeUnavailable();
    }

    const { roles, permissions } =
      await this.permissionResolution.resolveEffectivePlatformPermissions({
        adminId: principal.adminId,
      });

    return {
      sub: principal.adminId,
      roles,
      permissions,
    };
  }
}
