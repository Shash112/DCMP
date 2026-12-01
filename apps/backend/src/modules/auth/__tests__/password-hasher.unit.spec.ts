import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RESET_PASSWORD_MIN_LENGTH,
  assertPasswordPolicy,
  hashPassword,
  verifyPassword,
} from '../crypto/password-hasher';

test('hashPassword uses scrypt$salt$hash and verifies', () => {
  const stored = hashPassword('Password123!');
  assert.match(stored, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
  assert.equal(verifyPassword('Password123!', stored), true);
  assert.equal(verifyPassword('wrong-password', stored), false);
});

test('assertPasswordPolicy enforces reset min length 12', () => {
  assert.equal(RESET_PASSWORD_MIN_LENGTH, 12);
  assert.throws(() => assertPasswordPolicy('short'), /PASSWORD_TOO_SHORT/);
  assert.doesNotThrow(() => assertPasswordPolicy('TwelveChars!'));
});
