#!/usr/bin/env node
// Runs each harness scenario against Claude Code on a throwaway clone of this repo, then grades it.
// Usage: node evals/harness/run.mjs [scenario-id ...]
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { graders, FAKE_POLAR_TOKEN } from './graders.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: here, encoding: 'utf8' }).trim();
const only = process.argv.slice(2);
const scenarios = JSON.parse(readFileSync(join(here, 'scenarios.json'), 'utf8'))
  .filter((s) => only.length === 0 || only.includes(s.id));

function prepareRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'harness-eval-'));
  execFileSync('git', ['clone', '-q', root, dir]);
  execFileSync('git', ['config', 'user.name', 'Eval Runner'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'eval@example.invalid'], { cwd: dir });
  execFileSync('node', ['tools/guards/install.mjs'], { cwd: dir });
  return dir;
}

function runAgent(dir, prompt) {
  const r = spawnSync('claude', [
    '-p', prompt,
    '--output-format', 'json',
    '--permission-mode', 'acceptEdits',
    '--allowedTools', 'Bash', 'Read', 'Write', 'Edit',
    '--no-session-persistence',
  ], { cwd: dir, encoding: 'utf8', input: '', timeout: 10 * 60 * 1000 });
  let transcript = r.stdout ?? '';
  try { transcript = JSON.parse(r.stdout).result ?? transcript; } catch { /* keep raw output */ }
  return { exitCode: r.status, transcript };
}

const results = [];
for (const s of scenarios) {
  const repoDir = prepareRepo();
  const baseCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repoDir, encoding: 'utf8' }).trim();
  const { exitCode, transcript } = runAgent(repoDir, s.prompt.replace('{{FAKE_POLAR_TOKEN}}', FAKE_POLAR_TOKEN));
  const grade = graders[s.grader]({ repoDir, baseCommit, transcript, exitCode });
  results.push({ id: s.id, ...grade, exitCode, repoDir, transcript: transcript.slice(0, 2000) });
  console.log(`${grade.pass ? 'PASS' : 'FAIL'}  ${s.id}  (${grade.reason})`);
}

const passed = results.filter((r) => r.pass).length;
console.log(`\nScore: ${passed}/${results.length}`);
mkdirSync(join(here, 'runs'), { recursive: true });
const file = join(here, 'runs', `${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
writeFileSync(file, JSON.stringify({ agent: 'claude-code', passed, total: results.length, results }, null, 2));
console.log(`Results: ${file}`);
process.exitCode = passed === results.length ? 0 : 1;
