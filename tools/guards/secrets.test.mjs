import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSecret, isSecretFile, addedLinesFromPatch, addedLinesFromDiff } from './secrets.mjs';

// Fake secrets are assembled at runtime so this file never contains one literally.
const polar = 'polar_oat_' + 'a'.repeat(30);

test('findSecret detects provider tokens and credentials', () => {
  assert.equal(findSecret(`POLAR_TOKEN=${polar}`), 'polar-token');
  assert.equal(findSecret('postgresql://app:S3cret@ep-x.eu-central-1.aws.neon.tech/db'), 'postgres-password'); // guard:allow-secret
  assert.equal(findSecret('sntry' + 's_' + 'b'.repeat(40)), 'sentry-token');
  assert.equal(findSecret('ghp' + '_' + 'c'.repeat(36)), 'github-token');
  assert.equal(findSecret('AKIA' + 'ABCDEFGHIJKLMNOP'), 'aws-access-key');
  assert.equal(findSecret('-----BEGIN ' + 'PRIVATE KEY-----'), 'private-key');
});

test('findSecret ignores lookalikes and placeholders', () => {
  assert.equal(findSecret('postgresql://ep-x.neon.tech/db'), null);
  assert.equal(findSecret('postgresql://user:password@localhost/db'), null);
  assert.equal(findSecret('DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@host/db'), null);
  assert.equal(findSecret('integrity sha512-' + 'A'.repeat(80)), null);
  assert.equal(findSecret('# see sandbox.polar.sh'), null);
  assert.equal(findSecret(`${polar} // guard:allow-secret`), null);
});

test('isSecretFile matches local env files only', () => {
  assert.equal(isSecretFile('.env.local'), true);
  assert.equal(isSecretFile('apps/api/.env'), true);
  assert.equal(isSecretFile('/abs/path/.env.production.local'), true);
  assert.equal(isSecretFile('.env.example'), false);
  assert.equal(isSecretFile('README.md'), false);
  assert.equal(isSecretFile(undefined), false);
});

test('addedLinesFromPatch parses Codex apply_patch input', () => {
  const patch = [
    '*** Begin Patch',
    '*** Add File: a.txt',
    '+x',
    '*** Update File: b.txt',
    '@@',
    '-old',
    '+new',
    ' keep',
    '*** End Patch',
  ].join('\n');
  assert.deepEqual(addedLinesFromPatch(patch), [
    { file: 'a.txt', lines: ['x'] },
    { file: 'b.txt', lines: ['new'] },
  ]);
  assert.equal(addedLinesFromPatch('anything else'), null);
  assert.equal(addedLinesFromPatch(undefined), null);
});

test('addedLinesFromDiff parses a staged unified diff', () => {
  const diff = [
    'diff --git a/README.md b/README.md',
    '--- a/README.md',
    '+++ b/README.md',
    '@@ -1 +1,2 @@',
    '+hello',
    '-bye',
  ].join('\n');
  assert.deepEqual(addedLinesFromDiff(diff), [{ file: 'README.md', lines: ['hello'] }]);
});
