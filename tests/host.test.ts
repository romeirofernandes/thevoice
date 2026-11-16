// @vitest-environment jsdom
import { it, expect, vi, beforeEach } from "vitest";
import { browserHost } from "../packages/react/src/host";
import { z } from "@thevoice/core";
beforeEach(() => {
  document.body.innerHTML = "";
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([
    { width: 10, height: 10 },
  ] as unknown as DOMRectList);
});
it("excludes sensitive descendants even when a parent content region is discovered", () => {
  document.body.innerHTML =
    '<div data-voice-content>Public <span data-voice-private>secret value</span></div><input aria-label="Password" type="password" value="secret"><input aria-label="Hidden" type="hidden" value="secret">';
  const snapshot = browserHost().snapshot();
  expect(JSON.stringify(snapshot)).not.toContain("secret");
  expect(snapshot.capabilities).toHaveLength(1);
  expect(snapshot.capabilities[0].value).toContain("Public");
});
it("fills a controlled field with native input events and verifies the current value", async () => {
  document.body.innerHTML = '<label>Name<input id="name"></label>';
  const input = document.querySelector("input")!;
  const event = vi.fn();
  input.addEventListener("input", event);
  const host = browserHost();
  expect(host.snapshot().capabilities[0].name).toBe("Name");
  const result = await host.execute(
    {
      id: "1",
      operation: "fill",
      target: "name",
      args: { value: "Alex" },
      dependsOn: [],
    },
    new AbortController().signal,
  );
  expect(result.verified).toBe(true);
  expect(event).toHaveBeenCalledOnce();
  expect(input.value).toBe("Alex");
});
it("validates registered action input before invoking a host effect", async () => {
  const execute = vi.fn(async () => ({ verified: true }));
  const host = browserHost({
    actions: [
      {
        id: "save",
        name: "Save",
        input: z.object({ name: z.string().min(1) }),
        execute,
      },
    ],
  });
  await expect(
    host.execute(
      {
        id: "1",
        operation: "action",
        target: "save",
        args: { name: "" },
        dependsOn: [],
      },
      new AbortController().signal,
    ),
  ).rejects.toThrow();
  expect(execute).not.toHaveBeenCalled();
});
it("does not claim a button click proves saved completion", async () => {
  document.body.innerHTML = '<button id="save">Save</button>';
  const host = browserHost();
  const result = await host.execute(
    { id: "1", operation: "click", target: "save", args: {}, dependsOn: [] },
    new AbortController().signal,
  );
  expect(result.verified).toBe(false);
});
it("does not expand a missing scoped root to the whole document", () => {
  document.body.innerHTML =
    '<input aria-label="Outside integration" value="private">';
  expect(browserHost({ root: () => null }).snapshot().capabilities).toEqual([]);
});
