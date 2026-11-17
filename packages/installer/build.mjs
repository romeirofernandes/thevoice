import { mkdirSync, copyFileSync, chmodSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const folder = fileURLToPath(new URL('./dist/', import.meta.url));
mkdirSync(folder, { recursive: true });
for (const name of ['cli.mjs', 'install.mjs', 'deploy.mjs', 'credentials.mjs']) copyFileSync(new URL(`../../scripts/${name}`, import.meta.url), folder + name);
copyFileSync(new URL('../../LICENSE', import.meta.url), folder + 'LICENSE');
chmodSync(folder + 'cli.mjs', 0o755);
