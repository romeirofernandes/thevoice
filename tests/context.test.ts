import { describe, expect, it } from "vitest";
import { projectContext } from "../packages/server/src/context";
describe("project context", () => {
  it("filters unauthorized documents before ranking", async () => {
    const retrieve = projectContext([
      { id: "private", text: "secret billing", allowed: () => false },
      { id: "public", text: "This app tracks projects.", allowed: () => true },
    ]);
    const result = await retrieve({ userId: "a", projectId: "b" }, "secret billing", new AbortController().signal);
    expect(result).toContain("tracks projects");
    expect(result).not.toContain("secret");
  });
  it("bounds context and honors cancellation", async () => {
    const retrieve = projectContext([{ id: "docs", text: "route ".repeat(20000), allowed: () => true }]);
    expect((await retrieve({ userId: "a", projectId: "b" }, "route", new AbortController().signal)).length).toBeLessThanOrEqual(24000);
    const controller = new AbortController(); controller.abort();
    await expect(retrieve({ userId: "a", projectId: "b" }, "route", controller.signal)).rejects.toThrow();
  });
});
