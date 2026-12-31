import { createProductionVoiceApp } from "@thevoice/server/production";
import { groqProviders } from "@thevoice/server";
/** The old server gave up when the provider was busy. Waiting here keeps the comparison about the agent, not the quota. */
export function handler(apiKeys: string[], calls: object[], model: string) {
  const providers = groqProviders({ apiKeys, model });
  const plan = providers.plan;
  providers.plan = async request => {
    for (let attempt = 0; ; attempt++) {
      const started = Date.now();
      try {
        const answer = await plan(request, AbortSignal.timeout(60_000));
        calls.push({ model, input: 0, cached: 0, output: 0, ms: Date.now() - started });
        return answer;
      } catch (error) {
        if (process.env.STEPS) console.log(String(error).slice(0, 300));
        if (attempt >= 100 || !/unavailable \(4|unavailable \(503/.test(String(error))) throw error;
        (calls as unknown as { waited?: number }).waited =
          ((calls as unknown as { waited?: number }).waited ?? 0) + 12_000;
        await new Promise(resolve => setTimeout(resolve, 12_000));
      }
    }
  };
  const app = createProductionVoiceApp({ providers, sessionSecret: "x".repeat(40) });
  return async (request: Request) => app.fetch(request);
}
