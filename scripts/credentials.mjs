import { existsSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { parseEnv } from 'node:util';
import path from 'node:path';
export function projectEnvironment(root) {
  const values = { ...process.env };
  for (const file of ['.env', '.env.local']) {
    const target = path.join(root, file);
    if (existsSync(target)) Object.assign(values, parseEnv(readFileSync(target, 'utf8')));
  }
  return values;
}
async function hiddenQuestion(label) {
  return new Promise((resolve, reject) => {
    process.stdout.write(label);
    let answer = '';
    const raw = Boolean(process.stdin.isRaw);
    const cleanup = () => { process.stdin.off('data', data); process.stdin.setRawMode(raw); process.stdin.pause(); process.stdout.write('\n'); };
    const data = chunk => {
      for (const ch of chunk.toString()) {
        if (ch === '\u0003') { cleanup(); reject(new Error('Setup cancelled.')); return; }
        if (ch === '\r' || ch === '\n') { cleanup(); resolve(answer.trim()); return; }
        if (ch === '\u007f' || ch === '\b') answer = answer.slice(0, -1);
        else if (/^[a-zA-Z0-9_=, -]$/.test(ch)) answer += ch;
      }
    };
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on('data', data);
  });
}
export async function configureCredentials(root) {
  let values = projectEnvironment(root);
  if (!values.GROQ_API_KEYS && !values.GROQ_API_KEY) {
    if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Production adapters were generated, but GROQ_API_KEYS is missing. Run interactively to enter it securely, or set it in .env.local, then rerun repair.');
    const entered = await hiddenQuestion('Groq API key(s), comma-separated (hidden; saved only in .env.local): ');
    const key = entered.replace(/^GROQ_API_KEYS?\s*=\s*/, '').trim();
    if (!key) throw new Error('No provider key supplied. Set GROQ_API_KEYS before starting the voice API.');
    const file = path.join(root, '.env.local');
    const current = existsSync(file) ? readFileSync(file, 'utf8') : '';
    writeFileSync(file, current + '\nGROQ_API_KEYS=' + key + '\n', { mode: 0o600 });
    chmodSync(file, 0o600);
    values = projectEnvironment(root);
  }
  const persistent = {};
  for (const name of ['.env', '.env.local']) {
    const file = path.join(root, name);
    if (existsSync(file)) Object.assign(persistent, parseEnv(readFileSync(file, 'utf8')));
  }
  if (!persistent.GROQ_API_KEYS && !persistent.GROQ_API_KEY) {
    const file = path.join(root, '.env.local');
    const current = existsSync(file) ? readFileSync(file, 'utf8') : '';
    writeFileSync(file, current + '\nGROQ_API_KEYS=' + (values.GROQ_API_KEYS || values.GROQ_API_KEY) + '\n', { mode: 0o600 });
    chmodSync(file, 0o600);
  }
  return values;
}
