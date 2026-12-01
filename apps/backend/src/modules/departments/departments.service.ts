import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@dcmp/database';
import {
  CreateDepartmentSchema,
  ListOrgStructureQuerySchema,
  PatchDepartmentSchema,
  type CreateDepartmentInput,
  type ListOrgStructureQuery,
  type PatchDepartmentInput,
} from '@dcmp/validation-schemas';
import type {
  DepartmentListResponse,
  DepartmentView,
  SoftDeleteAck,
} from '@dcmp/shared-types';
import {
  TenantTransactionService,
  type TrustedTenantContext,
  assertTrustedTenantContext,
} from '../../database';
import { AuthAuditService } from '../auth/audit/auth-audit.service';
import { DepartmentsErrors, DepartmentsHttpException } from './departments.errors';

type DepartmentRow = {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  parent_id: string | null;
  created_at: Date;
};

type Tx = {
  departments: {
    findMany: (args: unknown) => Promise<DepartmentRow[]>;
    findFirst: (args: unknown) => Promise<DepartmentRow | null>;
    count: (args: unknown) => Promise<number>;
    create: (args: unknown) => Promise<DepartmentRow>;
    update: (args: unknown) => Promise<DepartmentRow>;
  };
  teams: {
    count: (args: unknown) => Promise<number>;
  };
};

const SORT_COLUMN: Record<
  ListOrgStructureQuery['sortBy'],
  'code' | 'name' | 'created_at'
> = {
  code: 'code',
  name: 'name',
  createdAt: 'created_at',
};

/**
 * P3-M2.2 — Departments CRUD with optional same-org parent and soft-delete guards.
 * Tenant identity must come from trusted verified auth — never from client claims.
 */
@Injectable()
export class DepartmentsService {
  private readonly logger = new Logger(DepartmentsService.name);

  constructor(
    @Inject(TenantTransactionService) private readonly tenants: TenantTransactionService,
    @Inject(AuthAuditService) private readonly audit: AuthAuditService,
  ) {}

