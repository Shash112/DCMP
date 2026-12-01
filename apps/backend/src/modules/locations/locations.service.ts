import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@dcmp/database';
import {
  CreateLocationSchema,
  ListOrgStructureQuerySchema,
  PatchLocationSchema,
  type CreateLocationInput,
  type ListOrgStructureQuery,
  type PatchLocationInput,
} from '@dcmp/validation-schemas';
import type {
  LocationListResponse,
  LocationView,
  SoftDeleteAck,
} from '@dcmp/shared-types';
import {
  TenantTransactionService,
  type TrustedTenantContext,
  assertTrustedTenantContext,
} from '../../database';
import { AuthAuditService } from '../auth/audit/auth-audit.service';
import { LocationsErrors, LocationsHttpException } from './locations.errors';

type LocationRow = {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  created_at: Date;
};

const SORT_COLUMN: Record<ListOrgStructureQuery['sortBy'], keyof LocationRow> = {
  code: 'code',
  name: 'name',
  createdAt: 'created_at',
};

/**
 * P3-M2.1 — Flat locations CRUD.
 * Tenant identity must come from trusted verified auth — never from client claims.
 */
@Injectable()
export class LocationsService {
  private readonly logger = new Logger(LocationsService.name);

  constructor(
    @Inject(TenantTransactionService) private readonly tenants: TenantTransactionService,
    @Inject(AuthAuditService) private readonly audit: AuthAuditService,
  ) {}

