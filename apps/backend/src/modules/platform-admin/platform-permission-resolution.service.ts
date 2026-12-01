import { Inject, Injectable, Logger } from '@nestjs/common';
import { ORGANIZATION_ID_UUID_RE } from '../../database';
import { PrismaService } from '../../database/prisma.service';
import {
  PlatformPermissionResolutionErrors,
  PlatformPermissionResolutionException,
} from './platform-permission-resolution.errors';

export interface ResolvePlatformPermissionsInput {
  adminId: string;
}

export interface AssignedPlatformRolesAndPermissions {
  /** Sorted platform role names from platform_admin_role_assignments → platform_roles.name */
  roles: string[];
  /** Sorted effective platform permission keys (platform.* only) */
  permissions: string[];
}

const ADMIN_ID_UUID_RE = ORGANIZATION_ID_UUID_RE;

/**
 * C2.2-S5-A — Platform permission resolution.
 *
 * Authority: platform_admin_role_assignments → platform_roles →
 *            platform_role_permissions → platform_permissions
 *
 * Uses platform RBAC tables exclusively. Does not accept tenant/org context.
 * Does not query customer users/user_roles/roles/role_permissions/permissions.
 * No cross-request cache. Not tenant-scoped (no TenantTransactionService / GUC).
 */
@Injectable()
export class PlatformPermissionResolutionService {
  private readonly logger = new Logger(PlatformPermissionResolutionService.name);

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /**
   * Resolve assigned platform role names and effective platform.* permission keys.
   */
  async resolveEffectivePlatformPermissions(
    input: ResolvePlatformPermissionsInput,
  ): Promise<AssignedPlatformRolesAndPermissions> {
    const started = Date.now();
    const adminId = this.assertAdminId(input);

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const admin = await tx.platform_admins.findFirst({
          where: { id: adminId },
          select: { id: true, is_active: true },
        });
        if (!admin) {
          throw PlatformPermissionResolutionErrors.adminNotFound();
        }
        if (!admin.is_active) {
          throw PlatformPermissionResolutionErrors.adminInactive();
        }

        const rows = await tx.platform_admin_role_assignments.findMany({
          where: { admin_id: adminId },
          select: {
            platform_roles: {
              select: {
                name: true,
                platform_role_permissions: {
                  select: {
                    platform_permissions: {
                      select: { key: true },
                    },
                  },
                },
              },
            },
          },
        });

        const roleSet = new Set<string>();
        const keySet = new Set<string>();
        for (const assignment of rows) {
          const name = assignment.platform_roles.name;
          if (typeof name === 'string' && name.length > 0) {
            roleSet.add(name);
          }
          for (const rp of assignment.platform_roles.platform_role_permissions) {
            const key = rp.platform_permissions.key;
            if (typeof key === 'string' && key.startsWith('platform.')) {
              keySet.add(key);
            }
          }
        }

        return {
          roles: [...roleSet].sort((a, b) => a.localeCompare(b)),
          permissions: [...keySet].sort((a, b) => a.localeCompare(b)),
        };
      });

      this.logger.debug(
        JSON.stringify({
          event: 'platform_roles_and_permissions_resolution',
          adminId,
          roleCount: result.roles.length,
          keyCount: result.permissions.length,
          durationMs: Date.now() - started,
        }),
      );
      return result;
    } catch (err) {
      if (err instanceof PlatformPermissionResolutionException) {
        throw err;
      }
      this.logger.error(
        JSON.stringify({
          event: 'platform_roles_and_permissions_resolution_failure',
          adminId,
          durationMs: Date.now() - started,
          failure: 'database_or_transaction',
        }),
      );
      throw PlatformPermissionResolutionErrors.databaseFailure();
    }
  }

  private assertAdminId(input: ResolvePlatformPermissionsInput): string {
    if (!input || input.adminId == null || String(input.adminId).trim() === '') {
      throw PlatformPermissionResolutionErrors.missingAdmin();
    }
    const adminId = String(input.adminId).trim();
    if (!ADMIN_ID_UUID_RE.test(adminId)) {
      throw PlatformPermissionResolutionErrors.invalidAdmin();
    }
    return adminId;
  }
}
