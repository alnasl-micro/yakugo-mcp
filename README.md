# yakugo-mcp

『[翻訳訳語辞典](https://www.dictjuggler.net/yakugo/)』を検索するMCPサーバーです。Cloudflare Workersで動きます。提供するツールは`lookup_yakugo`の1つで、訳語、連語の訳、用例、出典を返します。

## デプロイ

Node.js 22.18以降とCloudflareのアカウントが必要です。

1. 依存パッケージを入れ、Cloudflareにログインします。

   ```sh
   npm ci
   npx wrangler login
   ```

2. 設定ファイルのサンプルをコピーします。

   ```sh
   cp wrangler.example.jsonc wrangler.jsonc
   ```

   `wrangler.jsonc`の`CONTACT`に、連絡先のURLまたはメールアドレスを書きます。この値は、辞書サイトへ送るUser-Agentに載ります。`wrangler.jsonc`はGitの管理から外してあります。

3. デプロイします。表示されたURLを控えてください。

   ```sh
   npm run deploy
   ```

4. 認証トークンを作り、Workerに登録します。登録が済むまで、サーバーはすべてのMCPリクエストを拒否します。

   ```sh
   export MCP_TOKEN=$(openssl rand -hex 32)
   printf %s "$MCP_TOKEN" | npx wrangler secret put MCP_TOKEN
   echo "$MCP_TOKEN"   # パスワード管理ソフトなどに保存する
   ```

5. 実際の辞書サイトを検索できることを確かめます。

   ```sh
   node scripts/check.mjs https://yakugo-mcp.<サブドメイン>.workers.dev/mcp
   ```

## `check.mjs`の結果の見方

- 訳語と用例が表示されれば、導入は完了です。
- `HTTP 403`と表示された場合は、辞書サイトがWorkerからのアクセスを拒否しています。User-Agentの偽装やプロキシで回避せず、[運営者](https://www.marlin-arms.com/jpn/aboutus/inquiry.html)に利用の可否を問い合わせてください。
- 「書式を解釈できなかった」と表示された場合は、`src/parse.ts`を実際のHTMLに合わせて直す必要があります。

## クライアントへの登録

Claude Codeでは、次のコマンドで登録します。

```sh
claude mcp add --transport http --scope user yakugo \
  https://yakugo-mcp.<サブドメイン>.workers.dev/mcp \
  --header "Authorization: Bearer $MCP_TOKEN"
```

Claudeのアプリでは、カスタムコネクタとして同じURLを追加します。認証には`No sign-in`を選びます。`Request headers`に`Authorization`を加え、値を`Bearer <トークン>`とします。

ヘッダーを設定できないクライアントでは、`/mcp/<トークン>`の形のURLも使えます。このURLは、パスワードと同じように扱ってください。

## エージェントへの指示の例

サーバーも、ツールを使う場面をエージェントに伝えます。翻訳のたびに確実に使わせたい場合は、CLAUDE.mdやプロジェクトの指示に、次のような指示を加えてください。

```markdown
## 翻訳
英日または日英の翻訳では、まず自分で訳す。直訳調になった一般語や連語は、`lookup_yakugo` で検索する。
用例の文脈が原文に近い訳語だけを参考にする。合うものがなければ採用しない。
専門用語と製品名の確認には使わない。
```

## 辞書サイトへの配慮

- リクエストの間隔を1秒以上空けます。
- 1日のリクエスト数を500件までに制限します。上限は`DAILY_LIMIT`で変更できます。
- 同じ語の検索結果を24時間保存し、再検索のリクエストを減らします。
- 辞書全体を取得する機能は設けていません。

辞書の著作権は、山岡洋一氏の承継者とマーリンアームズ株式会社にあります。サーバーは個人での利用にとどめ、公開や再配布をする場合は、事前に運営者の許諾を得てください。

## 開発

```sh
npm test            # 解析のテスト
npm run typecheck
npm run dev         # .dev.vars に MCP_TOKEN=... を書いておく
```
