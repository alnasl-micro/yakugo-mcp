import type { Entry } from "./parse.ts";
import type { Lookup } from "./gateway.ts";

const entry = (e: Entry) => `${e.source} → ${e.target}${e.citation ? `［${e.citation}］` : ""}`;

export function format(query: string, r: Lookup, limit: number, examples: boolean): string {
  const head = `## ${query}\n${r.url}`;
  if (!r.ok) return `${head}\nエラー: ${r.error}`;
  const { status, translations, phrases, rawText } = r.result;
  if (status === "not_found") return `${head}\n該当なし。原形に直すか、語数を減らして検索してください。`;
  if (status === "unparsed") return `${head}\nページの書式を解釈できなかったため、本文をそのまま示します。\n${rawText}`;

  const out = [head];
  const more = (n: number) => (n > limit ? [`（ほか${n - limit}件）`] : []);
  if (translations.length) {
    out.push(`### 訳語（${translations.length}件）`);
    for (const t of translations.slice(0, limit)) {
      out.push(`- ${t.term}`);
      if (examples) for (const e of t.examples.slice(0, 2)) out.push(`  - ${entry(e)}`);
    }
    out.push(...more(translations.length));
  }
  if (phrases.length) {
    out.push(`### 連語とイディオム（${phrases.length}件）`);
    for (const e of phrases.slice(0, limit)) out.push(`- ${entry(e)}`);
    out.push(...more(phrases.length));
  }
  return out.join("\n");
}
