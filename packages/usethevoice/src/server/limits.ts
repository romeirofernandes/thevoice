/** Counts requests in a window. Return the count including this one. */
export interface LimitStore {
  hit(key: string, seconds: number): Promise<number>;
}

/** Per process. Fine for development and one server, but resets on restart and isn't shared. */
export function memoryStore(): LimitStore {
  const counts = new Map<string, { count: number; until: number }>();
  return {
    async hit(key, seconds) {
      const now = Date.now();
      if (counts.size > 10_000) for (const [name, entry] of counts) if (entry.until <= now) counts.delete(name);
      const entry = counts.get(key);
      if (!entry || entry.until <= now) {
        counts.set(key, { count: 1, until: now + seconds * 1000 });
        return 1;
      }
      return ++entry.count;
    },
  };
}
interface D1Like {
  prepare(sql: string): { bind(...values: unknown[]): { first<T>(): Promise<T | null> }; run(): Promise<unknown> };
}
export function d1Store(db: D1Like): LimitStore {
  let ready: Promise<unknown> | undefined;
  return {
    async hit(key, seconds) {
      await (ready ??= db
        .prepare(
          "CREATE TABLE IF NOT EXISTS voice_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL)",
        )
        .run()
        .catch(error => {
          ready = undefined;
          throw error;
        }));
      const now = Math.floor(Date.now() / 1000);
      const row = await db
        .prepare(
          `INSERT INTO voice_limits (key, count, until) VALUES (?1, 1, ?2)
        ON CONFLICT(key) DO UPDATE SET count = CASE WHEN until <= ?3 THEN 1 ELSE count + 1 END, until = CASE WHEN until <= ?3 THEN ?2 ELSE until END RETURNING count`,
        )
        .bind(key, now + seconds, now)
        .first<{ count: number }>();
      return row?.count ?? 1;
    },
  };
}
/** Upstash, or anything that speaks its REST protocol. */
export function redisStore(url: string, token: string): LimitStore {
  return {
    async hit(key, seconds) {
      const response = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify([
          ["INCR", `voice:${key}`],
          ["EXPIRE", `voice:${key}`, seconds, "NX"],
        ]),
      });
      if (!response.ok) throw new Error("The limit store didn't answer.");
      return Number(((await response.json()) as { result: number }[])[0].result);
    },
  };
}
