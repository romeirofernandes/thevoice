import { expect, it } from "vitest";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { initialize } from "../packages/cli/src/index";
async function fixture(config: object) {
  const root = await mkdtemp(path.join(tmpdir(), "voice-routing-"));
  await writeFile(path.join(root,"package.json"), '{}');
  await writeFile(path.join(root,"App.tsx"), 'export default function App(){return <BrowserRouter><main>App</main></BrowserRouter>}');
  await writeFile(path.join(root,"vite.config.ts"), 'export default defineConfig({plugins:[react()]});');
  await writeFile(path.join(root,"vercel.json"), JSON.stringify(config));
  return root;
}
for (const source of ['/(.*)', '/:path*', '/:path(.*)']) it(`installs with existing SPA fallback ${source} and preserves other configuration`, async () => {
  const api = {source:'/api/health',destination:'https://backend.example/health'};
  const root = await fixture({rewrites:[api,{source,destination:'/index.html'}],headers:[{source:'/assets/(.*)',headers:[]} ]});
  try {
    await initialize(root,{policy:'automatic',apply:true});
    const config=JSON.parse(await readFile(path.join(root,'vercel.json'),'utf8'));
    expect(config.rewrites[0]).toEqual(api);
    const fallback=config.rewrites[1];
    const matches=new RegExp('^'+fallback.source+'$');
    expect(matches.test('/dashboard')).toBe(true);
    expect(matches.test('/api/voice/session')).toBe(false);
    expect(config.headers).toHaveLength(1);
    await initialize(root,{policy:'automatic',apply:true,repair:true});
    expect(JSON.parse(await readFile(path.join(root,'vercel.json'),'utf8'))).toEqual(config);
  } finally {await rm(root,{recursive:true,force:true});}
});
it('supports legacy routes without mixing them with rewrites', async()=>{
 const root=await fixture({routes:[{handle:'filesystem'},{src:'/(.*)',dest:'/index.html'}]});
 try {await initialize(root,{policy:'automatic',apply:true});const config=JSON.parse(await readFile(path.join(root,'vercel.json'),'utf8'));expect(config.rewrites).toBeUndefined();expect(config.routes[0]).toEqual({handle:'filesystem'});expect(new RegExp('^'+config.routes[1].src+'$').test('/api/voice/plan')).toBe(false);}finally{await rm(root,{recursive:true,force:true});}
});
it('preserves a conflicting voice API rule without writing setup files',async()=>{
 const original={rewrites:[{source:'/api/:path*',destination:'https://backend.example/:path*'}]};const root=await fixture(original);
 try{await expect(initialize(root,{policy:'automatic',apply:true})).rejects.toThrow('voice');expect(JSON.parse(await readFile(path.join(root,'vercel.json'),'utf8'))).toEqual(original);await expect(readFile(path.join(root,'voice.config.json'))).rejects.toThrow();}finally{await rm(root,{recursive:true,force:true});}
});
