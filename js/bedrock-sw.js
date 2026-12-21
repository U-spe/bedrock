importScripts("/controller/controller.sw.js?v=3.0.0-alpha.1");

self.addEventListener("fetch", (event) => {
  const controller = self.$scramjetController;
  if (controller && controller.shouldRoute(event)) {
    event.respondWith(controller.route(event));
  }
});

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
