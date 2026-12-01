import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  ORGANIZATION_ID_UUID_RE,
  TenantTransactionService,
  type TrustedTenantContext,
  assertTrustedTenantContext,
} from '../../database';
import {
  CustomerPermissionResolutionErrors,
  CustomerPermissionResolutionException,
} from './customer-permission-resolution.errors';

export interface ResolveCustomerPermissionsInput {
  tenant: TrustedTenantContext;
  userId: string;
}

export interface AssignedRolesAndPermissions {
  /** Sorted role names from user_roles → roles.name */
  roles: string[];
  /** Sorted effective customer permission keys */
  permissions: string[];
}

const USER_ID_UUID_RE = ORGANIZATION_ID_UUID_RE;

/**
 * C2.2-S1 — Customer permission resolution.
 * C2.2-S4 — Additive roles + permissions for /auth/me (single transaction).
 *
 * Authority: user_roles → roles → role_permissions → permissions
 * Never uses users.roles or JWT permission snapshots for authorization.
 * No cross-request cache.
 */
@Injectable()
export class CustomerPermissionResolutionService {
  private readonly logger = new Logger(CustomerPermissionResolutionService.name);

  constructor(
    @Inject(TenantTransactionService) private readonly tenants: TenantTransactionService,
  ) {}

  /**
   * C2.2-S4 — Assigned role names + effective permissions in one tenant transaction.
   */
  async resolveAssignedRolesAndEffectivePermissions(
    input: ResolveCustomerPermissionsInput,
  ): Promise<AssignedRolesAndPermissions> {
    const started = Date.now();
    const { tenant, userId } = this.assertInputs(input);

    try {
      const result = await this.tenants.run(tenant, async (tx) => {
        const member = await tx.users.findFirst({
          where: {
            id: userId,
            organization_id: tenant.organizationId,
            deleted_at: null,
          },
          select: { id: true },
        });
        if (!member) {
          throw CustomerPermissionResolutionErrors.userNotInTenant();
        }

        const rows = await tx.user_roles.findMany({
          where: {
            organization_id: tenant.organizationId,
            user_id: userId,
          },
          select: {
            roles: {
              select: {
                name: true,
                role_permissions: {
                  select: {
                    permissions: {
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
          const name = assignment.roles.name;
          if (typeof name === 'string' && name.length > 0) {
            roleSet.add(name);
          }
          for (const rp of assignment.roles.role_permissions) {
            const key = rp.permissions.key;
            if (typeof key === 'string' && key.startsWith('customer.')) {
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
          event: 'customer_roles_and_permissions_resolution',
          organizationId: tenant.organizationId,
          userId,
          roleCount: result.roles.length,
          keyCount: result.permissions.length,
          durationMs: Date.now() - started,
        }),
      );
      return result;
    } catch (err) {
      if (err instanceof CustomerPermissionResolutionException) {
        throw err;
      }
      this.logger.error(
        JSON.stringify({
          event: 'customer_roles_and_permissions_resolution_failure',
          organizationId: tenant.organizationId,
          userId,
          durationMs: Date.now() - started,
          failure: 'database_or_transaction',
        }),
      );
      throw CustomerPermissionResolutionErrors.databaseFailure();
    }
  }

  /**
   * Existing S1/S2/S3 API — preserved. Delegates to the single-transaction S4 loader
   * so permission semantics stay identical without a second DB transaction.
   */
  async resolveEffectivePermissionKeys(
    input: ResolveCustomerPermissionsInput,
  ): Promise<string[]> {
    const { permissions } = await this.resolveAssignedRolesAndEffectivePermissions(input);
    return permissions;
  }

  private assertInputs(input: ResolveCustomerPermissionsInput): {
    tenant: TrustedTenantContext;
    userId: string;
  } {
    if (!input || !input.tenant) {
      throw CustomerPermissionResolutionErrors.missingTenant();
    }

    try {
      assertTrustedTenantContext(input.tenant);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Untrusted tenant context';
      if (/Untrusted tenant context source/i.test(msg)) {
        throw CustomerPermissionResolutionErrors.untrustedTenant(msg);
      }
      if (/organizationId must be a UUID/i.test(msg) || /organizationId is required/i.test(msg)) {
        throw CustomerPermissionResolutionErrors.invalidOrganization();
      }
      throw CustomerPermissionResolutionErrors.untrustedTenant(msg);
    }

    const userId = input.userId;
    if (userId == null || String(userId).trim() === '') {
      throw CustomerPermissionResolutionErrors.missingUser();
    }
    if (!USER_ID_UUID_RE.test(userId)) {
      throw CustomerPermissionResolutionErrors.invalidUser();
    }
    if (input.tenant.userId && input.tenant.userId !== userId) {
      throw CustomerPermissionResolutionErrors.userMismatch();
    }

    return { tenant: input.tenant, userId };
  }
}
