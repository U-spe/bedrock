"use strict";

/*
 * Bedrock game path recovery.
 * This file is intentionally stored in /js/.
 * The hosting response must allow the /assets/lessons/ service-worker scope.
 */

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const requestURL = new URL(request.url);
  if (requestURL.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const original = await fetch(request);

    if (original.ok || original.status !== 404) {
      return original;
    }

    const client = event.clientId
      ? await self.clients.get(event.clientId)
      : null;

    if (!client?.url) return original;

    const pageURL = new URL(client.url);

    if (pageURL.origin !== self.location.origin) return original;
    if (!pageURL.pathname.startsWith("/assets/lessons/")) return original;

    const gameDirectory = pageURL.pathname.slice(
      0,
      pageURL.pathname.lastIndexOf("/") + 1
    );

    const pathname = requestURL.pathname;

    // Keep shared Bedrock assets and already-rooted game paths untouched.
    if (
      pathname === "/" ||
      pathname.startsWith("/assets/images/") ||
      pathname.startsWith("/assets/json/") ||
      pathname.startsWith("/assets/lessons/") ||
      pathname.startsWith(gameDirectory)
    ) {
      return original;
    }

    // Retry root-relative game assets from the active game's own directory.
    const relativePath = pathname.replace(/^\/+/, "");
    const fallbackURL = new URL(relativePath, self.location.origin + gameDirectory);
    fallbackURL.search = requestURL.search;
    fallbackURL.hash = "";

    try {
      const fallbackRequest = new Request(fallbackURL.href, request);
      const fallback = await fetch(fallbackRequest);
      return fallback.ok ? fallback : original;
    } catch (error) {
      console.warn("[Bedrock] Game path fallback failed:", fallbackURL.href, error);
      return original;
    }
  })());
});
