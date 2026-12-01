/**
 * C2.2-S2 metadata validation unit tests — no PostgreSQL.
 * Run: node --import tsx --test src/common/authorization/__tests__/permission-metadata.validation.unit.spec.ts
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PermissionKey } from '@dcmp/shared-types';
import {
  assertValidRequirePermissionsMetadata,
  evaluatePermissionRequirement,
  PermissionMetadataValidationError,
} from '../permission-metadata.validation';
import { RequirePermissions } from '../../decorators/require-permissions.decorator';
import { REQUIRE_PERMISSIONS_KEY } from '../permission-metadata.types';
import { Public } from '../../decorators/public.decorator';
import { IS_PUBLIC_KEY } from '../permission-metadata.types';

describe('permission metadata validation (unit)', () => {
  it('accepts valid allOf metadata', () => {
    const meta = assertValidRequirePermissionsMetadata({
      mode: 'allOf',
      permissions: [PermissionKey.CUSTOMER_ROLES_READ],
    });
    assert.equal(meta.mode, 'allOf');
    assert.deepEqual(meta.permissions, [PermissionKey.CUSTOMER_ROLES_READ]);
  });

  it('accepts valid anyOf metadata', () => {
    const meta = assertValidRequirePermissionsMetadata({
      mode: 'anyOf',
      permissions: [PermissionKey.CUSTOMER_ROLES_READ, PermissionKey.CUSTOMER_AUDIT_READ],
    });
    assert.equal(meta.mode, 'anyOf');
    assert.equal(meta.permissions.length, 2);
  });

  it('rejects missing mode', () => {
    assert.throws(
      () =>
        assertValidRequirePermissionsMetadata({
          permissions: [PermissionKey.CUSTOMER_ROLES_READ],
        }),
      (err: unknown) =>
        err instanceof PermissionMetadataValidationError && err.code === 'MISSING_MODE',
    );
  });

  it('rejects unknown mode', () => {
    assert.throws(
      () =>
        assertValidRequirePermissionsMetadata({
          mode: 'xor',
          permissions: [PermissionKey.CUSTOMER_ROLES_READ],
        }),
      (err: unknown) =>
        err instanceof PermissionMetadataValidationError && err.code === 'UNKNOWN_MODE',
    );
  });

  it('rejects empty permissions', () => {
    assert.throws(
      () => assertValidRequirePermissionsMetadata({ mode: 'allOf', permissions: [] }),
      (err: unknown) =>
        err instanceof PermissionMetadataValidationError && err.code === 'EMPTY_PERMISSIONS',
    );
  });

  it('rejects duplicate permissions', () => {
    assert.throws(
      () =>
        assertValidRequirePermissionsMetadata({
          mode: 'allOf',
          permissions: [PermissionKey.CUSTOMER_ROLES_READ, PermissionKey.CUSTOMER_ROLES_READ],
        }),
      (err: unknown) =>
        err instanceof PermissionMetadataValidationError && err.code === 'DUPLICATE_PERMISSION',
    );
  });

  it('rejects unknown permission keys', () => {
    assert.throws(
      () =>
        assertValidRequirePermissionsMetadata({
          mode: 'allOf',
          permissions: ['customer.not.a.real.key'],
        }),
      (err: unknown) =>
        err instanceof PermissionMetadataValidationError && err.code === 'UNKNOWN_PERMISSION',
    );
  });

  it('rejects platform-namespace permission keys', () => {
    assert.throws(
      () =>
        assertValidRequirePermissionsMetadata({
          mode: 'allOf',
          permissions: [PermissionKey.PLATFORM_ADMINS_MANAGE],
        }),
      (err: unknown) =>
        err instanceof PermissionMetadataValidationError && err.code === 'PLATFORM_PERMISSION',
    );
  });

  it('evaluatePermissionRequirement allOf / anyOf', () => {
    const effective = [PermissionKey.CUSTOMER_ROLES_READ, PermissionKey.CUSTOMER_USERS_READ];
    assert.equal(
      evaluatePermissionRequirement(
        'allOf',
        [PermissionKey.CUSTOMER_ROLES_READ, PermissionKey.CUSTOMER_USERS_READ],
        effective,
      ),
      true,
    );
    assert.equal(
      evaluatePermissionRequirement(
        'allOf',
        [PermissionKey.CUSTOMER_ROLES_READ, PermissionKey.CUSTOMER_AUDIT_READ],
        effective,
      ),
      false,
    );
    assert.equal(
      evaluatePermissionRequirement('anyOf', [PermissionKey.CUSTOMER_AUDIT_READ], effective),
      false,
    );
    assert.equal(
      evaluatePermissionRequirement(
        'anyOf',
        [PermissionKey.CUSTOMER_AUDIT_READ, PermissionKey.CUSTOMER_ROLES_READ],
        effective,
      ),
      true,
    );
  });
});

describe('RequirePermissions / Public decorators (unit)', () => {
  it('RequirePermissions stores validated metadata via SetMetadata', () => {
    class Probe {
      @RequirePermissions({
        mode: 'allOf',
        permissions: [PermissionKey.CUSTOMER_ROLES_READ],
      })
      handler(): void {
        /* noop */
      }
    }
    const meta = Reflect.getMetadata(REQUIRE_PERMISSIONS_KEY, Probe.prototype.handler);
    assert.deepEqual(meta, {
      mode: 'allOf',
      permissions: [PermissionKey.CUSTOMER_ROLES_READ],
    });
  });

  it('RequirePermissions throws on invalid metadata at decoration time', () => {
    assert.throws(() => {
      class Bad {
        @RequirePermissions({ mode: 'allOf', permissions: [] } as never)
        handler(): void {
          /* noop */
        }
      }
      void Bad;
    }, PermissionMetadataValidationError);
  });

  it('Public decorator sets IS_PUBLIC_KEY', () => {
    class Probe {
      @Public()
      handler(): void {
        /* noop */
      }
    }
    assert.equal(Reflect.getMetadata(IS_PUBLIC_KEY, Probe.prototype.handler), true);
  });
});
