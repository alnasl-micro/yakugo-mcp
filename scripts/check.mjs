// 使い方: MCP_TOKEN=... node scripts/check.mjs https://yakugo-mcp.<subdomain>.workers.dev/mcp [検索語...]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const [url, ...words] = process.argv.slice(2);
const client = new Client({ name: "check", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(url), {
  requestInit: { headers: { Authorization: `Bearer ${process.env.MCP_TOKEN}` } },
}));
console.log("tools:", (await client.listTools()).tools.map((t) => t.name).join(", "));
const res = await client.callTool({
  name: "lookup_yakugo",
  arguments: { queries: words.length ? words : ["subtle", "take place", "さりげない"], limit: 5 },
});
console.log(res.content[0].text);
await client.close();
process.exitCode = res.isError ? 1 : 0;
