import { z } from "zod";
import type { Activity } from "../core/types.js";

/** One request, as the visitor's browser reported it. Good for seeing what went wrong, not proof of who did what. */
export interface ActivityRecord extends Activity {
  at: string;
  /** The id from `authenticate`, or a random one for the visit. */ visitor: string;
}
export type ActivityLog = (record: ActivityRecord) => Promise<unknown> | unknown;

export const activityBody = z
  .object({
    goal: z.string().max(400),
    route: z.string().max(400),
    result: z.enum(["answered", "finished", "asked", "off_topic", "stopped", "error"]),
    steps: z
      .array(
        z.object({ label: z.string().max(400), status: z.enum(["worked", "unsure", "failed", "declined"]) }).strict(),
      )
      .max(40),
    asked: z.array(z.object({ label: z.string().max(400), agreed: z.boolean() }).strict()).max(20),
    ms: z.number().int().min(0).max(86_400_000),
  })
  .strict();

/** One line of JSON per request, in whatever log your host keeps. */
export const consoleActivity = (): ActivityLog => record => {
  console.log("usethevoice:activity", JSON.stringify(record));
};

interface D1Like {
  prepare(sql: string): { bind(...values: unknown[]): { run(): Promise<unknown> }; run(): Promise<unknown> };
}
/** A table called voice_activity. Anything older than `days` is deleted as new ones arrive. */
export function d1Activity(db: D1Like, { days = 30 } = {}): ActivityLog {
  let ready: Promise<unknown> | undefined;
  return async record => {
    await (ready ??= db
      .prepare(
        "CREATE TABLE IF NOT EXISTS voice_activity (id INTEGER PRIMARY KEY, at TEXT NOT NULL, visitor TEXT NOT NULL, result TEXT NOT NULL, goal TEXT NOT NULL, route TEXT NOT NULL, steps TEXT NOT NULL, asked TEXT NOT NULL, ms INTEGER NOT NULL)",
      )
      .run()
      .catch(error => {
        ready = undefined;
        throw error;
      }));
    await db
      .prepare(
        "INSERT INTO voice_activity (at, visitor, result, goal, route, steps, asked, ms) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
      )
      .bind(
        record.at,
        record.visitor,
        record.result,
        record.goal,
        record.route,
        JSON.stringify(record.steps),
        JSON.stringify(record.asked),
        record.ms,
      )
      .run();
    if (Math.random() < 0.02)
      await db
        .prepare("DELETE FROM voice_activity WHERE at < ?1")
        .bind(new Date(Date.now() - days * 86_400_000).toISOString())
        .run();
  };
}
/** The last `keep` requests, newest first, in a Redis list called voice:activity. */
export function redisActivity(url: string, token: string, { keep = 1000 } = {}): ActivityLog {
  return async record => {
    const response = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify([
        ["LPUSH", "voice:activity", JSON.stringify(record)],
        ["LTRIM", "voice:activity", 0, keep - 1],
        ["EXPIRE", "voice:activity", 30 * 86_400],
      ]),
    });
    if (!response.ok) throw new Error("The activity log didn't answer.");
  };
}
