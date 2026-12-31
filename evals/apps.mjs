// How to reach each test app, sign in, read its real data and put it back.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
const folder = process.env.EVAL_APPS;
if (!folder) throw new Error("Set EVAL_APPS to the folder holding atomic-crm, umami and unified. See evals/README.md.");
const psql = process.env.PSQL ?? "psql";
const sql = query =>
  execFileSync(
    psql,
    ["-h", "localhost", "-p", process.env.UMAMI_DB_PORT ?? "55432", "-U", "umami", "umami", "-qtAc", query],
    { env: { ...process.env, PGOPTIONS: "-c client_min_messages=warning" }, encoding: "utf8" },
  ).trim();
const tables = ["website", "team", "team_user", "user", "link", "pixel", "board", "report", "segment"];
let mongoose;
const mongo = async () => {
  if (mongoose) return mongoose.connection.db;
  mongoose = createRequire(path.join(folder, "unified/backend/server.js"))("mongoose");
  await mongoose.connect(process.env.MONGO_URI ?? "mongodb://127.0.0.1:57017/unified?replicaSet=rs0");
  return mongoose.connection.db;
};
export const apps = {
  crm: {
    url: "http://localhost:5174/",
    start: "http://localhost:5174/",
    // The demo makes random people on each load. A fixed seed makes them the same people.
    prepare: page =>
      page.addInitScript(() => {
        let seed = 20260101;
        Math.random = () => {
          seed = (seed + 0x6d2b79f5) | 0;
          let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }),
    signIn: async () => {},
    reset: async () => {},
    /** Records straight from the app's own data store, not from what the screen says. */
    data: (page, resource) =>
      page.evaluate(async resource => {
        const container = [...document.querySelectorAll("*")].find(
          node =>
            Object.keys(node).some(key => key.startsWith("__reactContainer$")) &&
            !node.hasAttribute("data-usethevoice-root"),
        );
        const stack = [container[Object.keys(container).find(key => key.startsWith("__reactContainer$"))]];
        while (stack.length) {
          const fiber = stack.pop();
          const provider = fiber.memoizedProps?.value;
          if (typeof provider?.getList === "function")
            return (
              await provider.getList(resource, {
                pagination: { page: 1, perPage: 5000 },
                sort: { field: "id", order: "ASC" },
                filter: {},
              })
            ).data;
          if (fiber.sibling) stack.push(fiber.sibling);
          if (fiber.child) stack.push(fiber.child);
        }
        throw new Error("No data provider found");
      }, resource),
  },
  umami: {
    url: "http://localhost:3010/",
    start: "http://localhost:3010/websites",
    prepare: async () => {},
    async signIn(page) {
      await page.goto("http://localhost:3010/login");
      await page.locator("input[autocomplete=username],input[name=username]").first().fill("admin");
      await page.locator("input[type=password]").fill("local-password-1");
      await page
        .getByRole("button", { name: /log ?in|sign in/i })
        .first()
        .click();
      await page.waitForURL(url => !url.pathname.includes("login"), { timeout: 20_000 });
    },
    async reset() {
      for (const table of tables)
        sql(
          `CREATE TABLE IF NOT EXISTS "saved_${table}" AS TABLE "${table}"; BEGIN; SET CONSTRAINTS ALL DEFERRED; DELETE FROM "${table}"; INSERT INTO "${table}" SELECT * FROM "saved_${table}"; COMMIT;`,
        );
    },
    data: async (_page, query) => {
      const text = sql(`SELECT coalesce(json_agg(r), '[]') FROM (${query}) r`);
      return JSON.parse(text);
    },
  },
  unified: {
    url: "http://localhost:5175/",
    start: "http://localhost:5175/dashboard",
    prepare: async () => {},
    async signIn(page) {
      await page.goto("http://localhost:5175/login");
      await page.locator("input[type=email]").fill("sam@example.test");
      await page.locator("input[type=password]").fill("local-password-1");
      await page.locator("form button[type=submit]").click();
      await page.waitForURL(url => url.pathname.startsWith("/dashboard"), { timeout: 20_000 });
    },
    async reset() {
      // The first copy is kept in the database, so a run that was stopped halfway can't spoil the next one.
      const db = await mongo();
      for (const name of ["projects", "feedbacks"]) {
        const kept = db.collection(`saved_${name}`);
        if (!(await kept.countDocuments())) await kept.insertMany(await db.collection(name).find().toArray());
        await db.collection(name).deleteMany({});
        await db.collection(name).insertMany(await kept.find().toArray());
      }
    },
    data: async (_page, collection) => (await mongo()).collection(collection).find().toArray(),
  },
};
export const closeData = () => mongoose?.disconnect();
