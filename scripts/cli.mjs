#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const [command, ...args] = process.argv.slice(2);
if (!command || ['help', '--help', '-h'].includes(command)) {
  console.log('The Voice installer\n\n  thevoice init      Install into the current React or Next.js project\n  thevoice update    Update SDK packages while preserving host integration files\n  thevoice repair    Complete or repair a generated integration\n\nAdd --deploy to init/repair to configure Vercel secrets and deploy, or run thevoice deploy later.\n\nRun inside the directory containing your project package.json.');
} else if (command === 'deploy') {
  const { deployProject } = await import('./deploy.mjs');
  await deployProject(process.cwd());
} else if (command === 'init' || command === 'update' || command === 'repair') {
  const manifest = path.join(process.cwd(), 'package.json');
  if (!existsSync(manifest)) { console.error('Run this command inside your existing React or Next.js project (the directory containing package.json).'); process.exit(1); }
  let pkg;
  try { pkg = JSON.parse(readFileSync(manifest, 'utf8')); } catch { console.error('The project package.json is not valid JSON.'); process.exit(1); }
  if (!pkg.dependencies?.react && !pkg.devDependencies?.react) { console.error('This installer supports existing React and Next.js projects. React was not found in this package.json.'); process.exit(1); }
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('./install.mjs', import.meta.url)), ...args, ...(command === 'update' ? ['--update'] : command === 'repair' ? ['--repair'] : [])], { stdio: 'inherit' });
  if (result.error) { console.error(result.error.message); process.exitCode = 1; }
  else process.exitCode = result.status ?? 1;
} else {
  console.error(`Unknown command: ${command}. Use init, update, repair, deploy, or --help.`);
  process.exitCode = 1;
}
