#!/usr/bin/env node
// Installs the repo git hooks: run once per clone.
import { execFileSync } from 'node:child_process';
import { readdirSync, chmodSync } from 'node:fs';
import { join } from 'node:path';

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const hooksDir = join(root, '.githooks');
execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: root });
for (const hook of readdirSync(hooksDir)) chmodSync(join(hooksDir, hook), 0o755);

console.log(`Git hooks installed from .githooks/ (${readdirSync(hooksDir).join(', ')}).`);
