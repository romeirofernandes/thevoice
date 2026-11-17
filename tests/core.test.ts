import { describe, it, expect, vi } from "vitest";
import {
  VoiceController,
  orderedSteps,
  planSchema,
  type Plan,
  type HostAdapter,
  type Capability,
} from "@thevoice/core";
const cap = (id: string, consequential = false): Capability => ({
  id,
  name: id,
  kind: "action",
  consequential,
});
function fixture(
  plan: Plan,
  capabilities = [cap("first"), cap("second"), cap("third")],
) {
  let revision = "1";
  const execute = vi.fn(async () => ({ verified: true, evidence: "Saved." }));
  const host: HostAdapter = {
    snapshot: () => ({ route: "/", revision, capabilities }),
    execute,
  };
  const controller = new VoiceController({
    policy: "registered",
    host,
    planner: async () => plan,
    previewThreshold: 20,
  });
  return {
    controller,
    execute,
    host,
    change: () => {
      revision = "2";
    },
  };
}
const step = (id: string, dependsOn: string[] = []) => ({
  id,
  operation: "action" as const,
  target: id,
  args: {},
  dependsOn,
});
describe("public workflow contract", () => {
  it("requires an explicit policy", () =>
    expect(
      () =>
        new VoiceController({
          policy: undefined as never,
          host: {} as never,
          planner: vi.fn(),
        }),
    ).toThrow("policy"));
  it("executes dependencies in order and records evidence", async () => {
    const f = fixture({
      message: "Do both.",
      steps: [step("second", ["first"]), step("first")],
    });
    await f.controller.submit("do both");
    expect(
      f.execute.mock.calls.map((c) => (c as unknown as [any])[0].target),
    ).toEqual(["first", "second"]);
    expect(
      f.controller.getState().results.every((r) => r.status === "completed"),
    ).toBe(true);
  });
  it("continues independent steps but skips failed dependencies", async () => {
    const f = fixture({
      message: "Do three.",
      steps: [step("first"), step("second", ["first"]), step("third")],
    });
    f.execute.mockRejectedValueOnce(new Error("Denied by host"));
    await f.controller.submit("do three");
    expect(f.controller.getState().results.map((r) => r.status)).toEqual([
      "failed",
      "skipped",
      "completed",
    ]);
  });
  it("does not treat an attempted effect as successful", async () => {
    const f = fixture({
      message: "Do both.",
      steps: [step("first"), step("second", ["first"])],
    });
    f.execute.mockResolvedValueOnce({
      verified: false,
      evidence: "Not observed.",
    });
    await f.controller.submit("do both");
    expect(f.controller.getState().results.map((r) => r.status)).toEqual([
      "unverified",
      "skipped",
    ]);
  });
  it("rejects approval when targets changed", async () => {
    const f = fixture({ message: "Delete.", steps: [step("first")] }, [
      cap("first", true),
    ]);
    await f.controller.submit("delete");
    expect(f.controller.getState().status).toBe("approval");
    f.change();
    await f.controller.approve();
    expect(f.execute).not.toHaveBeenCalled();
    expect(f.controller.getState().message).toContain("page changed");
  });
  it("requires confirmation for unknown future-screen actions", async () => {
    const f = fixture({ message: "Do something.", steps: [step("unknown")] });
    await f.controller.submit("do something");
    expect(f.controller.getState().status).toBe("approval");
    await f.controller.approve();
    expect(f.execute).not.toHaveBeenCalled();
    expect(f.controller.getState().results[0].status).toBe("failed");
  });
  it("cancellation prevents subsequent steps and keeps completed evidence", async () => {
    const f = fixture({
      message: "Do three.",
      steps: [step("first"), step("second"), step("third")],
    });
    f.execute.mockImplementationOnce(async () => {
      f.controller.cancel();
      return { verified: true, evidence: "Committed before stop." };
    });
    await f.controller.submit("do three");
    expect(f.execute).toHaveBeenCalledTimes(1);
    expect(f.controller.getState().results.map((r) => r.status)).toEqual([
      "completed",
      "cancelled",
      "cancelled",
    ]);
  });
  it("asks clarification without executing and supplies it to the next turn", async () => {
    const f = fixture({
      message: "Which Sarah?",
      clarification: "Which Sarah?",
      steps: [],
    });
    await f.controller.submit("assign to Sarah");
    expect(f.execute).not.toHaveBeenCalled();
    expect(f.controller.getState().history.at(-1)?.content).toBe(
      "Which Sarah?",
    );
  });
  it("rejects malformed plans and cycles before execution", () => {
    expect(() =>
      orderedSteps({
        message: "",
        steps: [step("first", ["second"]), step("second", ["first"])],
      }),
    ).toThrow("cycle");
    expect(() =>
      planSchema.parse({
        message: "",
        steps: [{ operation: "eval", target: "window" }],
      }),
    ).toThrow();
  });
  it("expires persisted context and deletes it on clear", async () => {
    const storage = {
      load: vi.fn(async () => ({
        expiresAt: 0,
        history: [{ role: "user" as const, content: "private" }],
      })),
      save: vi.fn(async () => {}),
      delete: vi.fn(async () => {}),
    };
    const f = fixture({ message: "", steps: [] });
    const c = new VoiceController({
      policy: "registered",
      host: f.host,
      planner: async () => ({ message: "Hello", steps: [] }),
      persistence: { storage, scope: "project:user", retentionMs: 1000 },
    });
    await c.restore();
    expect(c.getState().history).toEqual([]);
    expect(storage.delete).toHaveBeenCalledWith("project:user");
    await c.submit("hello");
    expect(storage.save).toHaveBeenCalledWith(
      "project:user",
      expect.objectContaining({ history: expect.any(Array) }),
    );
    await c.clear();
    expect(c.getState().history).toEqual([]);
  });
});
it("permits non-mutating page controls under the registered-action policy", async () => {
  const host: HostAdapter = {
    snapshot: () => ({
      route: "/",
      revision: "1",
      capabilities: [
        { id: "page:current", name: "Current page", kind: "page" },
      ],
    }),
    execute: vi.fn(async () => ({
      verified: true,
      evidence: "Scrolled down.",
    })),
  };
  const c = new VoiceController({
    policy: "registered",
    host,
    planner: async () => ({
      message: "Scroll down.",
      steps: [
        {
          id: "1",
          operation: "scroll",
          target: "page:current",
          args: { direction: "down" },
          dependsOn: [],
        },
      ],
    }),
  });
  await c.submit("scroll down");
  expect(c.getState().results[0].status).toBe("completed");
  expect(c.getState().message).toBe("I\'ve moved down.");
  expect(c.getState().message).not.toContain("page:current");
});