  async list(
    tenant: TrustedTenantContext,
    query: unknown,
  ): Promise<DepartmentListResponse> {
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
          tx.departments.findMany({
            where,
            orderBy: [{ [sortField]: parsed.sortOrder }, { id: 'asc' }],
            skip: (parsed.page - 1) * parsed.pageSize,
            take: parsed.pageSize,
            select: {
              id: true,
              organization_id: true,
              code: true,
              name: true,
              parent_id: true,
              created_at: true,
            },
          }),
          tx.departments.count({ where }),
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

  async create(tenant: TrustedTenantContext, body: unknown): Promise<DepartmentView> {
    assertTrustedTenantContext(tenant);
    const input = this.parseCreate(body);

    try {
      const result = await this.tenants.run(tenant, async (tx) => {
        const parentId =
          input.parentId === undefined ? null : input.parentId;
        if (parentId !== null) {
          await this.assertValidParent(tx as unknown as Tx, tenant.organizationId, parentId);
        }

        const row = await tx.departments.create({
          data: {
            organization_id: tenant.organizationId,
            code: input.code,
            name: input.name,
            parent_id: parentId,
          },
          select: {
            id: true,
            organization_id: true,
            code: true,
            name: true,
            parent_id: true,
            created_at: true,
          },
        });
        return this.mapView(row);
      });

      this.safeAudit({
        category: 'DEPARTMENT_CREATE',
        organizationId: tenant.organizationId,
        actorId: tenant.userId,
        detail: `Created department code=${input.code}`,
      });
      return result;
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  async getById(
    tenant: TrustedTenantContext,
    departmentId: string,
  ): Promise<DepartmentView> {
    assertTrustedTenantContext(tenant);
    this.assertUuid(departmentId, 'departmentId');

    try {
      return await this.tenants.run(tenant, async (tx) => {
        const row = await this.findActive(
          tx as unknown as Tx,
          tenant.organizationId,
          departmentId,
        );
        if (!row) {
          throw DepartmentsErrors.notFound();
        }
        return this.mapView(row);
      });
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  async patch(
    tenant: TrustedTenantContext,
    departmentId: string,
    body: unknown,
  ): Promise<DepartmentView> {
    assertTrustedTenantContext(tenant);
    this.assertUuid(departmentId, 'departmentId');
    const patch = this.parsePatch(body);

    try {
      const result = await this.tenants.run(tenant, async (tx) => {
        const existing = await this.findActive(
          tx as unknown as Tx,
          tenant.organizationId,
          departmentId,
        );
        if (!existing) {
          throw DepartmentsErrors.notFound();
        }

        if (patch.parentId !== undefined) {
          if (patch.parentId === null) {
            // clear parent — allowed
          } else {
            await this.assertValidParent(
              tx as unknown as Tx,
              tenant.organizationId,
              patch.parentId,
              departmentId,
            );
          }
        }

        const data: {
          code?: string;
          name?: string;
          parent_id?: string | null;
        } = {};
        if (patch.code !== undefined) data.code = patch.code;
        if (patch.name !== undefined) data.name = patch.name;
        if (patch.parentId !== undefined) data.parent_id = patch.parentId;

        const row = await tx.departments.update({
          where: { id: departmentId },
          data,
          select: {
            id: true,
            organization_id: true,
            code: true,
            name: true,
            parent_id: true,
            created_at: true,
          },
        });
        return this.mapView(row);
      });

      this.safeAudit({
        category: 'DEPARTMENT_UPDATE',
        organizationId: tenant.organizationId,
        actorId: tenant.userId,
        detail: `Updated department id=${departmentId} fields=${Object.keys(patch).sort().join(',')}`,
      });
      return result;
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  async softDelete(
    tenant: TrustedTenantContext,
    departmentId: string,
  ): Promise<SoftDeleteAck> {
    assertTrustedTenantContext(tenant);
    this.assertUuid(departmentId, 'departmentId');

    try {
      const result = await this.tenants.run(tenant, async (tx) => {
        const existing = await this.findActive(
          tx as unknown as Tx,
          tenant.organizationId,
          departmentId,
        );
        if (!existing) {
          throw DepartmentsErrors.notFound();
        }

        await this.assertNoDeleteDependencies(
          tx as unknown as Tx,
          tenant.organizationId,
          departmentId,
        );

        const deletedAt = new Date();
        await tx.departments.update({
          where: { id: departmentId },
          data: { deleted_at: deletedAt },
        });
        return {
          id: departmentId,
          deletedAt: deletedAt.toISOString(),
        };
      });

      this.safeAudit({
        category: 'DEPARTMENT_DELETE',
        organizationId: tenant.organizationId,
        actorId: tenant.userId,
        detail: `Soft-deleted department id=${departmentId}`,
      });
      return result;
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  /**
   * Parent must be active and same-organization.
   * Missing / soft-deleted / cross-tenant → 400 (no cross-tenant oracle).
   * When `forDepartmentId` is set: reject self-parent and ancestor cycles.
   */
  private async assertValidParent(
    tx: Tx,
    organizationId: string,
    parentId: string,
    forDepartmentId?: string,
  ): Promise<void> {
    if (forDepartmentId && parentId === forDepartmentId) {
      throw DepartmentsErrors.validation(
        'A department cannot be its own parent',
        [{ field: 'parentId', issue: 'Self-parent is not allowed' }],
      );
    }

    const parent = await this.findActive(tx, organizationId, parentId);
    if (!parent) {
      throw DepartmentsErrors.validation(
        'Parent department must be an active department in the authenticated organization',
        [{ field: 'parentId', issue: 'Invalid or inaccessible parent department' }],
      );
    }

    if (!forDepartmentId) {
      return;
    }

    // Walk ancestors of the proposed parent; if we reach forDepartmentId, cycle.
    let current: string | null = parentId;
    const seen = new Set<string>();
    while (current) {
      if (current === forDepartmentId) {
        throw DepartmentsErrors.validation(
          'Parent relationship would create a cycle',
          [{ field: 'parentId', issue: 'Cycle detected' }],
        );
      }
      if (seen.has(current)) {
        break;
      }
      seen.add(current);
      const node = await tx.departments.findFirst({
        where: {
          id: current,
          organization_id: organizationId,
          deleted_at: null,
        },
        select: {
          id: true,
          organization_id: true,
          code: true,
          name: true,
          parent_id: true,
          created_at: true,
        },
      });
      current = node?.parent_id ?? null;
    }
  }

  /** D-P3-M2-08 — reject soft-delete when active children or referencing teams exist. */
  private async assertNoDeleteDependencies(
    tx: Tx,
    organizationId: string,
    departmentId: string,
  ): Promise<void> {
    const activeChildren = await tx.departments.count({
      where: {
        organization_id: organizationId,
        parent_id: departmentId,
        deleted_at: null,
      },
    });
    if (activeChildren > 0) {
      throw DepartmentsErrors.hasDependencies(
        `Cannot delete department: ${activeChildren} active child department(s) exist`,
      );
    }

    // Any team row still referencing this department (including soft-deleted teams).
    const teamRefs = await tx.teams.count({
      where: {
        organization_id: organizationId,
        department_id: departmentId,
      },
    });
    if (teamRefs > 0) {
      throw DepartmentsErrors.hasDependencies(
        `Cannot delete department: ${teamRefs} team(s) still reference this department`,
      );
    }
  }

  private async findActive(
    tx: Tx,
    organizationId: string,
    departmentId: string,
  ): Promise<DepartmentRow | null> {
    return tx.departments.findFirst({
      where: {
        id: departmentId,
        organization_id: organizationId,
        deleted_at: null,
      },
      select: {
        id: true,
        organization_id: true,
        code: true,
        name: true,
        parent_id: true,
        created_at: true,
      },
    });
  }

  private parseListQuery(query: unknown): ListOrgStructureQuery {
    const parsed = ListOrgStructureQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw DepartmentsErrors.validation(
        'Invalid departments list query',
        parsed.error.issues.map((i) => ({
          field: i.path.join('.') || undefined,
          issue: i.message,
        })),
      );
    }
    return parsed.data;
  }

  private parseCreate(body: unknown): CreateDepartmentInput {
    const parsed = CreateDepartmentSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw DepartmentsErrors.validation(
        'Invalid department create payload',
        parsed.error.issues.map((i) => ({
          field: i.path.join('.') || undefined,
          issue: i.message,
        })),
      );
    }
    return parsed.data;
  }

  private parsePatch(body: unknown): PatchDepartmentInput {
    const parsed = PatchDepartmentSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw DepartmentsErrors.validation(
        'Invalid department update payload',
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
      throw DepartmentsErrors.validation(`Invalid ${field}`, [
        { field, issue: 'Must be a UUID' },
      ]);
    }
  }

  private mapView(row: DepartmentRow): DepartmentView {
    return {
      id: row.id,
      organizationId: row.organization_id,
      code: row.code,
      name: row.name,
      parentId: row.parent_id,
      createdAt: row.created_at.toISOString(),
    };
  }

  private safeAudit(event: {
    category: 'DEPARTMENT_CREATE' | 'DEPARTMENT_UPDATE' | 'DEPARTMENT_DELETE';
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
          event: 'departments_audit_sink_failed',
          detail: err instanceof Error ? err.message : 'unknown',
        }),
      );
    }
  }

  private rethrowServiceError(err: unknown): never {
    if (err instanceof DepartmentsHttpException) {
      throw err;
    }
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      throw DepartmentsErrors.conflict();
    }
    this.logger.error(
      JSON.stringify({
        event: 'departments_service_failure',
        detail: err instanceof Error ? err.message : 'unknown',
      }),
    );
    throw DepartmentsErrors.databaseFailure();
  }
}
