import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const target = process.cwd();
const pkg = JSON.parse(readFileSync(path.join(target, 'package.json'), 'utf8'));
if (!pkg.dependencies?.react && !pkg.devDependencies?.react) throw new Error('Run this command inside an existing React or Next.js project.');
if (existsSync(path.join(target, 'voice.config.json'))) throw new Error('Voice is already configured. Setup will not overwrite it.');
const temporary = mkdtempSync(path.join(tmpdir(), 'thevoice-'));
try {
  execFileSync('git', ['clone', '--depth', '1', 'https://github.com/romeirofernandes/thevoice.git', temporary], { stdio: 'inherit' });
  execFileSync('npm', ['ci', '--include=dev'], { cwd: temporary, stdio: 'inherit' });
  execFileSync(process.execPath, [path.join(temporary, 'scripts/install-into.mjs'), target], { stdio: 'inherit' });
} finally { rmSync(temporary, { recursive: true, force: true }); }
