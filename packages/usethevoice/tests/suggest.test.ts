import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import ts from "typescript";
import { afterEach, beforeEach, expect, test } from "vitest";
import { draft, suggest } from "../src/cli/suggest.js";

let root = "";
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "usethevoice-"));
});
afterEach(() => fs.rm(root, { recursive: true, force: true }));
const write = async (files: Record<string, string>) => {
  for (const [name, text] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await fs.writeFile(path.join(root, name), text);
  }
};

test("drafts actions from the app's own API calls", async () => {
  await write({
    "src/lib/invoices.ts": `interface NewInvoice { customer: string; amount: number; kind?: "draft" | "final" }
export async function createInvoice(input: NewInvoice) { return fetch("/api/invoices", { method: "POST", body: JSON.stringify(input) }); }
export const deleteInvoice = (id: string, force = false) => fetch("/api/invoices/" + id, { method: "DELETE" });
export async function sendInvoice(id: string, options: Weird) { return fetch("/x"); }
export function createId() { return "x"; }
async function removeAll() { return fetch("/x"); }`,
    "src/lib/api.ts": `export const api = { markPaid: async (id: string) => client.post("/paid", { id }), list: () => client.get("/") };`,
    "app/actions.ts": `"use server";\nexport async function archiveProject(id: string) { await db.project.update(id); }`,
  });
  const items = await suggest(root);
  expect(items.map(item => [item.id, item.risky, item.call])).toEqual([
    ["archiveProject", true, "archiveProject(id)"],
    ["markPaid", false, "api.markPaid(id)"],
    ["createInvoice", false, "createInvoice({ customer, amount, kind })"],
    ["deleteInvoice", true, "deleteInvoice(id)"],
  ]);
  const text = draft(items, true);
  expect(text).toContain('customer: z.string(), amount: z.number(), kind: z.enum(["draft", "final"]).optional()');
  expect((ts.transpileModule(text, { reportDiagnostics: true }).diagnostics ?? []).length).toBe(0);
});
test("never offers database code, route handlers or components", async () => {
  await write({
    "src/queries/user.ts": `export async function deleteUser(id: string) { return prisma.user.delete({ where: { id } }); }`,
    "src/server/mail.ts": `export async function sendMail(to: string) { return fetch("https://mail"); }`,
    "app/api/users/route.ts": `export async function createUser(name: string) { return fetch("https://x"); }`,
    "src/Form.tsx": `export function Form() { const saveForm = () => fetch("/x"); return null; }`,
  });
  expect(await suggest(root)).toEqual([]);
});
