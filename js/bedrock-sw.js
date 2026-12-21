// Scramjet's controller service-worker bundle must be loaded as a classic script.
try {
  importScripts("/controller/controller.sw.js");
} catch (error) {
  console.error("[Bedrock SW] Could not load /controller/controller.sw.js", error);
  throw error;
}

self.addEventListener("fetch", (event) => {
  if (self.$scramjetController && self.$scramjetController.shouldRoute(event)) {
    event.respondWith(self.$scramjetController.route(event));
  }
});

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
