# yakugo-mcp

『翻訳訳語辞典』（https://www.dictjuggler.net/yakugo/ ）を検索するMCPサーバー。Cloudflare Workersで動く。導入の手順はREADME.mdにある。

## コマンド

```sh
npm test                    # 解析のテスト（Node.js 22.18以降）
npm run typecheck
npm run dev                 # .dev.vars に MCP_TOKEN=... が必要
npx wrangler deploy --dry-run   # デプロイせずにビルドを確かめる
MCP_TOKEN=... node scripts/check.mjs <URL>/mcp [検索語...]   # 動作中のサーバーを確かめる
```

変更したら、`npm test` と `npm run typecheck` を実行する。`npm run deploy` は、利用者に頼まれたときだけ実行する。

`npm run dev` も実際の辞書サイトに接続する。繰り返し試すときは、模擬のサイトを立て、`npx wrangler dev --var UPSTREAM:http://localhost:<ポート>/` で接続先を替える。

## 構成

- `src/index.ts`: 認証、ツール `lookup_yakugo` の定義、エージェントへの指示（`INSTRUCTIONS`）
- `src/gateway.ts`: 辞書サイトへのリクエスト。Durable Object 1個で、送信の間隔、1日の上限、24時間の一時保存を管理する
- `src/parse.ts`: HTMLの解析
- `src/format.ts`: 結果をMarkdownに整形する

MCPの通信はステートレスで、リクエストごとに `McpServer` を作る。

## 守ること

- 辞書サイトへのリクエストは、必ず `Gateway` を通す。`index.ts` などから直接 `fetch` しない。
- 送信の間隔と1日の上限を緩める変更や、辞書全体を取得する機能の追加は、利用者に確認してから行う。
- 辞書サイトがHTTP 403や429を返しても、User-Agentの偽装やプロキシで回避しない。利用者に伝え、運営者への問い合わせを勧める。
- `MCP_TOKEN` が未設定のときに、リクエストを拒否する動作を保つ。
- トークンをコード、ログ、コミットに含めない。`/mcp/<トークン>` の形のURLも受け付けるため、リクエストのURLを記録しない。
- 辞書の内容は著作物である。テストには実際の検索結果を写さず、架空の訳文と書名を使う。

## 解析の注意点

- `parse.ts` は、ブラウザの表示から推定した書式に基づく。2026年12月22日の時点で、実際のHTMLでは確かめていない。確かめたら、この項目を書き直す。
- タグの構造やclass名に頼らず、次の手掛かりで解析する。
  - 訳語: `../ruigo/?word=` へのリンク
  - 連語の始まり: 「●イディオム等」
  - 1件の終わり: `『書名』(原題) p. 123` の形の出典
  - 該当なし: 「この辞書では見つかりません」
- 出典のない項目や、ページ番号が `chap. 5` の形の項目もある。
- 書式を解釈できないときは `unparsed` として本文を返し、保存しない。空の結果にすると「該当なし」と区別できなくなるため、この動作を保つ。
- 解析を直しても、保存済みの結果は最長24時間残る。確認には、まだ検索していない語を使う。

## 文章

ツールの説明、`INSTRUCTIONS`、エラーメッセージ、READMEは日本語で書く。ツールの説明と `INSTRUCTIONS` は、エージェントがツールを使う場面と訳語の選び方を決めるため、動作を変えたら合わせて直す。