import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@dcmp/database';
import {
  PatchOrganizationBrandingSchema,
  PatchOrganizationCurrentSchema,
  type PatchOrganizationBrandingInput,
  type PatchOrganizationCurrentInput,
} from '@dcmp/validation-schemas';
import type {
  OrganizationBrandingView,
  OrganizationCurrentProfile,
} from '@dcmp/shared-types';
import {
  TenantTransactionService,
  type TrustedTenantContext,
  assertTrustedTenantContext,
} from '../../database';
import { AuthAuditService } from '../auth/audit/auth-audit.service';
import { OrganizationsErrors, OrganizationsHttpException } from './organizations.errors';

const BRANDING_SETTINGS_KEY = 'branding';

const BRANDING_ALLOWLIST = [
  'primaryColor',
  'secondaryColor',
  'accentColor',
  'logoUrl',
  'faviconUrl',
  'supportEmail',
] as const;

type BrandingKey = (typeof BRANDING_ALLOWLIST)[number];

type SettingsJson = Record<string, unknown>;

/**
 * P3-M1 — Customer organization profile and branding.
 * Tenant identity must come from trusted verified auth — never from client claims.
 */
@Injectable()
export class OrganizationsService {
  private readonly logger = new Logger(OrganizationsService.name);

  constructor(
    @Inject(TenantTransactionService) private readonly tenants: TenantTransactionService,
    @Inject(AuthAuditService) private readonly audit: AuthAuditService,
  ) {}

