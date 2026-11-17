import { promises as fs } from "node:fs";
import { randomBytes } from "node:crypto";
import { parseEnv } from "node:util";
import path from "node:path";
import type { Change } from "./setup.js";
async function read(root: string, file: string) { try { return await fs.readFile(path.join(root, file), "utf8"); } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw error; } }
/** Preflight every production path before returning any files to write. */
export async function productionSetup(root: string, next: boolean, js: boolean, base: string, repair: boolean, outputDirectory = "dist") {
  const changes: Change[] = [];
  const marker = "// @thevoice/generated: production adapter";
  const extension = js ? "js" : "ts";
  const generated = async (file: string, content: string) => {
    const previous = await read(root, file);
    if (previous !== undefined && previous !== content) throw new Error(`${file} already exists with different code. Refusing to replace a production route.`);
    if (previous === undefined) changes.push({ file, content });
  };
  if (next) {
    const app = await fs.stat(path.join(root, base, "app")).then(x => x.isDirectory()).catch(() => false);
    if (!app) throw new Error("Automatic production setup supports Next.js App Router. Pages Router has not been configured; no files were written.");
    for (const operation of ["session", "plan", "transcribe"]) {
      const file = `${base}app/api/voice/${operation}/route.${extension}`;
      const relative = path.relative(path.dirname(file), ".voice/api.mjs").replaceAll(path.sep, "/");
      await generated(file, `${marker}\nimport { voiceApi } from "${relative.startsWith(".") ? relative : "./" + relative}";\nexport const runtime = "nodejs";\nexport const POST = ${js ? "request" : "(request: Request)"} => voiceApi.fetch(request);\n`);
    }
    const alternative = `${base}app/api/voice/[[...route]]/route.${extension}`;
    if (await read(root, alternative)) throw new Error(`${alternative} conflicts with generated voice routes. Keep your existing backend or remove the conflicting route explicitly.`);
  } else {
    for (const operation of ["session", "plan", "transcribe"]) await generated(`api/voice/${operation}.mjs`, `${marker}\nexport { handler as default } from "../../.voice/api.mjs";\n`);
    const vercelText = await read(root, "vercel.json");
    const config = JSON.parse(vercelText ?? "{}");
    const conflicts = [...(config.rewrites ?? []), ...(config.routes ?? [])].filter((r: { source?: string; src?: string; destination?: string; dest?: string }) => (r.source ?? r.src) !== "/((?!api/|assets/).*)" && /api|\(\.\*\)|:path\*/.test(r.source ?? r.src ?? ""));
    if (conflicts.length) throw new Error("vercel.json has API or catch-all routing that may shadow the generated API. No files were written. Configure a non-conflicting routing rule first.");
    config.buildCommand ??= "npm run build";
    config.outputDirectory ??= outputDirectory;
    config.rewrites = [...(config.rewrites ?? []), { source: "/((?!api/|assets/).*)", destination: "/index.html" }];
    if (vercelText?.includes('"/((?!api/|assets/).*)"')) config.rewrites = config.rewrites.slice(0, -1);
    changes.push({ file: "vercel.json", content: JSON.stringify(config, null, 2) + "\n", previous: vercelText });
    await generated(".voice/serve.mjs", `${marker}\nimport { startVoiceServer } from "@thevoice/server/node";\nstartVoiceServer({ root: ${JSON.stringify(outputDirectory)} });\n`);
  }
  await generated(".voice/api.mjs", `${marker}\nimport { voiceAppFromEnv, createNodeVoiceHandler } from "@thevoice/server/node";\nexport const voiceApi = voiceAppFromEnv();\nexport const handler = createNodeVoiceHandler();\n`);
  if (next && !js) await generated(".voice/api.d.mts", "export const voiceApi: ReturnType<typeof import('@thevoice/server').createProductionVoiceApp>;\nexport const handler: ReturnType<typeof import('@thevoice/server/node').createNodeVoiceHandler>;\n");
  const previousEnv = await read(root, ".env.local");
  const envText = previousEnv ?? "";
  const variables = parseEnv(envText);
  if (variables.VOICE_SESSION_SECRET && variables.VOICE_SESSION_SECRET.length < 32) throw new Error("Existing VOICE_SESSION_SECRET is too short; use at least 32 characters. It was not changed.");
  if (!variables.VOICE_SESSION_SECRET) changes.push({ file: ".env.local", content: envText + "\n# Generated voice-session signing key. Never commit this file.\nVOICE_SESSION_SECRET=" + randomBytes(32).toString("hex") + "\n", previous: previousEnv });
  const pkgText = (await read(root, "package.json"))!;
  const pkg = JSON.parse(pkgText);
  if (!next) {
    if (pkg.scripts?.["voice:start"] && pkg.scripts["voice:start"] !== "node .voice/serve.mjs") throw new Error("package.json already defines voice:start. No files were written.");
    pkg.scripts = { ...pkg.scripts, "voice:start": "node .voice/serve.mjs" };
    changes.push({ file: "package.json", content: JSON.stringify(pkg, null, 2) + "\n", previous: pkgText });
  }
  return changes;
}
