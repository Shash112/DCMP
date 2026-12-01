import { CanActivate, ExecutionContext, Inject, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { HTTP_HEADERS } from '@dcmp/api-contracts';
import { AuthAuditService } from '../../auth/audit/auth-audit.service';
import { evaluatePermissionRequirement } from '../../../common/authorization/permission-metadata.validation';
import type { ExtendedRequest } from '../../../common/middleware/request-id.middleware';
import type { TenantRequest } from '../../../common/middleware/tenant.middleware';
import { assertVerifiedPlatformAuth } from '../assert-verified-platform-auth';
import { PlatformPermissionResolutionService } from '../platform-permission-resolution.service';
import { PlatformPermissionResolutionException } from '../platform-permission-resolution.errors';
import {
  EFFECTIVE_PLATFORM_PERMISSIONS_REQ_KEY,
  REQUIRE_PLATFORM_PERMISSIONS_KEY,
  type RequirePlatformPermissionsMetadata,
  type RequestWithPlatformAuth,
  type VerifiedPlatformAuthContext,
} from '../platform-permission-metadata.types';
import {
  assertValidRequirePlatformPermissionsMetadata,
  PlatformPermissionMetadataValidationError,
} from '../platform-permission-metadata.validation';
import { PlatformPermissionsGuardErrors } from '../platform-permissions.errors';

type GuardRequest = TenantRequest &
  RequestWithPlatformAuth &
  Partial<ExtendedRequest> &
  Record<string, unknown>;

/**
 * C2.2-S5-B — Platform PermissionsGuard.
 *
 * Opt-in via `@UseGuards(PlatformPermissionsGuard)`.
 * Not registered as APP_GUARD. Never derives principal from customer verifiedAuth.
 * Resolves effective keys only via S5-A PlatformPermissionResolutionService.
 * Records AUTHZ_DENIAL with principalKind: 'platform' (audit write fail-open).
 */
@Injectable()
export class PlatformPermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PlatformPermissionsGuard.name);

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(PlatformPermissionResolutionService)
    private readonly resolver: PlatformPermissionResolutionService,
    @Inject(AuthAuditService) private readonly audit: AuthAuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<GuardRequest>();

    const principal = assertVerifiedPlatformAuth(req.verifiedPlatformAuth);

    const rawMeta = this.reflector.getAllAndOverride(REQUIRE_PLATFORM_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (rawMeta == null) {
      this.safeRecordAuthzDenial(req, principal, {
        reason: 'MISSING_METADATA',
        required: null,
      });
      throw PlatformPermissionsGuardErrors.missingMetadata();
    }

    let meta: RequirePlatformPermissionsMetadata;
    try {
      meta = assertValidRequirePlatformPermissionsMetadata(rawMeta);
    } catch (err) {
      if (err instanceof PlatformPermissionMetadataValidationError) {
        this.safeRecordAuthzDenial(req, principal, {
          reason: 'INVALID_METADATA',
          required: null,
          detailMessage: err.message,
        });
        throw PlatformPermissionsGuardErrors.invalidMetadata(err.message);
      }
      throw err;
    }

    // Request-local reuse only (same HTTP request). No cross-request cache.
    let effective = req[EFFECTIVE_PLATFORM_PERMISSIONS_REQ_KEY];
    if (!effective) {
      try {
        const resolved = await this.resolver.resolveEffectivePlatformPermissions({
          adminId: principal.adminId,
        });
        effective = resolved.permissions;
      } catch (err) {
        if (err instanceof PlatformPermissionResolutionException) {
          throw err;
        }
        this.logger.error(
          JSON.stringify({
            event: 'platform_permissions_guard_resolver_failure',
            adminId: principal.adminId,
            failure: 'unexpected',
          }),
        );
        throw err;
      }
      req[EFFECTIVE_PLATFORM_PERMISSIONS_REQ_KEY] = effective;
    }

    // Intentionally ignore customer verifiedAuth, JWT claims, tenant headers, org ids.
    const allowed = evaluatePermissionRequirement(meta.mode, meta.permissions, effective);
    if (!allowed) {
      this.safeRecordAuthzDenial(req, principal, {
        reason: 'PERMISSION_DENIED',
        required: meta,
      });
      throw PlatformPermissionsGuardErrors.permissionDenied();
    }
    return true;
  }

  /**
   * Record AUTHZ_DENIAL without ever converting a denial into allow.
   * Never logs tokens, secrets, or full effective permission dumps.
   */
  private safeRecordAuthzDenial(
    req: GuardRequest,
    principal: VerifiedPlatformAuthContext | null,
    input: {
      reason: string;
      required: RequirePlatformPermissionsMetadata | null;
      detailMessage?: string;
    },
  ): void {
    try {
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
        actorId: principal?.adminId,
        detail: JSON.stringify({
          outcome: 'denied',
          principalKind: 'platform',
          reason: input.reason,
          adminId: principal?.adminId,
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
          event: 'platform_permissions_guard_authz_denial_audit_failed',
          failure: err instanceof Error ? err.message : 'unknown',
        }),
      );
    }
  }
}
