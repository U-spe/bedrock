const http = require("node:http");
const WebSocket = require("ws");

const UPSTREAM_WISP = "wss://bedrock-proxy-512242.subhub.tr/wisp/";

const server = http.createServer((req, res) => {
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Not found");
});

const wss = new WebSocket.WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

server.on("upgrade", (request, socket, head) => {
  const pathname = new URL(request.url || "/", "http://localhost").pathname;
  if (pathname !== "/api/wisp") {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (client) => {
    const upstream = new WebSocket(UPSTREAM_WISP, {
      handshakeTimeout: 12000,
      perMessageDeflate: false
    });

    let closed = false;
    const closeBoth = (code = 1000, reason = Buffer.alloc(0)) => {
      if (closed) return;
      closed = true;
      if (client.readyState === WebSocket.OPEN || client.readyState === WebSocket.CONNECTING) {
        try { client.close(code, reason); } catch {}
      }
      if (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING) {
        try { upstream.close(code, reason); } catch {}
      }
    };

    client.on("message", (data, isBinary) => {
      if (upstream.readyState === WebSocket.OPEN) {
        upstream.send(data, { binary: isBinary });
      }
    });

    upstream.on("message", (data, isBinary) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data, { binary: isBinary });
      }
    });

    client.on("close", (code, reason) => closeBoth(code, reason));
    upstream.on("close", (code, reason) => closeBoth(code, reason));
    client.on("error", () => closeBoth(1011));
    upstream.on("error", () => closeBoth(1011));

    upstream.on("open", () => {
      if (client.readyState !== WebSocket.OPEN) closeBoth(1001);
    });
  });
});

module.exports = server;
