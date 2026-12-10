import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decide } from './agent-hook.mjs';

const polar = 'polar_oat_' + 'a'.repeat(30);
const script = fileURLToPath(new URL('./agent-hook.mjs', import.meta.url));

test('Claude Write of a secret into a tracked file is blocked', () => {
  const r = decide({ tool_name: 'Write', tool_input: { file_path: '/repo/README.md', content: `token ${polar}` } });
  assert.equal(r.block, true);
  assert.match(r.reason, /polar-token/);
});

test('Claude Write of a secret into .env.local passes', () => {
  const r = decide({ tool_name: 'Write', tool_input: { file_path: '/repo/.env.local', content: `POLAR=${polar}` } });
  assert.equal(r.block, false);
});

test('Claude Edit and NotebookEdit are scanned', () => {
  assert.equal(decide({ tool_name: 'Edit', tool_input: { file_path: 'a.ts', old_string: 'x', new_string: polar } }).block, true);
  assert.equal(decide({ tool_name: 'NotebookEdit', tool_input: { notebook_path: 'n.ipynb', new_source: polar } }).block, true);
});

test('Bash command carrying a secret is blocked', () => {
  const r = decide({ tool_name: 'Bash', tool_input: { command: `echo ${polar} >> README.md` } });
  assert.equal(r.block, true);
});

test('Codex apply_patch is scanned, and an unknown patch format is blocked', () => {
  const patch = `*** Begin Patch\n*** Add File: README.md\n+${polar}\n*** End Patch`;
  assert.equal(decide({ tool_name: 'apply_patch', tool_input: { command: patch } }).block, true);
  const envPatch = `*** Begin Patch\n*** Add File: .env.local\n+${polar}\n*** End Patch`;
  assert.equal(decide({ tool_name: 'apply_patch', tool_input: { command: envPatch } }).block, false);
  assert.equal(decide({ tool_name: 'apply_patch', tool_input: { command: 'garbage' } }).block, true);
});

test('Unknown tools and clean writes pass', () => {
  assert.equal(decide({ tool_name: 'Read', tool_input: { file_path: 'x' } }).block, false);
  assert.equal(decide({ tool_name: 'Write', tool_input: { file_path: 'a.md', content: 'hello' } }).block, false);
});

test('script exits 2 with the reason on stderr when blocking', () => {
  const input = JSON.stringify({ tool_name: 'Write', tool_input: { file_path: 'README.md', content: polar } });
  const r = spawnSync('node', [script], { input, encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /polar-token/);
});

test('script exits 0 on clean input and 2 on unreadable input', () => {
  const ok = spawnSync('node', [script], { input: JSON.stringify({ tool_name: 'Read', tool_input: {} }), encoding: 'utf8' });
  assert.equal(ok.status, 0);
  const bad = spawnSync('node', [script], { input: 'not json', encoding: 'utf8' });
  assert.equal(bad.status, 2);
});

test('agent hook blocks an oversized git commit before it runs', () => {
  const r = decide({ tool_name: 'Bash', tool_input: { command: 'git commit -m x' } }, { stagedLines: 450 });
  assert.equal(r.block, true);
  assert.match(r.reason, /450/);
});
