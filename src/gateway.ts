import { DurableObject } from "cloudflare:workers";
import { parsePage, type Result } from "./parse.ts";

export interface Env {
  GATEWAY: DurableObjectNamespace<Gateway>;
  MCP_TOKEN?: string;
  UPSTREAM: string;
  CONTACT: string;
  DAILY_LIMIT: string;
}
export type Lookup = { ok: true; url: string; result: Result } | { ok: false; url: string; error: string };

const TTL_MS = 24 * 60 * 60 * 1000;
const INTERVAL_MS = 1000;

/** 辞書サイトへのリクエストをすべて通す窓口。間隔、1日の上限、一時保存をここで管理する。 */
export class Gateway extends DurableObject<Env> {
  private queue: Promise<unknown> = Promise.resolve();
  private lastRequest = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS cache (q TEXT PRIMARY KEY, body TEXT NOT NULL, expires INTEGER NOT NULL)");
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, n INTEGER NOT NULL)");
  }

  lookup(query: string): Promise<Lookup> {
    const run = this.queue.then(() => this.lookupOne(query));
    this.queue = run.catch(() => {});
    return run;
  }

  private async lookupOne(query: string): Promise<Lookup> {
    const sql = this.ctx.storage.sql;
    const target = new URL(this.env.UPSTREAM);
    target.searchParams.set("word", query);
    const url = target.href;
    const now = Date.now();

    const hit = sql.exec<{ body: string }>("SELECT body FROM cache WHERE q = ? AND expires > ?", query, now).toArray()[0];
    if (hit) return { ok: true, url, result: JSON.parse(hit.body) };

    const day = new Date(now).toISOString().slice(0, 10);
    const used = sql.exec<{ n: number }>("SELECT n FROM usage WHERE day = ?", day).toArray()[0]?.n ?? 0;
    if (used >= (Number(this.env.DAILY_LIMIT) || 500)) {
      return { ok: false, url, error: "辞書サイトへのリクエスト数が、このサーバーの1日の上限に達しました。UTCの日付が変わると再開します。" };
    }

    const wait = this.lastRequest + INTERVAL_MS - now;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastRequest = Date.now();
    sql.exec("DELETE FROM usage WHERE day <> ?", day);
    sql.exec("INSERT INTO usage VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1", day);

    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": `yakugo-mcp/1.0 (personal dictionary lookup${this.env.CONTACT ? `; ${this.env.CONTACT}` : ""})`,
          Accept: "text/html",
        },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        await res.body?.cancel();
        const refused = res.status === 403 || res.status === 429;
        return {
          ok: false,
          url,
          error: `辞書サイトがHTTP ${res.status}を返しました。` + (refused ? "サイトがこのサーバーからのアクセスを拒否しています。再試行せず、利用者に伝えてください。" : ""),
        };
      }
      const charset = res.headers.get("content-type")?.match(/charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";
      const result = parsePage(new TextDecoder(charset).decode(await res.arrayBuffer()));
      if (result.status !== "unparsed") {
        sql.exec("DELETE FROM cache WHERE expires <= ?", now);
        sql.exec("INSERT OR REPLACE INTO cache VALUES (?, ?, ?)", query, JSON.stringify(result), now + TTL_MS);
      }
      return { ok: true, url, result };
    } catch (e) {
      return { ok: false, url, error: `辞書サイトに接続できませんでした（${e instanceof Error ? e.message : String(e)}）。` };
    }
  }
}
