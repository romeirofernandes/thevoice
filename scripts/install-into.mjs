#!/usr/bin/env node
import { configureCredentials } from './credentials.mjs';
import { deployProject } from './deploy.mjs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.resolve(process.argv[2] ?? '.');
const pkg = JSON.parse(readFileSync(path.join(target, 'package.json'), 'utf8'));
if (!pkg.dependencies?.react && !pkg.devDependencies?.react) throw new Error('Choose an existing React or Next project.');
const repairing = process.argv.includes('--repair');
const updating = process.argv.includes('--update') || repairing;
if (!updating && existsSync(path.join(target, 'voice.config.json'))) throw new Error('Voice is already configured. Setup will not overwrite it.');
const run = (args, cwd) => execFileSync('npm', args, { cwd, stdio: 'inherit' });
if (!updating || repairing) {
  const moduleUrl = pathToFileURL(path.join(root, 'packages/cli/src/index.ts')).href;
  const preflight = `const { initialize } = await import(${JSON.stringify(moduleUrl)}); await initialize(process.argv[1], { policy: "automatic", apply: false, repair: ${repairing} });`;
  execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', preflight, target], { cwd: root, stdio: 'inherit' });
}
run(['run', 'build'], root);
const temporary = mkdtempSync(path.join(tmpdir(), 'thevoice-install-'));
try {
  const packages = ['core', 'react', 'server', 'cli'];
  for (const name of packages) run(['pack', '--workspace', `@thevoice/${name}`, '--pack-destination', temporary], root);
  // Keep tarballs in the host so subsequent clean installs do not depend on a temporary path.
  const { mkdirSync, copyFileSync, readdirSync } = await import('node:fs');
  const vendor = path.join(target, 'vendor', 'thevoice'); mkdirSync(vendor, { recursive: true });
  const files = readdirSync(temporary).filter(f => f.endsWith('.tgz'));
  const revision = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const archives = files.map(file => {
    const digest = createHash('sha256').update(readFileSync(path.join(temporary, file))).digest('hex').slice(0, 10);
    const destination = path.join(vendor, file.replace('.tgz', '-' + revision + '-' + digest + '.tgz'));
    copyFileSync(path.join(temporary, file), destination);
    return destination;
  });
  run(['install', ...archives, 'hono'], target);
  if (updating && !repairing) {
    console.log('Packages updated. Existing host files were preserved. Adapt custom voice UIs to the current VoiceAssistant or useVoice API; package updates do not replace host components.');
  } else {
  execFileSync(process.execPath, [path.join(target, 'node_modules/@thevoice/cli/dist/index.js'), 'init', '--policy', 'automatic', '--apply', ...(repairing ? ['--repair'] : [])], { cwd: target, stdio: 'inherit' });
  await configureCredentials(target);
  console.log('Installed: widget, signed-session API, and production routes. Run npm run dev. For Vite production locally: npm run build && npm run voice:start.');
  if (process.argv.includes('--deploy')) await deployProject(target);
  }
} finally { rmSync(temporary, { recursive: true, force: true }); }
