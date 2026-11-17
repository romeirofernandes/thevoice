#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.resolve(process.argv[2] ?? '.');
const pkg = JSON.parse(readFileSync(path.join(target, 'package.json'), 'utf8'));
if (!pkg.dependencies?.react && !pkg.devDependencies?.react) throw new Error('Choose an existing React or Next project.');
if (existsSync(path.join(target, 'voice.config.json'))) throw new Error('Voice is already configured. Setup will not overwrite it.');
const run = (args, cwd) => execFileSync('npm', args, { cwd, stdio: 'inherit' });
run(['run', 'build'], root);
const temporary = mkdtempSync(path.join(tmpdir(), 'thevoice-install-'));
try {
  const packages = ['core', 'react', 'server', 'cli'];
  for (const name of packages) run(['pack', '--workspace', `@thevoice/${name}`, '--pack-destination', temporary], root);
  // Keep tarballs in the host so subsequent clean installs do not depend on a temporary path.
  const { mkdirSync, copyFileSync, readdirSync } = await import('node:fs');
  const vendor = path.join(target, 'vendor', 'thevoice'); mkdirSync(vendor, { recursive: true });
  const files = readdirSync(temporary).filter(f => f.endsWith('.tgz'));
  for (const file of files) copyFileSync(path.join(temporary, file), path.join(vendor, file));
  run(['install', ...files.map(f => path.join(vendor, f)), 'hono'], target);
  execFileSync(process.execPath, [path.join(target, 'node_modules/@thevoice/cli/dist/index.js'), 'init', '--policy', 'automatic', '--apply'], { cwd: target, stdio: 'inherit' });
  console.log('Installed. Mount VoiceLayer in the root layout, connect server.ts to host authentication, and follow docs/testing-in-another-project.md in The Voice checkout.');
} finally { rmSync(temporary, { recursive: true, force: true }); }
