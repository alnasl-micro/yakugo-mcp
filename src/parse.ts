import { Parser } from "htmlparser2";

export interface Entry {
  source: string; // 検索した側の表現
  target: string; // 訳
  citation?: string; // 著者、訳者、書名、ページ
}
export interface Translation {
  term: string;
  examples: Entry[];
}
export interface Result {
  status: "ok" | "not_found" | "unparsed";
  translations: Translation[];
  phrases: Entry[];
  rawText?: string; // 書式を解釈できなかったときだけ入る
}

const BLOCK = new Set(
  "address article aside blockquote br dd div dl dt footer h1 h2 h3 h4 h5 h6 header hr li main nav ol p section table td th tr ul".split(" "),
);
const SKIP = new Set(["script", "style", "form", "head", "footer", "noscript"]);
// 訳語へのリンクの位置を示す印。本文には現れない私用領域の文字を使う。
const OPEN = "\uE000";
const CLOSE = "\uE001";

function toText(html: string): string {
  let out = "";
  let skip = 0;
  const links: boolean[] = [];
  const parser = new Parser(
    {
      onopentag(name, attrs) {
        if (SKIP.has(name)) skip++;
        if (skip) return;
        if (BLOCK.has(name)) out += "\n";
        if (name === "a") {
          const isTerm = /(^|\/)ruigo\/\?word=./.test(attrs.href ?? "");
          links.push(isTerm);
          if (isTerm) out += OPEN;
        }
      },
      ontext(text) {
        if (!skip) out += text.replace(/[\uE000\uE001]/g, "").replace(/\s+/g, " ");
      },
      onclosetag(name) {
        if (SKIP.has(name)) {
          skip = Math.max(0, skip - 1);
          return;
        }
        if (skip) return;
        if (name === "a" && links.pop()) out += CLOSE;
        if (BLOCK.has(name)) out += "\n";
      },
    },
    { decodeEntities: true },
  );
  parser.write(html);
  parser.end();
  return out.replace(/[ \u00a0]+/g, " ").replace(/ *\n[ \n]*/g, "\n").trim();
}

const flat = (s: string) => s.replace(/\s+/g, " ").trim();
// 他の辞書を開くボタンの表示文字（1文字ずつ空白で区切られる）を行頭から除く。
const stripIcons = (s: string) => s.replace(/^(?:[訳経環類郎国コＧG百玉連＊†⌫?？](?=\s|$)\s*)+/u, "");

// 出典の末尾。『書名』(原題) p. 123
const CITATION_END = /『[^』]+』\s*(?:\([^()]*(?:\([^()]*\)[^()]*)*\))?(?:\s*(?:pp?|chap|ch|vol)\.\s*[\w\-–,]+)?/g;

function parseEntry(raw: string): Entry | null {
  const s = stripIcons(flat(raw));
  const colon = s.search(/[:：]\s/);
  if (colon < 1) return null;
  const source = s.slice(0, colon).trim();
  let target = s.slice(colon + 1).trim();
  let citation: string | undefined;
  const title = target.lastIndexOf("『");
  if (title >= 0) {
    // 著者名の表示がある場合はそこから、ない場合は書名から出典とみなす。
    const before = target.slice(0, title);
    const author = before.match(/(?:^|\s)(\S+著(?:\s+\S+訳)?|\S+訳)\s*$/);
    const at = author ? before.length - author[0].length : title;
    citation = target.slice(at).trim().replace(/『\s+/g, "『").replace(/\s+\)/g, ")");
    target = target.slice(0, at).trim();
  }
  return source && target ? { source, target, citation } : null;
}

function parseEntries(text: string): Entry[] {
  const chunks: string[] = [];
  const pushUncited = (s: string) => chunks.push(...s.split("\n"));
  let pos = 0;
  for (const m of text.matchAll(CITATION_END)) {
    const end = m.index + m[0].length;
    const lines = text.slice(pos, end).split("\n");
    // 出典つきの1件が複数行に分かれていれば、「:」を含む最後の行からを1件とみなす。
    let start = lines.length - 1;
    while (start > 0 && !/[:：]\s/.test(lines[start])) start--;
    pushUncited(lines.slice(0, start).join("\n"));
    chunks.push(lines.slice(start).join(" "));
    pos = end;
  }
  pushUncited(text.slice(pos));
  const seen = new Set<string>();
  return chunks.map(parseEntry).filter((e): e is Entry => {
    if (!e) return false;
    const key = JSON.stringify(e);
    return !seen.has(key) && !!seen.add(key);
  });
}

export function parsePage(html: string): Result {
  const text = toText(html);
  const empty = { translations: [], phrases: [] };
  if (text.includes("この辞書では見つかりません")) return { status: "not_found", ...empty };

  const at = text.indexOf("●イディオム等");
  const upper = at < 0 ? text : text.slice(0, at);
  let lower = at < 0 ? "" : text.slice(at).replace(/^●イディオム等\s*(?:（[^）]*）)?/, "");
  lower = lower.split("このサイトについて")[0].replace(/[\uE000\uE001]/g, "");

  const byTerm = new Map<string, Translation>();
  for (const part of upper.split(OPEN).slice(1)) {
    const [label, rest = ""] = part.split(CLOSE);
    const term = flat(label);
    if (!term) continue;
    const t = byTerm.get(term) ?? { term, examples: [] };
    t.examples.push(...parseEntries(rest.split("このサイトについて")[0]));
    byTerm.set(term, t);
  }
  const translations = [...byTerm.values()];
  const phrases = parseEntries(lower);
  if (!translations.length && !phrases.length) {
    const rawText = text.replace(/[\uE000\uE001]/g, "").slice(0, 3000);
    return { status: "unparsed", ...empty, rawText };
  }
  return { status: "ok", translations, phrases };
}
