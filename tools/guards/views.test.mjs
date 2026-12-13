import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findApiCalls, isView } from './views.mjs';

const script = fileURLToPath(new URL('./views.mjs', import.meta.url));
const view = (script) => `<script setup lang="ts">\n${script}\n</script>\n\n<template>\n  <p>Hi</p>\n</template>\n`;

test('a view calling the API client is caught with its line', () => {
  const found = findApiCalls(view("const shops = ref([]);\nconst { data } = await api.GET('/admin/shops');"));
  assert.deepEqual(found, [{ line: 3, rule: 'HTTP call .GET(' }]);
});

test('each HTTP method of the API client is caught', () => {
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal(findApiCalls(`await props.api.${m}('/x');`)[0].rule, `HTTP call .${m}(`);
});

test('fetch and $fetch are caught', () => {
  assert.deepEqual(findApiCalls(view("const r = await fetch('/api/shops');")), [{ line: 2, rule: 'HTTP call fetch(' }]);
  assert.deepEqual(findApiCalls("const r = await $fetch('/api/shops');"), [{ line: 1, rule: 'HTTP call fetch(' }]);
});

test('a WebSocket opened in a view is caught', () => {
  assert.deepEqual(findApiCalls(view("const ws = new WebSocket('wss://x');")), [{ line: 2, rule: 'new WebSocket(' }]);
});

test('importing the API or realtime client is caught', () => {
  assert.deepEqual(findApiCalls(view("import { createApi } from '~/utils/api-client';")), [{ line: 2, rule: 'imports api-client' }]);
  assert.equal(findApiCalls("import createClient from 'openapi-fetch';")[0].rule, 'imports openapi-fetch');
  assert.equal(findApiCalls("import { connect } from '../realtime-client.js';")[0].rule, 'imports realtime-client');
  assert.equal(findApiCalls("const m = await import('~/utils/api-client');")[0].rule, 'imports api-client');
});

test('a view using an injected service passes', () => {
  const src = view("import { useAdminService } from './services/inject.js';\nconst admin = useAdminService();\nconst r = await admin.shops();");
  assert.deepEqual(findApiCalls(src), []);
});

test('wiring passes: RemoteModule hands the clients over, a remote root builds its services', () => {
  const remoteModule = '<template>\n  <component :is="view" :api="useApi()" :realtime="useRealtime()" />\n</template>\n';
  const root = view("import { createAdminService } from './services/admin.js';\nprovide(adminServiceKey, createAdminService(props.api));");
  assert.deepEqual(findApiCalls(remoteModule), []);
  assert.deepEqual(findApiCalls(root), []);
});

test('whole-line comments do not count, code with a trailing comment does', () => {
  assert.deepEqual(findApiCalls("// no fetch() here\n/* fetch() */\n * fetch() in a doc block\n<!-- fetch() -->"), []);
  assert.equal(findApiCalls("fetch('/x'); // call").length, 1);
});

test('isView covers .vue files under the four web roots only', () => {
  assert.equal(isView('apps/web-shell/app/pages/espace.vue'), true);
  assert.equal(isView('apps/web-modules/src/TeamPanel.vue'), true);
  assert.equal(isView('apps/web-admin/src/AdminView.vue'), true);
  assert.equal(isView('packages/web-kit/src/AppIcon.vue'), true);
  assert.equal(isView('apps/web-admin/src/services/admin.ts'), false);
  assert.equal(isView('apps/web-admin/test/Fake.vue'), false);
  assert.equal(isView('apps/web-modules/node_modules/x/src/A.vue'), false);
});

function tree(files) {
  const dir = mkdtempSync(join(tmpdir(), 'guards-views-'));
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(join(dir, dirname(file)), { recursive: true });
    writeFileSync(join(dir, file), content);
  }
  return dir;
}

test('the CLI scans the web roots and reports file:line, rule and hint', () => {
  const dir = tree({
    'apps/web-admin/src/ShopPanel.vue': view("await api.GET('/admin/shops');"),
    'apps/web-modules/src/TeamPanel.vue': view("import { useTeamService } from './services/inject.js';"),
    'apps/web-admin/src/services/admin.ts': "await api.GET('/admin/shops');\n",
  });
  const r = spawnSync('node', [script], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /apps\/web-admin\/src\/ShopPanel\.vue:2: HTTP call \.GET\(/);
  assert.doesNotMatch(r.stderr, /TeamPanel|services\/admin\.ts/);
  assert.match(r.stderr, /move the call into a service under services\/ and inject it, see ADR 0011/);
});

test('the CLI passes a clean tree', () => {
  const dir = tree({ 'apps/web-shell/app/pages/espace.vue': view('const auth = useAuthService();') });
  const r = spawnSync('node', [script], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
