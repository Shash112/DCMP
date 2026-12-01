/**
 * C2.2-S5-B platform metadata validation unit tests — no PostgreSQL.
 * Run: node --import tsx --test src/modules/platform-admin/__tests__/platform-permission-metadata.validation.unit.spec.ts
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Reflector } from '@nestjs/core';
import { PermissionKey } from '@dcmp/shared-types';
import {
  assertValidRequirePlatformPermissionsMetadata,
  PlatformPermissionMetadataValidationError,
} from '../platform-permission-metadata.validation';
import { RequirePlatformPermissions } from '../decorators/require-platform-permissions.decorator';
import { REQUIRE_PLATFORM_PERMISSIONS_KEY } from '../platform-permission-metadata.types';
import { REQUIRE_PERMISSIONS_KEY } from '../../../common/authorization/permission-metadata.types';
import { evaluatePermissionRequirement } from '../../../common/authorization/permission-metadata.validation';

describe('platform permission metadata validation (unit)', () => {
  it('accepts valid platform key with allOf', () => {
    const meta = assertValidRequirePlatformPermissionsMetadata({
      mode: 'allOf',
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    });
    assert.equal(meta.mode, 'allOf');
    assert.deepEqual(meta.permissions, [PermissionKey.PLATFORM_DASHBOARD_READ]);
  });

  it('accepts valid anyOf metadata', () => {
    const meta = assertValidRequirePlatformPermissionsMetadata({
      mode: 'anyOf',
      permissions: [
        PermissionKey.PLATFORM_DASHBOARD_READ,
        PermissionKey.PLATFORM_AUDIT_READ,
      ],
    });
    assert.equal(meta.mode, 'anyOf');
    assert.equal(meta.permissions.length, 2);
  });

  it('rejects missing mode', () => {
    assert.throws(
      () =>
        assertValidRequirePlatformPermissionsMetadata({
          permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
        }),
      (err: unknown) =>
        err instanceof PlatformPermissionMetadataValidationError &&
        err.code === 'MISSING_MODE',
    );
  });

  it('rejects unknown mode', () => {
    assert.throws(
      () =>
        assertValidRequirePlatformPermissionsMetadata({
          mode: 'xor',
          permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
        }),
      (err: unknown) =>
        err instanceof PlatformPermissionMetadataValidationError &&
        err.code === 'UNKNOWN_MODE',
    );
  });

  it('rejects empty permissions', () => {
    assert.throws(
      () =>
        assertValidRequirePlatformPermissionsMetadata({
          mode: 'allOf',
          permissions: [],
        }),
      (err: unknown) =>
        err instanceof PlatformPermissionMetadataValidationError &&
        err.code === 'EMPTY_PERMISSIONS',
    );
  });

  it('rejects duplicate permissions', () => {
    assert.throws(
      () =>
        assertValidRequirePlatformPermissionsMetadata({
          mode: 'allOf',
          permissions: [
            PermissionKey.PLATFORM_DASHBOARD_READ,
            PermissionKey.PLATFORM_DASHBOARD_READ,
          ],
        }),
      (err: unknown) =>
        err instanceof PlatformPermissionMetadataValidationError &&
        err.code === 'DUPLICATE_PERMISSION',
    );
  });

  it('rejects customer.* keys', () => {
    assert.throws(
      () =>
        assertValidRequirePlatformPermissionsMetadata({
          mode: 'allOf',
          permissions: [PermissionKey.CUSTOMER_ROLES_READ],
        }),
      (err: unknown) =>
        err instanceof PlatformPermissionMetadataValidationError &&
        err.code === 'CUSTOMER_PERMISSION',
    );
  });

  it('rejects unknown / non-platform keys', () => {
    assert.throws(
      () =>
        assertValidRequirePlatformPermissionsMetadata({
          mode: 'allOf',
          permissions: ['platform.not.a.real.key'],
        }),
      (err: unknown) =>
        err instanceof PlatformPermissionMetadataValidationError &&
        err.code === 'UNKNOWN_PERMISSION',
    );
  });

  it('reuses evaluatePermissionRequirement for allOf / anyOf', () => {
    const effective = [
      PermissionKey.PLATFORM_DASHBOARD_READ,
      PermissionKey.PLATFORM_ORGANIZATIONS_READ,
    ];
    assert.equal(
      evaluatePermissionRequirement(
        'allOf',
        [PermissionKey.PLATFORM_DASHBOARD_READ, PermissionKey.PLATFORM_ORGANIZATIONS_READ],
        effective,
      ),
      true,
    );
    assert.equal(
      evaluatePermissionRequirement(
        'allOf',
        [PermissionKey.PLATFORM_DASHBOARD_READ, PermissionKey.PLATFORM_AUDIT_READ],
        effective,
      ),
      false,
    );
    assert.equal(
      evaluatePermissionRequirement(
        'anyOf',
        [PermissionKey.PLATFORM_AUDIT_READ, PermissionKey.PLATFORM_DASHBOARD_READ],
        effective,
      ),
      true,
    );
  });
});

describe('RequirePlatformPermissions decorator (unit)', () => {
  it('stores validated metadata on a separate key from customer RequirePermissions', () => {
    class Probe {
      @RequirePlatformPermissions({
        mode: 'allOf',
        permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
      })
      handler(): void {
        /* noop */
      }
    }
    const meta = Reflect.getMetadata(
      REQUIRE_PLATFORM_PERMISSIONS_KEY,
      Probe.prototype.handler,
    );
    assert.deepEqual(meta, {
      mode: 'allOf',
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    });
    assert.equal(
      Reflect.getMetadata(REQUIRE_PERMISSIONS_KEY, Probe.prototype.handler),
      undefined,
    );
  });

  it('throws on invalid metadata at decoration time', () => {
    assert.throws(() => {
      class Bad {
        @RequirePlatformPermissions({ mode: 'allOf', permissions: [] } as never)
        handler(): void {
          /* noop */
        }
      }
      void Bad;
    }, PlatformPermissionMetadataValidationError);
  });

  it('handler metadata overrides controller metadata via Reflector getAllAndOverride', () => {
    @RequirePlatformPermissions({
      mode: 'allOf',
      permissions: [PermissionKey.PLATFORM_AUDIT_READ],
    })
    class ProbeController {
      @RequirePlatformPermissions({
        mode: 'anyOf',
        permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
      })
      handler(): void {
        /* noop */
      }
    }

    const reflector = new Reflector();
    const meta = reflector.getAllAndOverride(REQUIRE_PLATFORM_PERMISSIONS_KEY, [
      ProbeController.prototype.handler,
      ProbeController,
    ]);
    assert.deepEqual(meta, {
      mode: 'anyOf',
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    });
  });
});
