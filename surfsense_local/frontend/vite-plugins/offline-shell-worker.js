// Filled in by offline-shell.ts. Holds the app's own files only: no reply from
// the API or the sign-in ever reaches a cache.
const FILES = new Map(__FILES__)
const PREFIX = "surfsense-shell-"
const CACHE = `${PREFIX}__VERSION__`

self.addEventListener("install", (event) => {
  // One failed or altered file fails the whole version, and the last one stays.
  // It waits for the open pages to close, so none changes version midway.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(
          [...FILES].map(
            ([path, integrity]) =>
              new Request(path, { integrity, cache: "no-cache" })
          )
        )
      )
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(PREFIX) && name !== CACHE)
            .map((name) => caches.delete(name))
        )
      )
  )
})

self.addEventListener("fetch", (event) => {
  const { origin, pathname } = new URL(event.request.url)
  if (event.request.method !== "GET") return
  if (origin !== self.location.origin || !FILES.has(pathname)) return
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(pathname))
      .then((kept) => kept ?? fetch(event.request))
  )
})
