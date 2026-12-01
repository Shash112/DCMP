import { CanActivate, ExecutionContext, Inject, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { HTTP_HEADERS } from '@dcmp/api-contracts';
import { AuthErrors } from '../../modules/auth/errors/auth.errors';
import { AuthAuditService } from '../../modules/auth/audit/auth-audit.service';
import { CustomerPermissionResolutionService } from '../../modules/roles/customer-permission-resolution.service';
import { CustomerPermissionResolutionException } from '../../modules/roles/customer-permission-resolution.errors';
import { trustedTenantFromVerifiedAuth } from '../../database/tenant-context/trusted-tenant-from-auth';
import type { TenantRequest } from '../middleware/tenant.middleware';
import type { ExtendedRequest } from '../middleware/request-id.middleware';
import {
  EFFECTIVE_CUSTOMER_PERMISSIONS_REQ_KEY,
  REQUIRE_PERMISSIONS_KEY,
  type RequirePermissionsMetadata,
  type TenantRequestWithEffectivePermissions,
} from '../authorization/permission-metadata.types';
import {
  assertValidRequirePermissionsMetadata,
  evaluatePermissionRequirement,
  PermissionMetadataValidationError,
} from '../authorization/permission-metadata.validation';
import { PermissionsGuardErrors } from '../authorization/permissions.errors';

type GuardRequest = TenantRequest &
  TenantRequestWithEffectivePermissions &
  Partial<ExtendedRequest>;

/**
 * C2.2-S2/S3 — Customer PermissionsGuard.
 *
 * Opt-in via `@UseGuards(DpopBoundAuthGuard, PermissionsGuard)`.
 * Not registered as APP_GUARD. Does not trust JWT roles/permissions.
 * Resolves effective keys only via S1 CustomerPermissionResolutionService.
 * C2.2-S3: records AUTHZ_DENIAL via AuthAuditService (fail-open for audit write).
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(CustomerPermissionResolutionService)
    private readonly resolver: CustomerPermissionResolutionService,
    @Inject(AuthAuditService) private readonly audit: AuthAuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<GuardRequest>();

    if (!req.verifiedAuth) {
      throw AuthErrors.unauthenticated('Authentication required before authorization');
    }
    if (!req.verifiedAuth.userId || !req.verifiedAuth.organizationId) {
      throw AuthErrors.unauthenticated('Verified authentication context is incomplete');
    }

    let tenant;
    try {
      tenant = trustedTenantFromVerifiedAuth(req.verifiedAuth, {
        tenantClaim: req.tenantClaim,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Trusted tenant context failed';
      this.logger.warn(
        JSON.stringify({
          event: 'permissions_guard_tenant_rejected',
          detail: message,
        }),
      );
      this.safeRecordAuthzDenial(req, {
        reason: 'TENANT_MISMATCH',
        required: null,
      });
      throw AuthErrors.tenantMismatch();
    }

    const rawMeta = this.reflector.getAllAndOverride(REQUIRE_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (rawMeta == null) {
      this.safeRecordAuthzDenial(req, {
        reason: 'MISSING_METADATA',
        required: null,
      });
      throw PermissionsGuardErrors.missingMetadata();
    }

    let meta: RequirePermissionsMetadata;
    try {
      meta = assertValidRequirePermissionsMetadata(rawMeta);
    } catch (err) {
      if (err instanceof PermissionMetadataValidationError) {
        this.safeRecordAuthzDenial(req, {
          reason: 'INVALID_METADATA',
          required: null,
          detailMessage: err.message,
        });
        throw PermissionsGuardErrors.invalidMetadata(err.message);
      }
      throw err;
    }

    const userId = req.verifiedAuth.userId;

    // Request-local reuse only (same HTTP request). No cross-request cache.
    let effective = req[EFFECTIVE_CUSTOMER_PERMISSIONS_REQ_KEY];
    if (!effective) {
      try {
        effective = await this.resolver.resolveEffectivePermissionKeys({
          tenant,
          userId,
        });
      } catch (err) {
        if (err instanceof CustomerPermissionResolutionException) {
          throw err;
        }
        this.logger.error(
          JSON.stringify({
            event: 'permissions_guard_resolver_failure',
            organizationId: tenant.organizationId,
            userId,
            failure: 'unexpected',
          }),
        );
        throw err;
      }
      req[EFFECTIVE_CUSTOMER_PERMISSIONS_REQ_KEY] = effective;
    }

    // Intentionally ignore any JWT / client permission or role claims on the request.
    const allowed = evaluatePermissionRequirement(meta.mode, meta.permissions, effective);
    if (!allowed) {
      this.safeRecordAuthzDenial(req, {
        reason: 'PERMISSION_DENIED',
        required: meta,
      });
      throw PermissionsGuardErrors.permissionDenied();
    }
    return true;
  }

  /**
   * Record AUTHZ_DENIAL without ever converting a denial into allow.
   * Never logs tokens, secrets, or full effective permission dumps.
   */
  private safeRecordAuthzDenial(
    req: GuardRequest,
    input: {
      reason: string;
      required: RequirePermissionsMetadata | null;
      detailMessage?: string;
    },
  ): void {
    try {
      const verified = req.verifiedAuth;
      if (!verified?.userId || !verified.organizationId) {
        return;
      }

      const headerRequestId = req.headers?.[HTTP_HEADERS.REQUEST_ID];
      const requestId =
        req.requestId ||
        (Array.isArray(headerRequestId) ? headerRequestId[0] : headerRequestId) ||
        undefined;

      const method = typeof req.method === 'string' ? req.method : undefined;
      const path =
        typeof req.originalUrl === 'string'
          ? req.originalUrl
          : typeof req.url === 'string'
            ? req.url
            : undefined;

      this.audit.record({
        category: 'AUTHZ_DENIAL',
        severity: 'MEDIUM',
        organizationId: verified.organizationId,
        actorId: verified.userId,
        sessionId: verified.sessionId,
        detail: JSON.stringify({
          outcome: 'denied',
          reason: input.reason,
          route: method && path ? `${method} ${path}` : path || method || undefined,
          mode: input.required?.mode,
          permissions: input.required?.permissions,
          requestId,
          timestamp: new Date().toISOString(),
          ...(input.detailMessage ? { message: input.detailMessage } : {}),
        }),
      });
    } catch (err) {
      this.logger.warn(
        JSON.stringify({
          event: 'permissions_guard_authz_denial_audit_failed',
          failure: err instanceof Error ? err.message : 'unknown',
        }),
      );
    }
  }
}
