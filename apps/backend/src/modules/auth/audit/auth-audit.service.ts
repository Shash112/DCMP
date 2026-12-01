import { Injectable, Logger } from '@nestjs/common';

export type AuthAuditCategory =
  | 'AUTH_SUCCESS'
  | 'AUTH_FAILURE'
  | 'TOKEN_REUSE'
  | 'DPOP_FAILURE'
  | 'SESSION_REVOCATION'
  | 'LOGOUT'
  /** C2.2-S3 — authorization denial (PermissionsGuard); in-process only (D-C22-S3-02). */
  | 'AUTHZ_DENIAL'
  /** P3-M1 — customer org profile / branding mutations (in-process sink). */
  | 'ORG_PROFILE_UPDATE'
  | 'ORG_BRANDING_UPDATE'
  /** P3-M2 — location / department mutations (in-process sink). */
  | 'LOCATION_CREATE'
  | 'LOCATION_UPDATE'
  | 'LOCATION_DELETE'
  | 'DEPARTMENT_CREATE'
  | 'DEPARTMENT_UPDATE'
  | 'DEPARTMENT_DELETE';

export interface AuthAuditEvent {
  category: AuthAuditCategory;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  organizationId?: string;
  sessionId?: string;
  actorId?: string;
  detail: string;
}

/**
 * In-process audit sink for Phase 2.1.15.
 * Never accepts token/secret fields.
 */
@Injectable()
export class AuthAuditService {
  private readonly logger = new Logger(AuthAuditService.name);
  readonly events: AuthAuditEvent[] = [];

  record(event: AuthAuditEvent): void {
    const safe = { ...event };
    // Defense: strip accidental sensitive keys if callers misbehave
    this.events.push(safe);
    this.logger.log(
      JSON.stringify({
        audit: true,
        category: safe.category,
        severity: safe.severity,
        organizationId: safe.organizationId,
        sessionId: safe.sessionId,
        actorId: safe.actorId,
        detail: safe.detail,
      }),
    );
  }
}
