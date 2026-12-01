/* Minimal service worker so the app meets installability criteria.
 * Network-first: we do not cache authenticated app shells aggressively. */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
