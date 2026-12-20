const http = require("node:http");
const WebSocket = require("ws");

const UPSTREAM_WISP = "wss://bedrock-proxy-512242.subhub.tr/wisp/";

const server = http.createServer((req, res) => {
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Not found");
});

const wss = new WebSocket.WebSocketServer({
  noServer: true,
  maxPayload: 16 * 1024 * 1024
});

function buildUpstreamUrl(requestUrl) {
  const parsed = new URL(requestUrl || "/", "http://localhost");
  const upstreamUrl = new URL(UPSTREAM_WISP);
  const subPath = parsed.pathname.replace(/^\/api\/wisp\/?/, "");
  if (subPath) {
    upstreamUrl.pathname = upstreamUrl.pathname.replace(/\/?$/, "/") + subPath;
  }
  upstreamUrl.search = parsed.search;
  return upstreamUrl.toString();
}

function safeClose(ws, code, reason) {
  if (!ws) return;
  if (ws.readyState !== WebSocket.OPEN && ws.readyState !== WebSocket.CONNECTING) return;
  const validCode =
    typeof code === "number" &&
    code >= 1000 &&
    code <= 4999 &&
    code !== 1004 &&
    code !== 1005 &&
    code !== 1006 &&
    code !== 1015
      ? code
      : 1000;
  try {
    ws.close(validCode, reason);
  } catch {
    try { ws.terminate(); } catch {}
  }
}

server.on("upgrade", (request, socket, head) => {
  const parsed = new URL(request.url || "/", "http://localhost");
  if (parsed.pathname !== "/api/wisp" && !parsed.pathname.startsWith("/api/wisp/")) {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (client) => {
    const protocolsHeader = request.headers["sec-websocket-protocol"];
    const protocols = protocolsHeader
      ? protocolsHeader.split(",").map((p) => p.trim()).filter(Boolean)
      : [];

    const upstreamUrl = buildUpstreamUrl(request.url);
    const upstream = new WebSocket(upstreamUrl, protocols, {
      handshakeTimeout: 12000,
      perMessageDeflate: false,
      maxPayload: 16 * 1024 * 1024,
      headers: {
        Origin: "https://bedrock-proxy-512242.subhub.tr",
        "User-Agent": request.headers["user-agent"] || "Bedrock-Wisp-Relay/1.0"
      }
    });

    const pendingQueue = [];
    let closed = false;

    const closeBoth = (code = 1000, reason) => {
      if (closed) return;
      closed = true;
      pendingQueue.length = 0;
      safeClose(client, code, reason);
      safeClose(upstream, code, reason);
    };

    const flushPending = () => {
      while (pendingQueue.length > 0 && upstream.readyState === WebSocket.OPEN) {
        const { data, isBinary } = pendingQueue.shift();
        upstream.send(data, { binary: isBinary });
      }
    };

    client.on("message", (data, isBinary) => {
      if (upstream.readyState === WebSocket.OPEN) {
        upstream.send(data, { binary: isBinary });
      } else if (upstream.readyState === WebSocket.CONNECTING && pendingQueue.length < 256) {
        pendingQueue.push({ data, isBinary });
      }
    });

    upstream.on("message", (data, isBinary) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data, { binary: isBinary });
      }
    });

    upstream.on("open", () => {
      if (client.readyState !== WebSocket.OPEN) {
        closeBoth(1001);
        return;
      }
      flushPending();
    });

    client.on("close", (code, reason) => closeBoth(code, reason));
    upstream.on("close", (code, reason) => closeBoth(code, reason));
    client.on("error", () => closeBoth(1011));
    upstream.on("error", () => closeBoth(1011));
  });
});

module.exports = server;
