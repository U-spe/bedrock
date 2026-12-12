"use strict";

self.addEventListener("install", event => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const requestURL = new URL(request.url);
  if (requestURL.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const original = await fetch(request);
    if (original.ok || original.status !== 404) return original;

    const client = await self.clients.get(event.clientId);
    if (!client?.url) return original;

    const pageURL = new URL(client.url);
    if (pageURL.origin !== self.location.origin) return original;

    if (!/\/assets\/lessons\/(?:sky|mac)\//.test(pageURL.pathname)) return original;
    const gameDirectory = pageURL.pathname.slice(
      0,
      pageURL.pathname.lastIndexOf("/") + 1
    );

    const pathname = requestURL.pathname;
    if (
      pathname === "/" ||
      pathname.startsWith("/assets/lessons/") ||
      pathname.startsWith("/assets/images/")
    ) return original;

    const localURL = new URL(gameDirectory + pathname.replace(/^\\//, ""), self.location.origin);
    localURL.search = requestURL.search;

    const fallback = await fetch(new Request(localURL.href, request));
    return fallback.ok ? fallback : original;
  })());
});
