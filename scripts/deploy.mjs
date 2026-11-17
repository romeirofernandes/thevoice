import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { configureCredentials } from './credentials.mjs';
export async function deployProject(root) {
  if (!existsSync(path.join(root, 'voice.installation.json'))) throw new Error('Run init or repair before deployment.');
  const values = await configureCredentials(root);
  const run = (args, input) => {
    const result = spawnSync('npx', ['--yes', 'vercel@latest', ...args], { cwd: root, stdio: input === undefined ? 'inherit' : ['pipe', 'inherit', 'inherit'], input });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error('Vercel did not complete. Finish its login/project prompts, then run thevoice deploy again.');
  };
  const login = spawnSync('npx', ['--yes', 'vercel@latest', 'whoami'], { cwd: root, stdio: 'pipe' });
  if (login.status !== 0) run(['login']);
  run(['link']);
  for (const environment of ['production', 'preview']) for (const [name, value] of [
    ['GROQ_API_KEYS', values.GROQ_API_KEYS || values.GROQ_API_KEY],
    ['VOICE_SESSION_SECRET', values.VOICE_SESSION_SECRET],
  ]) {
    if (!value) throw new Error(`${name} is missing; rerun repair.`);
    run(['env', 'add', name, '--environment', environment, '--force', '--type', 'secret', '--yes'], value + '\n');
  }
  run(['deploy', '--prod', '--yes']);
}
if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) await deployProject(process.cwd());
