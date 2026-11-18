import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const target = process.cwd();
const pkg = JSON.parse(readFileSync(path.join(target, 'package.json'), 'utf8'));
if (!pkg.dependencies?.react && !pkg.devDependencies?.react) throw new Error('Run this command inside an existing React or Next.js project.');
const repairing = process.argv.includes('--repair');
const updating = process.argv.includes('--update') || repairing;
if (!updating && existsSync(path.join(target, 'voice.config.json'))) throw new Error('Voice is already configured. Use thevoice repair to complete setup, or thevoice update to update packages.');
const bundled = fileURLToPath(new URL('./sdk/', import.meta.url));
if (existsSync(bundled)) {
  execFileSync(process.execPath, [fileURLToPath(new URL('./install-into.mjs', import.meta.url)), target, ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(0);
}
const temporary = mkdtempSync(path.join(tmpdir(), 'thevoice-'));
try {
  execFileSync('git', ['clone', '--depth', '1', 'https://github.com/romeirofernandes/thevoice.git', temporary], { stdio: 'inherit' });
  execFileSync('npm', ['ci', '--include=dev'], { cwd: temporary, stdio: 'inherit' });
  execFileSync(process.execPath, [path.join(temporary, 'scripts/install-into.mjs'), target, ...(process.argv.includes('--hosted') ? ['--hosted', process.argv[process.argv.indexOf('--hosted') + 1]] : []), ...(repairing ? ['--repair'] : updating ? ['--update'] : []), ...(process.argv.includes('--deploy') ? ['--deploy'] : [])], { stdio: 'inherit' });
} finally { rmSync(temporary, { recursive: true, force: true }); }
