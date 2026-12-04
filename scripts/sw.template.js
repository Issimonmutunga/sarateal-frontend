// Sarateal service worker: makes the app open without a connection.
//
// This file is a template. `scripts/prerender.ts` fills in the two
// placeholders below and writes the result to `dist/sw.js` on every build.
//
// What it does, and deliberately does not do:
//   * Only same-origin GET requests for the app's own files are handled.
//     Calls to the API, map tiles, geocoding and the live socket are never
//     intercepted, cached or stored.
//   * Pages are fetched from the network first, so a new release is picked up
//     on the next visit. The cached copy is only used when the network fails
//     or is too slow.
//   * Files under /assets/ carry a content hash in their name and never
//     change, so they are served from the cache straight away.
//   * No records, tokens or messages ever pass through here: those live in
//     IndexedDB and are untouched by this cache.

const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;

const CACHE = `sarateal-${VERSION}`;
const NAVIGATION_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // One file failing (a blip mid-install) must not lose the rest.
      .then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(new Request(url, { cache: "reload" })))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => name.startsWith("sarateal-") && name !== CACHE).map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function shellPath(pathname) {
  const trimmed = pathname.replace(/(\.html|\/)$/, "");

  return trimmed === "" || trimmed === "/index" ? "/" : trimmed;
}

async function cachedShell(request) {
  const cache = await caches.open(CACHE);
  const path = shellPath(new URL(request.url).pathname);

  // Any shell can render any route: the app reads the address itself.
  return (await cache.match(path)) ?? (await cache.match("/app")) ?? (await cache.match("/"));
}

async function navigate(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NAVIGATION_TIMEOUT_MS);

  try {
    const response = await fetch(request, { signal: controller.signal });

    if (response.ok) {
      const cache = await caches.open(CACHE);
      const path = shellPath(new URL(request.url).pathname);

      if (PRECACHE.includes(path)) {
        await cache.put(path, response.clone());
      }
    }

    return response;
  } catch (error) {
    const shell = await cachedShell(request);

    if (shell) {
      return shell;
    }

    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);

  if (hit) {
    return hit;
  }

  const response = await fetch(request);

  if (response.ok) {
    await cache.put(request, response.clone());
  }

  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  const refresh = fetch(request)
    .then((response) => {
      if (response.ok) {
        void cache.put(request, response.clone());
      }

      return response;
    })
    .catch(() => undefined);

  return hit ?? (await refresh) ?? Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(navigate(request));
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (url.pathname.startsWith("/icons/") || url.pathname.startsWith("/images/") || url.pathname === "/favicon.svg" || url.pathname === "/manifest.webmanifest") {
    event.respondWith(staleWhileRevalidate(request));
  }
});
