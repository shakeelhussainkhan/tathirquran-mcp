import { createServer } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { buildServer } from "./server.js";

/**
 * TathirQuran MCP server — stateless Streamable HTTP transport.
 * POST /mcp accepts JSON-RPC; GET / returns a small human-readable page.
 * No auth: all content is public and read-only.
 */

const PORT = Number(process.env.PORT ?? 8787);

// Minimal per-IP rate limit (protects the free data sources behind us).
const hits = new Map<string, { count: number; reset: number }>();
const LIMIT = 120; // requests per minute per IP
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const slot = hits.get(ip);
  if (!slot || now > slot.reset) {
    hits.set(ip, { count: 1, reset: now + 60000 });
    return false;
  }
  slot.count += 1;
  return slot.count > LIMIT;
}

const httpServer = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

  if (url.pathname === "/" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<!doctype html><title>TathirQuran MCP Server</title>
<h1>TathirQuran MCP Server</h1>
<p>Free, read-only access to the Holy Quran with Shia scholarly translations
(M.H. Shakir, Muhammad Sarwar, Mahdi Ilahi Ghomshei, Zeeshan Haider Jawadi,
Abu Muhammad Naqvi), Majma' al-Bayan tafsir, Nahjul Balagha sayings,
Ja'fari prayer times and the Wiladat &amp; Shahadat calendar.</p>
<p>MCP endpoint: <code>POST /mcp</code> (Streamable HTTP, no auth).</p>
<p>By <a href="https://tathirquran.com">TathirQuran</a> — a free app with no ads and no accounts.</p>`);
    return;
  }

  if (url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (url.pathname !== "/mcp") {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
    return;
  }

  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.socket.remoteAddress ?? "unknown";
  if (rateLimited(ip)) {
    res.writeHead(429, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "rate limited" }));
    return;
  }

  if (req.method !== "POST") {
    res.writeHead(405, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null }));
    return;
  }

  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", async () => {
    try {
      const parsed = JSON.parse(body);
      const server = buildServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on("close", () => {
        transport.close();
        server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, parsed);
    } catch {
      if (!res.headersSent) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32700, message: "Parse error" }, id: null }));
      }
    }
  });
});

httpServer.listen(PORT, () => {
  console.log(`TathirQuran MCP server listening on :${PORT} (POST /mcp)`);
});
