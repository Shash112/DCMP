import { Inject, Injectable } from '@nestjs/common';
import {
  TenantTransactionService,
  type TrustedTenantContext,
  assertTrustedTenantContext,
} from '../../database';
import type { RoleListItemDto } from './dto/role-list-item.dto';

/**
 * C2.2-S3 — Customer role listing (read-only).
 * Tenant identity must come from trusted verified auth — never from client claims.
 */
@Injectable()
export class RolesService {
  constructor(
    @Inject(TenantTransactionService) private readonly tenants: TenantTransactionService,
  ) {}

  async listRolesForTenant(tenant: TrustedTenantContext): Promise<RoleListItemDto[]> {
    assertTrustedTenantContext(tenant);

    return this.tenants.run(tenant, async (tx) => {
      const rows = await tx.roles.findMany({
        where: { organization_id: tenant.organizationId },
        select: {
          id: true,
          name: true,
          description: true,
        },
        orderBy: { name: 'asc' },
      });

      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description ?? null,
      }));
    });
  }
}
