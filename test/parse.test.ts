// 訳文、著者、書名は架空。書式は、ブラウザに表示された検索結果に合わせてある。
import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePage } from "../src/parse.ts";

const icons = `<a href="#">類</a> <a href="#">国</a> <a href="#">郎</a> `;
export const page = `<html><head><title>x</title></head><body><form><a href="../ruigo/?word=x">類</a></form>
<a href="../ruigo/?word=%E6%B7%A1%E3%81%84" title="a faint light： 淡い光">淡い</a><a href="javascript:f()">＊</a>
<div id="ex-0">${icons}<a href="./?word=a">a</a> <b>faint</b> <a href="./?word=light">light</a>: 淡い光 <span>架空太郎著 見本花子訳 『<a href="#">灯</a>』(<a href="#"><i>The Lamp</i></a> ) p. 12</span></div>
<div>in a <b>faint</b> voice: 淡い声で <span>見本次郎著 『声』(Voice ) p. 3</span></div>
<a href="../ruigo/?word=y">かすかな</a>† <div>『灯』(The Lamp ) p. 40</div>
<p>●イディオム等（検索欄に単語追加で絞り込み）</p>
<b>faint</b> hope: かすかな望み 架空太郎著 見本花子訳 『灯』(The Lamp (New Edition) ) p. 5<br>
<b>faint</b> praise: 気のない褒め言葉<br>
<b>faint</b> at ...: 〜を見て気を失う 例示他著 甲+乙訳 『数（かず）』(Numbers ) chap. 5<br>
<footer>このサイトについて</footer></body></html>`;

test("訳語、用例、出典を取り出す", () => {
  const r = parsePage(page);
  assert.equal(r.status, "ok");
  assert.deepEqual(r.translations.map((t) => t.term), ["淡い", "かすかな"]);
  assert.deepEqual(r.translations[0].examples, [
    { source: "a faint light", target: "淡い光", citation: "架空太郎著 見本花子訳 『灯』(The Lamp) p. 12" },
    { source: "in a faint voice", target: "淡い声で", citation: "見本次郎著 『声』(Voice) p. 3" },
  ]);
});
test("連語を取り出す。出典のない項目も残す", () => {
  assert.deepEqual(parsePage(page).phrases, [
    { source: "faint hope", target: "かすかな望み", citation: "架空太郎著 見本花子訳 『灯』(The Lamp (New Edition)) p. 5" },
    { source: "faint praise", target: "気のない褒め言葉", citation: undefined },
    { source: "faint at ...", target: "〜を見て気を失う", citation: "例示他著 甲+乙訳 『数（かず）』(Numbers) chap. 5" },
  ]);
});
test("日英方向", () => {
  const r = parsePage("<p>●イディオム等（検索）</p>淡い: rather faint 架空太郎著 スミス訳 『灯』(The Lamp ) p. 9");
  assert.deepEqual(r.phrases, [{ source: "淡い", target: "rather faint", citation: "架空太郎著 スミス訳 『灯』(The Lamp) p. 9" }]);
});
test("該当なし", () => assert.equal(parsePage("<div>この辞書では見つかりません。</div>").status, "not_found"));
test("書式が変わったときは本文を返す", () => {
  const r = parsePage("<p>まったく別の書式</p>");
  assert.equal(r.status, "unparsed");
  assert.equal(r.rawText, "まったく別の書式");
});
