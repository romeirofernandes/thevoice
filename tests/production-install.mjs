// Real disposable host projects only. No personal checkout paths or deployment credentials.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, openSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { chromium } from '@playwright/test';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = mkdtempSync(path.join(tmpdir(), 'voice-production-hosts-'));
const archives = path.join(temporary, 'archives'); mkdirSync(archives);
const logs = path.join(temporary, 'logs'); mkdirSync(logs);
const run = (cmd, args, cwd, name) => {
  const output = openSync(path.join(logs, name + '.log'), 'w');
  try { execFileSync(cmd, args, { cwd, stdio: ['ignore', output, output], env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' } }); }
  catch (error) { throw new Error(`${name} failed. Log: ${path.join(logs, name + '.log')}\n` + readFileSync(path.join(logs, name + '.log'), 'utf8').slice(-6000)); }
  finally { closeSync(output); }
};
const port = async () => { const server = createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); const result = server.address().port; await new Promise(resolve => server.close(resolve)); return result; };
const mock = path.join(temporary, 'mock-groq.mjs');
writeFileSync(mock, `const real=globalThis.fetch;globalThis.fetch=async(input,init)=>{const url=String(input?.url??input);if(url.startsWith('https://api.groq.com/')){if(url.includes('transcriptions'))return Response.json({text:'Scroll down'});return Response.json({choices:[{message:{content:JSON.stringify({message:'Moving down.',steps:[{id:'1',operation:'scroll',target:'page:current',args:{direction:'down'},dependsOn:[]}]})}}]});}return real(input,init);};`);
console.log('Disposable fixtures: ' + temporary);
run('npm', ['run', 'build'], root, 'sdk-build');
for (const name of ['core', 'react', 'server', 'cli']) run('npm', ['pack', '--workspace', '@thevoice/' + name, '--pack-destination', archives], root, 'pack-' + name);
const packages = readdirSync(archives).map(file => path.join(archives, file));
const only = process.argv.slice(2);
const variants = ['vite-js', 'vite-ts', 'next-js', 'next-ts'].filter(name => !only.length || only.includes(name));
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
try {
  for (const variant of variants) {
    const next = variant.startsWith('next'), typed = variant.endsWith('ts');
    const cwd = path.join(temporary, variant); mkdirSync(path.join(cwd, next ? 'app' : 'src'), { recursive: true });
    const dependencies = { react: '^19.2.0', 'react-dom': '^19.2.0', hono: '^4.10.0', ...(next ? { next: '16.4.6' } : { 'react-router-dom': '^7.12.0' }) };
    const devDependencies = { ...(next ? {} : { vite: '^7.2.0', '@vitejs/plugin-react': '^5.0.0' }), ...(typed ? { typescript: '^5.9.0', '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0', '@types/node': '^24.0.0' } : {}) };
    writeFileSync(path.join(cwd, 'package.json'), JSON.stringify({ name: variant, private: true, type: 'module', scripts: next ? { dev: 'next dev', build: 'next build --webpack', start: 'next start' } : { dev: 'vite', build: typed ? 'tsc --noEmit && vite build' : 'vite build' }, dependencies, devDependencies }, null, 2));
    writeFileSync(path.join(cwd, '.env.local'), 'GROQ_API_KEYS=fixture-provider-key\n');
    if (typed) writeFileSync(path.join(cwd, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['ES2022', 'DOM', 'DOM.Iterable'], module: 'ESNext', moduleResolution: 'Bundler', jsx: next ? 'preserve' : 'react-jsx', strict: true, skipLibCheck: true, esModuleInterop: true, resolveJsonModule: true, noUncheckedSideEffectImports: true, noEmit: true }, include: next ? ['**/*.ts', '**/*.tsx', '.next/types/**/*.ts'] : ['src'] }));
    else writeFileSync(path.join(cwd, 'jsconfig.json'), '{}');
    const jsx = typed ? 'tsx' : 'jsx';
    const content = `<main aria-label="Workspace" style={{height:'100vh',overflowY:'auto'}}><h1>Production fixture</h1><div style={{height:2400}}>Scrollable app content</div><a href="/other">Other page</a></main>`;
    if (next) {
      writeFileSync(path.join(cwd, 'app/layout.' + jsx), `${typed ? 'import type { ReactNode } from "react";\n' : ''}export default function Layout({children}${typed ? ': {children:ReactNode}' : ''}){return <html><body style={{margin:0}}>{children}</body></html>}`);
      writeFileSync(path.join(cwd, 'app/page.' + jsx), `export default function Home(){return ${content}}`);
    } else {
      writeFileSync(path.join(cwd, 'vercel.json'), JSON.stringify({rewrites:[{source:'/(.*)',destination:'/index.html'}]}));
      writeFileSync(path.join(cwd, 'index.html'), '<div id="root"></div><script type="module" src="/src/main.' + jsx + '"></script>');
      writeFileSync(path.join(cwd, 'vite.config.' + (typed ? 'ts' : 'js')), `import {defineConfig} from 'vite'; import react from '@vitejs/plugin-react'; export default defineConfig({plugins:[react()]});`);
      writeFileSync(path.join(cwd, 'src/main.' + jsx), `import {createRoot} from 'react-dom/client'; import App from './App'; createRoot(document.getElementById('root')${typed ? '!' : ''}).render(<App/>);`);
      writeFileSync(path.join(cwd, 'src/App.' + jsx), `import {BrowserRouter} from 'react-router-dom'; export default function App(){return <BrowserRouter>${content}</BrowserRouter>}`);
    }
    run('npm', ['install', ...packages], cwd, variant + '-dependencies');
    const cli = path.join(cwd, 'node_modules/@thevoice/cli/dist/index.js');
    run(process.execPath, [cli, 'init', '--policy', 'automatic', '--apply'], cwd, variant + '-init');
    run(process.execPath, [cli, 'init', '--policy', 'automatic', '--apply', '--repair'], cwd, variant + '-repair');
    run('npm', ['run', 'build'], cwd, variant + '-production-build');
    const localPort = await port();
    const output = openSync(path.join(logs, variant + '-server.log'), 'w');
    const args = ['--import', mock, ...(next ? [path.join(cwd, 'node_modules/next/dist/bin/next'), 'start', '--port', String(localPort), '--hostname', '127.0.0.1'] : ['.voice/serve.mjs'])];
    const server = spawn(process.execPath, args, { cwd, env: { ...process.env, NODE_ENV: 'production', HOST: '127.0.0.1', PORT: String(localPort), NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', output, output] });
    const origin = `http://127.0.0.1:${localPort}`;
    const context = await browser.newContext({ permissions: ['microphone'], reducedMotion: 'reduce' });
    try {
      const deadline = Date.now() + 30000;
      while (true) { try { if ((await fetch(origin)).ok) break; } catch {} if (Date.now() > deadline) throw new Error(variant + ' production server failed to start'); await new Promise(resolve => setTimeout(resolve, 100)); }
      const session = await fetch(origin + '/api/voice/session', { method: 'POST', headers: { origin } });
      if (session.status !== 200) throw new Error(`${variant} session: ${session.status} ${await session.text()}`);
      const cookie = session.headers.get('set-cookie').split(';')[0];
      const input = { text: 'scroll down', snapshot: { route: '/', revision: '1', capabilities: [{ id:'page:current', name:'Current page', kind:'page' }] }, history: [] };
      const response = await fetch(origin + '/api/voice/plan', { method: 'POST', headers: { origin, cookie, 'content-type': 'application/json' }, body: JSON.stringify(input) });
      if (response.status !== 200 || (await response.json()).steps[0].operation !== 'scroll') throw new Error(variant + ' production plan failed');
      const unauthorized = await fetch(origin + '/api/voice/plan', { method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(input) });
      if (unauthorized.status !== 401) throw new Error('Unsigned request was not rejected');
      const page = await context.newPage(); const errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin); await page.getByRole('complementary', {name:'Voice assistant',exact:true}).waitFor();
      await page.keyboard.down('Alt'); await page.keyboard.down('v'); await page.locator('.tv-waveform').waitFor();
      await page.waitForFunction(() => [...document.querySelectorAll('.tv-waveform i')].some(bar => parseFloat(bar.style.height) > 5));
      await page.keyboard.up('v'); await page.keyboard.up('Alt');
      await page.waitForFunction(() => document.querySelector('main').scrollTop > 100).catch(async error => { console.error(await page.locator('.tv-assistant').innerText()); console.error(errors); throw error; });
      if (await page.locator('.tv-assistant').count() !== 1) throw new Error('Duplicate assistant');
      if (errors.length) throw new Error(errors.join('\n'));
      const bundles = next ? path.join(cwd,'.next/static') : path.join(cwd,'dist/assets');
      const scan = directory => readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?scan(path.join(directory,entry.name)):[path.join(directory,entry.name)]);
      const secret = readFileSync(path.join(cwd,'.env.local'),'utf8').match(/VOICE_SESSION_SECRET=(\w+)/)[1];
      for (const file of scan(bundles).filter(file=>file.endsWith('.js'))) { const source=readFileSync(file,'utf8'); if(source.includes(secret)||source.includes('fixture-provider-key')) throw new Error('Credential found in browser bundle'); }
      console.log(variant + ': production build, signed API, real microphone-to-provider boundary mock, pane scrolling, and secret exclusion PASSED');
    } finally { await context.close(); server.kill('SIGTERM'); await new Promise(resolve => server.once('exit', resolve)); closeSync(output); }
  }
} finally { await browser.close(); }
console.log('Logs and disposable projects retained at ' + temporary);
