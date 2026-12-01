import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assertDirectDcmpAppDatabaseUrl,
  databaseUrlLogSummary,
  parseDatabaseUrl,
} from '../database-url';

describe('database-url (B4)', () => {
  it('accepts direct dcmp_app URL and never returns password in summary', () => {
    const url = 'postgresql://dcmp_app:secret@127.0.0.1:55432/dcmp_full_schema_b2';
    const info = assertDirectDcmpAppDatabaseUrl(url);
    assert.equal(info.user, 'dcmp_app');
    assert.equal(info.database, 'dcmp_full_schema_b2');
    const summary = databaseUrlLogSummary(url);
    assert.match(summary, /user=dcmp_app/);
    assert.doesNotMatch(summary, /secret/);
    assert.doesNotMatch(summary, /password/i);
  });

  it('rejects elevated users', () => {
    for (const user of [
      'dcmp_val_super',
      'dcmp_migrator',
      'dcmp_platform_admin',
      'postgres',
      'dcmp_user',
    ]) {
      assert.throws(
        () =>
          assertDirectDcmpAppDatabaseUrl(
            `postgresql://${user}@127.0.0.1:55432/dcmp_full_schema_b2`,
          ),
        /dcmp_app/,
      );
    }
  });

  it('rejects auth and legacy validation databases', () => {
    assert.throws(
      () => assertDirectDcmpAppDatabaseUrl('postgresql://dcmp_app@127.0.0.1:55432/dcmp_validation'),
      /dcmp_validation/,
    );
    assert.throws(
      () =>
        assertDirectDcmpAppDatabaseUrl(
          'postgresql://dcmp_app@127.0.0.1:55432/dcmp_full_schema_validation',
        ),
      /dcmp_full_schema_validation/,
    );
  });

  it('rejects missing URL and missing username', () => {
    assert.throws(() => parseDatabaseUrl(''), /required/);
    assert.throws(
      () => assertDirectDcmpAppDatabaseUrl('postgresql://127.0.0.1:55432/db'),
      /username/,
    );
  });
});