  async getCurrent(tenant: TrustedTenantContext): Promise<OrganizationCurrentProfile> {
    assertTrustedTenantContext(tenant);
    try {
      return await this.tenants.run(tenant, async (tx) => {
        const row = await tx.organizations.findFirst({
          where: { id: tenant.organizationId },
          select: {
            id: true,
            org_code: true,
            display_name: true,
            timezone: true,
            locale: true,
            status: true,
          },
        });
        if (!row) {
          throw OrganizationsErrors.notFound();
        }
        return this.mapProfile(row);
      });
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  async patchCurrent(
    tenant: TrustedTenantContext,
    body: unknown,
  ): Promise<OrganizationCurrentProfile> {
    assertTrustedTenantContext(tenant);
    const patch = this.parseCurrentPatch(body);

    try {
      const result = await this.tenants.run(tenant, async (tx) => {
        const existing = await tx.organizations.findFirst({
          where: { id: tenant.organizationId },
          select: { id: true },
        });
        if (!existing) {
          throw OrganizationsErrors.notFound();
        }

        const data: {
          display_name?: string;
          timezone?: string;
          locale?: string;
          updated_at: Date;
        } = { updated_at: new Date() };
        if (patch.displayName !== undefined) data.display_name = patch.displayName;
        if (patch.timezone !== undefined) data.timezone = patch.timezone;
        if (patch.locale !== undefined) data.locale = patch.locale;

        const row = await tx.organizations.update({
          where: { id: tenant.organizationId },
          data,
          select: {
            id: true,
            org_code: true,
            display_name: true,
            timezone: true,
            locale: true,
            status: true,
          },
        });
        return this.mapProfile(row);
      });

      this.safeAudit({
        category: 'ORG_PROFILE_UPDATE',
        organizationId: tenant.organizationId,
        actorId: tenant.userId,
        detail: `Updated organization profile fields: ${Object.keys(patch).sort().join(',')}`,
      });
      return result;
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  async getBranding(tenant: TrustedTenantContext): Promise<OrganizationBrandingView> {
    assertTrustedTenantContext(tenant);
    try {
      return await this.tenants.run(tenant, async (tx) => {
        const org = await tx.organizations.findFirst({
          where: { id: tenant.organizationId },
          select: { id: true, logo_url: true },
        });
        if (!org) {
          throw OrganizationsErrors.notFound();
        }
        const settingsRow = await tx.organization_settings.findFirst({
          where: { organization_id: tenant.organizationId },
          select: { settings: true },
        });
        return this.mapBranding(org.logo_url, settingsRow?.settings);
      });
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  async patchBranding(
    tenant: TrustedTenantContext,
    body: unknown,
  ): Promise<OrganizationBrandingView> {
    assertTrustedTenantContext(tenant);
    const patch = this.parseBrandingPatch(body);

    try {
      const result = await this.tenants.run(tenant, async (tx) => {
        const org = await tx.organizations.findFirst({
          where: { id: tenant.organizationId },
          select: { id: true, logo_url: true },
        });
        if (!org) {
          throw OrganizationsErrors.notFound();
        }

        if (patch.logoUrl !== undefined) {
          await tx.organizations.update({
            where: { id: tenant.organizationId },
            data: { logo_url: patch.logoUrl, updated_at: new Date() },
          });
        }

        const settingsPatchKeys = BRANDING_ALLOWLIST.filter(
          (k) => k !== 'logoUrl' && patch[k] !== undefined,
        ) as BrandingKey[];

        let settingsJson: SettingsJson = {};
        const existingSettings = await tx.organization_settings.findFirst({
          where: { organization_id: tenant.organizationId },
          select: { id: true, settings: true },
        });
        if (existingSettings?.settings && typeof existingSettings.settings === 'object') {
          settingsJson = { ...(existingSettings.settings as SettingsJson) };
        }

        const priorBranding =
          settingsJson[BRANDING_SETTINGS_KEY] &&
          typeof settingsJson[BRANDING_SETTINGS_KEY] === 'object' &&
          !Array.isArray(settingsJson[BRANDING_SETTINGS_KEY])
            ? { ...(settingsJson[BRANDING_SETTINGS_KEY] as Record<string, unknown>) }
            : {};

        for (const key of settingsPatchKeys) {
          priorBranding[key] = patch[key];
        }
        // Never store logoUrl inside settings JSON — canonical column is organizations.logo_url.
        delete priorBranding.logoUrl;
        settingsJson[BRANDING_SETTINGS_KEY] = priorBranding;

        const settingsValue = settingsJson as Prisma.InputJsonValue;
        if (existingSettings) {
          await tx.organization_settings.update({
            where: { organization_id: tenant.organizationId },
            data: { settings: settingsValue, updated_at: new Date() },
          });
        } else if (settingsPatchKeys.length > 0 || Object.keys(priorBranding).length > 0) {
          await tx.organization_settings.create({
            data: {
              organization_id: tenant.organizationId,
              settings: settingsValue,
            },
          });
        }
        // logo-only updates do not require an organization_settings row.

        const logo =
          patch.logoUrl !== undefined
            ? patch.logoUrl
            : (
                await tx.organizations.findFirst({
                  where: { id: tenant.organizationId },
                  select: { logo_url: true },
                })
              )?.logo_url;

        const refreshed = await tx.organization_settings.findFirst({
          where: { organization_id: tenant.organizationId },
          select: { settings: true },
        });
        return this.mapBranding(logo ?? null, refreshed?.settings);
      });

      this.safeAudit({
        category: 'ORG_BRANDING_UPDATE',
        organizationId: tenant.organizationId,
        actorId: tenant.userId,
        detail: `Updated organization branding fields: ${Object.keys(patch).sort().join(',')}`,
      });
      return result;
    } catch (err) {
      this.rethrowServiceError(err);
    }
  }

  private parseCurrentPatch(body: unknown): PatchOrganizationCurrentInput {
    const parsed = PatchOrganizationCurrentSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw OrganizationsErrors.validation(
        'Invalid organization profile update',
        parsed.error.issues.map((i) => ({
          field: i.path.join('.') || undefined,
          issue: i.message,
        })),
      );
    }
    return parsed.data;
  }

  private parseBrandingPatch(body: unknown): PatchOrganizationBrandingInput {
    const parsed = PatchOrganizationBrandingSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw OrganizationsErrors.validation(
        'Invalid organization branding update',
        parsed.error.issues.map((i) => ({
          field: i.path.join('.') || undefined,
          issue: i.message,
        })),
      );
    }
    return parsed.data;
  }

  private mapProfile(row: {
    id: string;
    org_code: string;
    display_name: string;
    timezone: string;
    locale: string;
    status: string;
  }): OrganizationCurrentProfile {
    return {
      id: row.id,
      orgCode: row.org_code,
      displayName: row.display_name,
      timezone: row.timezone,
      locale: row.locale,
      status: row.status,
    };
  }

  private mapBranding(
    logoUrl: string | null | undefined,
    settings: unknown,
  ): OrganizationBrandingView {
    const fromSettings = this.readBrandingSettings(settings);
    return {
      primaryColor: asNullableString(fromSettings.primaryColor),
      secondaryColor: asNullableString(fromSettings.secondaryColor),
      accentColor: asNullableString(fromSettings.accentColor),
      logoUrl: logoUrl ?? asNullableString(fromSettings.logoUrl),
      faviconUrl: asNullableString(fromSettings.faviconUrl),
      supportEmail: asNullableString(fromSettings.supportEmail),
    };
  }

  private readBrandingSettings(settings: unknown): Record<string, unknown> {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      return {};
    }
    const root = settings as SettingsJson;
    const branding = root[BRANDING_SETTINGS_KEY];
    if (!branding || typeof branding !== 'object' || Array.isArray(branding)) {
      return {};
    }
    const out: Record<string, unknown> = {};
    for (const key of BRANDING_ALLOWLIST) {
      if (key in (branding as Record<string, unknown>)) {
        out[key] = (branding as Record<string, unknown>)[key];
      }
    }
    return out;
  }

  private safeAudit(event: {
    category: 'ORG_PROFILE_UPDATE' | 'ORG_BRANDING_UPDATE';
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
          event: 'organizations_audit_sink_failed',
          detail: err instanceof Error ? err.message : 'unknown',
        }),
      );
    }
  }

  private rethrowServiceError(err: unknown): never {
    if (err instanceof OrganizationsHttpException) {
      throw err;
    }
    this.logger.error(
      JSON.stringify({
        event: 'organizations_service_failure',
        detail: err instanceof Error ? err.message : 'unknown',
      }),
    );
    throw OrganizationsErrors.databaseFailure();
  }
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}
