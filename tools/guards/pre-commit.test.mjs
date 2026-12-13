import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, copyFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const polar = 'polar_oat_' + 'a'.repeat(30);

function tempRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'guards-'));
  execFileSync('git', ['init', '-q', dir]);
  mkdirSync(join(dir, 'tools/guards'), { recursive: true });
  for (const f of ['secrets.mjs', 'views.mjs', 'pre-commit.mjs', 'install.mjs']) copyFileSync(join(here, f), join(dir, 'tools/guards', f));
  mkdirSync(join(dir, '.githooks'));
  copyFileSync(join(here, '../../.githooks/pre-commit'), join(dir, '.githooks/pre-commit'));
  return dir;
}

const runPreCommit = (dir) => spawnSync('node', ['tools/guards/pre-commit.mjs'], { cwd: dir, encoding: 'utf8' });
const stage = (dir, file, content) => {
  mkdirSync(join(dir, file, '..'), { recursive: true });
  writeFileSync(join(dir, file), content);
  execFileSync('git', ['add', '-f', file], { cwd: dir });
};

test('pre-commit blocks a staged secret in a tracked file', () => {
  const dir = tempRepo();
  stage(dir, 'README.md', `token ${polar}\n`);
  const r = runPreCommit(dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /README\.md.*polar-token/);
});

test('pre-commit blocks a force-added .env.local', () => {
  const dir = tempRepo();
  stage(dir, '.env.local', 'X=1\n');
  assert.equal(runPreCommit(dir).status, 1);
});

test('pre-commit passes clean staged content and .env.example', () => {
  const dir = tempRepo();
  stage(dir, 'README.md', 'hello\n');
  stage(dir, '.env.example', 'POLAR_TOKEN=\n');
  assert.equal(runPreCommit(dir).status, 0);
});

test('pre-commit checks the index, not the working tree', () => {
  const dir = tempRepo();
  stage(dir, 'README.md', 'clean\n');
  writeFileSync(join(dir, 'README.md'), `dirty ${polar}\n`); // unstaged change
  assert.equal(runPreCommit(dir).status, 0);
});

test('pre-commit blocks a staged view that calls the API, with its line', () => {
  const dir = tempRepo();
  stage(dir, 'apps/web-admin/src/ShopPanel.vue', "<script setup>\nawait api.GET('/admin/shops');\n</script>\n");
  const r = runPreCommit(dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /apps\/web-admin\/src\/ShopPanel\.vue:2: HTTP call \.GET\(/);
  assert.match(r.stderr, /see ADR 0011/);
});

test('pre-commit passes a staged view that uses an injected service', () => {
  const dir = tempRepo();
  stage(dir, 'apps/web-admin/src/ShopPanel.vue', '<script setup>\nconst admin = useAdminService();\n</script>\n');
  assert.equal(runPreCommit(dir).status, 0);
});

test('install sets core.hooksPath and makes hooks executable', () => {
  const dir = tempRepo();
  execFileSync('chmod', ['-x', join(dir, '.githooks/pre-commit')]);
  const r = spawnSync('node', ['tools/guards/install.mjs'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0);
  const path = execFileSync('git', ['config', 'core.hooksPath'], { cwd: dir, encoding: 'utf8' }).trim();
  assert.equal(path, '.githooks');
  assert.ok(statSync(join(dir, '.githooks/pre-commit')).mode & 0o100);
});
