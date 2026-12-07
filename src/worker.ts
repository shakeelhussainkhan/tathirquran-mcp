import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { buildServer } from "./server.js";

/**
 * Cloudflare Workers entry — same tools as the Node server (src/index.ts),
 * served over the Web-standard Streamable HTTP transport.
 *
 * Routes: POST /mcp (also mounted at the root path for registry checkers),
 * GET / (info page), GET /health.
 * Bindings: SUPABASE_ANON_KEY (secret), SUPABASE_URL (var, optional).
 */

const INFO_HTML = `<!doctype html><title>TathirQuran MCP Server</title>
<h1>TathirQuran MCP Server</h1>
<p>Free, read-only access to the Holy Quran with Shia scholarly translations
(M.H. Shakir, Muhammad Sarwar, Mahdi Ilahi Ghomshei, Zeeshan Haider Jawadi,
Abu Muhammad Naqvi), Majma' al-Bayan tafsir, Nahjul Balagha sayings,
Ja'fari prayer times and the Wiladat &amp; Shahadat calendar.</p>
<p>MCP endpoint: <code>POST /mcp</code> (Streamable HTTP, no auth).</p>
<p>By <a href="https://tathirquran.com">TathirQuran</a> — a free app with no ads and no accounts.</p>`;

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/" && request.method === "GET") {
      return new Response(INFO_HTML, {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
    if (url.pathname === "/health") {
      return Response.json({ ok: true });
    }
    if (url.pathname === "/mcp" || url.pathname === "/") {
      if (request.method !== "POST") {
        return Response.json(
          { jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null },
          { status: 405 },
        );
      }
      const server = buildServer();
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      return transport.handleRequest(request);
    }
    return Response.json({ error: "not found" }, { status: 404 });
  },
};
