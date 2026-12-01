/**
 * C1.1 — notification capture gate + recovery pepper fail-closed policy.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEVELOPMENT_PASSWORD_RECOVERY_PEPPER,
  PasswordRecoveryPepperError,
  TEST_PASSWORD_RECOVERY_PEPPER,
  resolvePasswordRecoveryPepper,
} from '../crypto/password-recovery-pepper';
import {
  NoopPasswordRecoveryNotifier,
  TestCapturePasswordRecoveryNotifier,
  resolvePasswordRecoveryNotifier,
} from '../notifications/password-recovery.notifier';

test('resolvePasswordRecoveryNotifier: NODE_ENV=test defaults to test capture', () => {
  const n = resolvePasswordRecoveryNotifier({ NODE_ENV: 'test' });
  assert.ok(n instanceof TestCapturePasswordRecoveryNotifier);
});

test('resolvePasswordRecoveryNotifier: NODE_ENV=test allows explicit noop', () => {
  const n = resolvePasswordRecoveryNotifier({
    NODE_ENV: 'test',
    DCMP_PASSWORD_RECOVERY_NOTIFIER: 'noop',
  });
  assert.ok(n instanceof NoopPasswordRecoveryNotifier);
});

test('resolvePasswordRecoveryNotifier: production ignores and rejects test_capture override', () => {
  assert.throws(
    () =>
      resolvePasswordRecoveryNotifier({
        NODE_ENV: 'production',
        DCMP_PASSWORD_RECOVERY_NOTIFIER: 'test_capture',
      }),
    /forbidden when NODE_ENV is not test/,
  );
});

test('resolvePasswordRecoveryNotifier: staging rejects test_capture', () => {
  assert.throws(
    () =>
      resolvePasswordRecoveryNotifier({
        NODE_ENV: 'staging',
        DCMP_PASSWORD_RECOVERY_NOTIFIER: 'test_capture',
      }),
    /forbidden when NODE_ENV is not test/,
  );
});

test('resolvePasswordRecoveryNotifier: development rejects test_capture override', () => {
  assert.throws(
    () =>
      resolvePasswordRecoveryNotifier({
        NODE_ENV: 'development',
        DCMP_PASSWORD_RECOVERY_NOTIFIER: 'test_capture',
      }),
    /forbidden when NODE_ENV is not test/,
  );
});

test('resolvePasswordRecoveryNotifier: undefined NODE_ENV rejects test_capture', () => {
  assert.throws(
    () =>
      resolvePasswordRecoveryNotifier({
        DCMP_PASSWORD_RECOVERY_NOTIFIER: 'test_capture',
      }),
    /forbidden when NODE_ENV is not test/,
  );
});

test('resolvePasswordRecoveryNotifier: unknown NODE_ENV rejects test_capture', () => {
  assert.throws(
    () =>
      resolvePasswordRecoveryNotifier({
        NODE_ENV: 'qa',
        DCMP_PASSWORD_RECOVERY_NOTIFIER: 'test_capture',
      }),
    /forbidden when NODE_ENV is not test/,
  );
});

test('resolvePasswordRecoveryNotifier: production/staging/development/undefined/unknown use noop when driver unset', () => {
  for (const nodeEnv of ['production', 'staging', 'development', undefined, 'qa'] as const) {
    const env: NodeJS.ProcessEnv = nodeEnv === undefined ? {} : { NODE_ENV: nodeEnv };
    const n = resolvePasswordRecoveryNotifier(env);
    assert.ok(n instanceof NoopPasswordRecoveryNotifier, `expected noop for NODE_ENV=${nodeEnv}`);
  }
});

test('TestCapturePasswordRecoveryNotifier constructor refuses non-test NODE_ENV', () => {
  const prior = process.env.NODE_ENV;
  try {
    for (const nodeEnv of ['production', 'staging', 'development', 'qa', '']) {
      process.env.NODE_ENV = nodeEnv;
      assert.throws(
        () => new TestCapturePasswordRecoveryNotifier(),
        /forbidden outside NODE_ENV=test/,
      );
    }
  } finally {
    process.env.NODE_ENV = prior;
  }
});

test('resolvePasswordRecoveryPepper: explicit env wins in all environments', () => {
  for (const nodeEnv of ['production', 'staging', 'development', 'test', 'qa', undefined]) {
    const env: NodeJS.ProcessEnv = {
      ...(nodeEnv === undefined ? {} : { NODE_ENV: nodeEnv }),
      DCMP_PASSWORD_RECOVERY_PEPPER: 'explicit-pepper-value',
    };
    assert.equal(resolvePasswordRecoveryPepper({ env }), 'explicit-pepper-value');
  }
});

test('resolvePasswordRecoveryPepper: does not fall back to JWT_REFRESH_SECRET', () => {
  assert.throws(
    () =>
      resolvePasswordRecoveryPepper({
        env: {
          NODE_ENV: 'production',
          JWT_REFRESH_SECRET: 'refresh-must-not-be-used',
        },
      }),
    PasswordRecoveryPepperError,
  );
});

test('resolvePasswordRecoveryPepper: production/staging/undefined/unknown fail closed without explicit pepper', () => {
  for (const nodeEnv of ['production', 'staging', undefined, 'qa', '']) {
    const env: NodeJS.ProcessEnv = nodeEnv === undefined ? {} : { NODE_ENV: nodeEnv || undefined };
    if (nodeEnv === '') delete env.NODE_ENV;
    assert.throws(
      () => resolvePasswordRecoveryPepper({ env }),
      PasswordRecoveryPepperError,
      `expected fail-closed for NODE_ENV=${String(nodeEnv)}`,
    );
  }
});

test('resolvePasswordRecoveryPepper: test uses dedicated test default (not literal dev)', () => {
  const pepper = resolvePasswordRecoveryPepper({ env: { NODE_ENV: 'test' } });
  assert.equal(pepper, TEST_PASSWORD_RECOVERY_PEPPER);
  assert.notEqual(pepper, 'dev');
});

test('resolvePasswordRecoveryPepper: development uses dedicated local default (not literal dev)', () => {
  const pepper = resolvePasswordRecoveryPepper({ env: { NODE_ENV: 'development' } });
  assert.equal(pepper, DEVELOPMENT_PASSWORD_RECOVERY_PEPPER);
  assert.notEqual(pepper, 'dev');
});

test('resolvePasswordRecoveryPepper: configPepper is accepted as explicit', () => {
  assert.equal(
    resolvePasswordRecoveryPepper({
      env: { NODE_ENV: 'production' },
      configPepper: 'from-config',
    }),
    'from-config',
  );
});
