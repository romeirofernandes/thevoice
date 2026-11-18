#!/usr/bin/env node
import { configureCredentials } from './credentials.mjs';
import { deployProject } from './deploy.mjs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const directory = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(directory);
const bundle = path.join(directory, 'sdk');
const packed = existsSync(bundle);
const target = path.resolve(process.argv[2] ?? '.');
const pkg = JSON.parse(readFileSync(path.join(target, 'package.json'), 'utf8'));
if (!pkg.dependencies?.react && !pkg.devDependencies?.react) throw new Error('Choose an existing React or Next project.');
const hostedFlag = process.argv.indexOf('--hosted');
const hosted = hostedFlag < 0 ? undefined : process.argv[hostedFlag + 1];
if (hostedFlag >= 0 && !hosted) throw new Error('Missing hosted project URL.');
const repairing = process.argv.includes('--repair');
const updating = process.argv.includes('--update') || repairing;
const configFile = path.join(target, 'voice.config.json');
const existing = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')) : undefined;
const deployment = process.argv.includes('--deploy');
if ((hosted || existing?.hosted) && deployment) throw new Error('Hosted installations ship with your normal app build.');
if (!updating && existing) throw new Error('Voice is already configured. Use repair to complete installation.');
const run = (args, cwd) => execFileSync('npm', args, { cwd, stdio: 'inherit' });
const cliPath = 'node_modules/@thevoice/cli/dist/index.js';
const flags = [...(repairing ? ['--repair'] : []), ...(hosted ? ['--hosted', hosted] : [])];
const temporary = mkdtempSync(path.join(tmpdir(), 'thevoice-install-'));
try {
  if (!packed) {
    if (!updating || repairing) {
      const moduleUrl = pathToFileURL(path.join(root, 'packages/cli/src/index.ts')).href;
      const preflight = `const { initialize } = await import(${JSON.stringify(moduleUrl)}); await initialize(process.argv[1], { policy: "automatic", apply: false, repair: ${repairing}, hosted: ${JSON.stringify(hosted)} });`;
      execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', preflight, target], { cwd: root, stdio: 'inherit' });
    }
    run(['run', 'build', '--workspace', '@thevoice/core', '--workspace', '@thevoice/react', '--workspace', '@thevoice/server', '--workspace', '@thevoice/cli'], root);
    for (const name of ['core', 'react', 'server', 'cli']) run(['pack', '--workspace', '@thevoice/' + name, '--pack-destination', temporary], root);
  }
  const archiveDirectory = packed ? bundle : temporary;
  const files = readdirSync(archiveDirectory).filter(file => file.endsWith('.tgz')).sort();
  if (packed && (!updating || repairing)) {
    writeFileSync(path.join(temporary, 'package.json'), '{"private":true}');
    run(['install', ...files.map(file => path.join(bundle, file)), '--no-audit', '--no-fund', '--ignore-scripts'], temporary);
    execFileSync(process.execPath, [path.join(temporary, cliPath), 'init', '--policy', 'automatic', ...flags], { cwd: target, stdio: 'inherit' });
  }
  const vendor = path.join(target, 'vendor', 'thevoice');
  mkdirSync(vendor, { recursive: true });
  const archives = files.map(file => {
    const source = path.join(archiveDirectory, file);
    const digest = createHash('sha256').update(readFileSync(source)).digest('hex').slice(0, 10);
    const destination = path.join(vendor, file.replace('.tgz', '-' + digest + '.tgz'));
    copyFileSync(source, destination);
    return destination;
  });
  run(['install', ...archives, ...(!hosted && !existing?.hosted ? ['hono'] : [])], target);
  if (updating && !repairing) {
    console.log('Packages updated. Existing host files were preserved.');
  } else {
    execFileSync(process.execPath, [path.join(target, cliPath), 'init', '--policy', 'automatic', '--apply', ...flags], { cwd: target, stdio: 'inherit' });
    if (hosted || existing?.hosted) {
      console.log('Hosted voice installed. Start your app normally and use your existing deployment workflow.');
    } else {
      await configureCredentials(target);
      console.log('Installed: widget, signed-session API, and production routes. Run npm run dev.');
      if (deployment) await deployProject(target);
    }
  }
} finally { rmSync(temporary, { recursive: true, force: true }); }