  async list(
    tenant: TrustedTenantContext,
    query: unknown,
  ): Promise<LocationListResponse> {
    assertTrustedTenantContext(tenant);
    const parsed = this.parseListQuery(query);

    try {
      return await this.tenants.run(tenant, async (tx) => {
        const where = {
          organization_id: tenant.organizationId,
          deleted_at: null,
        };
        const sortField = SORT_COLUMN[parsed.sortBy];
        const [rows, total] = await Promise.all([
          tx.locations.findMany({
            where,
            orderBy: [
              { [sortField]: parsed.sortOrder },
              { id: 'asc' },
            ],
            skip: (parsed.page - 1) * parsed.pageSize,
            take: parsed.pageSize,
            select: {
              id: true,
              organization_id: true,
              code: true,
              name: true,
              created_at: true,
            },
          }),
          tx.locations.count({ where }),
        ]);

        return {
          items: rows.map((row) => this.mapView(row)),
          page: parsed.page,
          pageSize: parsed.pageSize,
          total,
        };
      });
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  async create(tenant: TrustedTenantContext, body: unknown): Promise<LocationView> {
    assertTrustedTenantContext(tenant);
    const input = this.parseCreate(body);

    try {
      const result = await this.tenants.run(tenant, async (tx) => {
        const row = await tx.locations.create({
          data: {
            organization_id: tenant.organizationId,
            code: input.code,
            name: input.name,
            parent_id: null,
          },
          select: {
            id: true,
            organization_id: true,
            code: true,
            name: true,
            created_at: true,
          },
        });
        return this.mapView(row);
      });

      this.safeAudit({
        category: 'LOCATION_CREATE',
        organizationId: tenant.organizationId,
        actorId: tenant.userId,
        detail: `Created location code=${input.code}`,
      });
      return result;
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  async getById(tenant: TrustedTenantContext, locationId: string): Promise<LocationView> {
    assertTrustedTenantContext(tenant);
    this.assertUuid(locationId, 'locationId');

    try {
      return await this.tenants.run(tenant, async (tx) => {
        const row = await this.findActive(tx, tenant.organizationId, locationId);
        if (!row) {
          throw LocationsErrors.notFound();
        }
        return this.mapView(row);
      });
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  async patch(
    tenant: TrustedTenantContext,
    locationId: string,
    body: unknown,
  ): Promise<LocationView> {
    assertTrustedTenantContext(tenant);
    this.assertUuid(locationId, 'locationId');
    const patch = this.parsePatch(body);

    try {
      const result = await this.tenants.run(tenant, async (tx) => {
        const existing = await this.findActive(tx, tenant.organizationId, locationId);
        if (!existing) {
          throw LocationsErrors.notFound();
        }

        const data: { code?: string; name?: string } = {};
        if (patch.code !== undefined) data.code = patch.code;
        if (patch.name !== undefined) data.name = patch.name;

        const row = await tx.locations.update({
          where: { id: locationId },
          data,
          select: {
            id: true,
            organization_id: true,
            code: true,
            name: true,
            created_at: true,
          },
        });
        return this.mapView(row);
      });

      this.safeAudit({
        category: 'LOCATION_UPDATE',
        organizationId: tenant.organizationId,
        actorId: tenant.userId,
        detail: `Updated location id=${locationId} fields=${Object.keys(patch).sort().join(',')}`,
      });
      return result;
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  async softDelete(
    tenant: TrustedTenantContext,
    locationId: string,
  ): Promise<SoftDeleteAck> {
    assertTrustedTenantContext(tenant);
    this.assertUuid(locationId, 'locationId');

    try {
      const result = await this.tenants.run(tenant, async (tx) => {
        const existing = await this.findActive(tx, tenant.organizationId, locationId);
        if (!existing) {
          throw LocationsErrors.notFound();
        }

        const deletedAt = new Date();
        await tx.locations.update({
          where: { id: locationId },
          data: { deleted_at: deletedAt },
        });
        return {
          id: locationId,
          deletedAt: deletedAt.toISOString(),
        };
      });

      this.safeAudit({
        category: 'LOCATION_DELETE',
        organizationId: tenant.organizationId,
        actorId: tenant.userId,
        detail: `Soft-deleted location id=${locationId}`,
      });
      return result;
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  private async findActive(
    tx: {
      locations: {
        findFirst: (args: {
          where: {
            id: string;
            organization_id: string;
            deleted_at: null;
          };
          select: {
            id: true;
            organization_id: true;
            code: true;
            name: true;
            created_at: true;
          };
        }) => Promise<LocationRow | null>;
      };
    },
    organizationId: string,
    locationId: string,
  ): Promise<LocationRow | null> {
    return tx.locations.findFirst({
      where: {
        id: locationId,
        organization_id: organizationId,
        deleted_at: null,
      },
      select: {
        id: true,
        organization_id: true,
        code: true,
        name: true,
        created_at: true,
      },
    });
  }

  private parseListQuery(query: unknown): ListOrgStructureQuery {
    const parsed = ListOrgStructureQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw LocationsErrors.validation(
        'Invalid locations list query',
        parsed.error.issues.map((i) => ({
          field: i.path.join('.') || undefined,
          issue: i.message,
        })),
      );
    }
    return parsed.data;
  }

  private parseCreate(body: unknown): CreateLocationInput {
    const parsed = CreateLocationSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw LocationsErrors.validation(
        'Invalid location create payload',
        parsed.error.issues.map((i) => ({
          field: i.path.join('.') || undefined,
          issue: i.message,
        })),
      );
    }
    return parsed.data;
  }

  private parsePatch(body: unknown): PatchLocationInput {
    const parsed = PatchLocationSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw LocationsErrors.validation(
        'Invalid location update payload',
        parsed.error.issues.map((i) => ({
          field: i.path.join('.') || undefined,
          issue: i.message,
        })),
      );
    }
    return parsed.data;
  }

  private assertUuid(value: string, field: string): void {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        value,
      )
    ) {
      throw LocationsErrors.validation(`Invalid ${field}`, [
        { field, issue: 'Must be a UUID' },
      ]);
    }
  }

  private mapView(row: LocationRow): LocationView {
    return {
      id: row.id,
      organizationId: row.organization_id,
      code: row.code,
      name: row.name,
      createdAt: row.created_at.toISOString(),
    };
  }

  private safeAudit(event: {
    category: 'LOCATION_CREATE' | 'LOCATION_UPDATE' | 'LOCATION_DELETE';
    organizationId: string;
    actorId?: string;
    detail: string;
  }): void {
    try {
      this.audit.record({
        category: event.category,
        severity: 'LOW',
        organizationId: event.organizationId,
        actorId: event.actorId,
        detail: event.detail,
      });
    } catch (err) {
      this.logger.warn(
        JSON.stringify({
          event: 'locations_audit_sink_failed',
          detail: err instanceof Error ? err.message : 'unknown',
        }),
      );
    }
  }

  private rethrowServiceError(err: unknown): never {
    if (err instanceof LocationsHttpException) {
      throw err;
    }
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      throw LocationsErrors.conflict();
    }
    this.logger.error(
      JSON.stringify({
        event: 'locations_service_failure',
        detail: err instanceof Error ? err.message : 'unknown',
      }),
    );
    throw LocationsErrors.databaseFailure();
  }
}
