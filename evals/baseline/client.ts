// Runs the first version of this project (commit 6cf1825) inside a page, for comparison.
import { VoiceController } from "@thevoice/core";
import { browserHost } from "@thevoice/react/host";
import { voiceClient } from "@thevoice/react/client";
interface Entry {
  id: string;
  name: string;
  kind: string;
  path?: string;
}
(window as unknown as Record<string, unknown>).__runOld = async (
  goal: string,
  say: string | undefined,
  asked: string[],
  map: Entry[],
) => {
  // Its installer wired up the app's own router. This borrows the one the new version already has.
  const app = (
    window as unknown as {
      __usethevoice: { options: { host: { act(action: object, signal: AbortSignal): Promise<unknown> } } };
    }
  ).__usethevoice.options.host;
  const open = async (path: string) => {
    await app.act({ operation: "open", target: path, value: "" }, new AbortController().signal);
  };
  const controller = new VoiceController({
    policy: "automatic",
    planner: voiceClient().planner,
    timeoutMs: 230_000,
    host: browserHost({
      includeValues: false,
      exclude: "[data-usethevoice]",
      routes: map
        .filter(item => item.kind === "route" && item.path)
        .map(item => ({ id: item.id, name: item.name, path: item.path! })),
      navigate: open,
    }),
  });
  await controller.submit(goal);
  if (controller.getState().status === "approval") {
    asked.push(controller.getState().plan?.message ?? "");
    if (say === "no") controller.cancel();
    else await controller.approve();
  }
  const { status, message, results, plan } = controller.getState();
  // It had no notion of answered or asked, so read them from the shape of its plan.
  const result =
    asked.length && say === "no"
      ? "stopped"
      : status === "error"
        ? "stopped"
        : results.length
          ? "finished"
          : plan?.clarification || /\?/.test(message)
            ? "asked"
            : "answered";
  return {
    status,
    result,
    message,
    steps: results.map(item => ({
      status: item.status,
      label: `${item.step.operation} ${item.step.target}`,
      evidence: item.message,
    })),
  };
};
