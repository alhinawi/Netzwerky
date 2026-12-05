/* Netzwerky service worker.
 *
 * Two jobs: keep the app shell (library, book pages, guide, icons, JS, transcripts)
 * on the device so the site opens with no network, and serve the pages, scans and
 * audio of the lessons the reader downloaded.
 *
 * scripts/build-sw.mjs fills BUILD and PRECACHE at deploy time. Everything else is
 * cached as it is used, inside a budget, so a long reading session cannot fill the
 * phone: the shell is a few MB, a downloaded lesson is the book pages of that
 * chapter plus its tracks, and opportunistic caching stops at RUNTIME_MAX.
 *
 * Nothing here talks to the network for a downloaded lesson: a page that is not on
 * the device falls back to /offline.html instead of the browser's error page.
 */

const BUILD = '__NW_BUILD__'
const PRECACHE = __NW_PRECACHE__

const SHELL = 'nw-shell-' + BUILD
const RUNTIME = 'nw-runtime-' + BUILD
const INDEX = '/__nw-runtime-index'
const META = '/__nw-meta'
// cache keys are absolute URLs: a bare path throws in the Request constructor
const key = (path) => new URL(path, self.location.origin).href
const LESSON = 'nw-lesson-'
const OFFLINE = '/offline.html'
const RUNTIME_MAX = 80 * 1024 * 1024
const MAX_ENTRY = 8 * 1024 * 1024
const IMAGE = /\.(png|jpe?g|webp|gif|svg|avif|ico)$/i
const AUDIO = /\.(mp3|m4a|ogg|wav)$/i
const PIXEL = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), (c) => c.charCodeAt(0))

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL)
      // one at a time: a single 404 must not throw away the whole shell
      for (const url of PRECACHE) {
        try {
          await cache.add(new Request(url, { cache: 'reload' }))
        } catch (e) {
          /* a shell file that failed to cache is fetched again on first use */
        }
      }
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      // a downloaded lesson carries the build it was taken from: keep that build's
      // shell, or its pages would ask for JS chunks this deploy no longer has
      const keep = new Set([SHELL, RUNTIME])
      for (const name of names) {
        if (!name.startsWith(LESSON)) continue
        try {
          const cache = await caches.open(name)
          const meta = await cache.match(key(META))
          if (!meta) continue
          const data = await meta.json()
          if (data && data.build) keep.add('nw-shell-' + data.build)
        } catch (e) {
          /* an unreadable lesson cache keeps nothing alive */
        }
      }
      await Promise.all(
        names
          .filter((name) => (name.startsWith('nw-shell-') || name.startsWith('nw-runtime-')) && !keep.has(name))
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  const data = event.data || {}
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting()
    return
  }
  if (data.type === 'GET_BUILD') {
    const port = event.ports && event.ports[0]
    if (port) port.postMessage({ build: BUILD })
  }
})

/** The build id of the worker that is serving this page: a lesson download records
 *  it so a later deploy knows this download still needs its shell. */
async function buildId() {
  return BUILD
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  let url
  try {
    url = new URL(request.url)
  } catch (e) {
    return
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return

  const sameOrigin = url.origin === self.location.origin
  // accounts and progress need the network; a failure there must not look like a page
  if (sameOrigin && url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(navigate(request))
    return
  }
  // the client router asks for <route>/index.txt?_rsc=<hash>: the hash changes with
  // every build, so the cached copy is matched without the query
  if (sameOrigin && url.searchParams.has('_rsc')) {
    event.respondWith(rsc(request, url))
    return
  }
  event.respondWith(asset(request, url))
})

/** How long a page that is not on the device may take before the offline page
 *  answers instead. Nine seconds, not four: on a slow mobile connection a real page
 *  often needs six, and being told the site is down is worse than waiting. The
 *  instant offline path is only for a browser that already knows it is offline. */
const NAV_TIMEOUT_MS = 9000

async function navigate(request) {
  const hit = await caches.match(request)
  if (hit) return hit
  // no connection: do not wait for a fetch that cannot answer, go straight to the
  // offline page (a browser that gives up first shows its own error instead)
  if (self.navigator.onLine === false) return offlinePage()
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((resolve) => setTimeout(() => resolve(null), NAV_TIMEOUT_MS)),
    ])
    if (!response) return offlinePage()
    if (response.ok) remember(request, response.clone())
    return response
  } catch (e) {
    return offlinePage()
  }
}

/** A page that is not on the device must never end as the browser's own error page. */
async function offlinePage() {
  try {
    const cached = await caches.match(key(OFFLINE))
    if (cached) return cached
  } catch (e) {
    /* fall through to the built-in page */
  }
  return new Response(
    '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Netzwerky · offline</title><body style="font-family:system-ui;padding:24px;line-height:1.7">' +
      '<h1 style="font-size:18px">مفيش نت، والصفحة دي مش متحمّلة</h1>' +
      '<p>افتح المكتبة واختار درس محمّل (جنبه علامة ✓) عشان يفتح من غير نت.</p>' +
      '<p><a href="/library/" style="color:#D7344F;font-weight:700">المكتبة · Bibliothek</a></p></body></html>',
    { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } },
  )
}

async function rsc(request, url) {
  const clean = url.origin + url.pathname
  const hit = await caches.match(key(clean))
  if (hit) return hit
  try {
    const response = await fetch(request)
    if (response && response.ok) remember(clean, response.clone())
    return response
  } catch (e) {
    return new Response('', { status: 503, statusText: 'offline' })
  }
}

async function asset(request, url) {
  const hit = await caches.match(request)
  if (hit) return hit
  try {
    const response = await fetch(request)
    if (response && (response.ok || response.type === 'opaque')) remember(request, response.clone(), url)
    return response
  } catch (e) {
    return fallback(url)
  }
}

function fallback(url) {
  if (IMAGE.test(url.pathname)) {
    return new Response(PIXEL, { status: 200, headers: { 'content-type': 'image/gif', 'content-length': String(PIXEL.length) } })
  }
  return new Response('', { status: 503, statusText: 'offline', headers: { 'content-type': AUDIO.test(url.pathname) ? 'audio/mpeg' : 'text/plain' } })
}

/** Cache writes are serialised: the index of the runtime cache is read, trimmed and
 *  written again, and two parallel writes would lose an entry. */
let writing = Promise.resolve()
function remember(request, response, url) {
  writing = writing.then(() => store(request, response, url)).catch(() => {})
  return writing
}

async function store(request, response, url) {
  const target = url || new URL(typeof request === 'string' ? request : request.url)
  if (target.pathname === INDEX || target.pathname === META) return
  let size = Number(response.headers.get('content-length') || 0)
  if (!size) {
    try {
      size = (await response.clone().blob()).size
    } catch (e) {
      size = 0
    }
  }
  if (size > MAX_ENTRY) return
  const cache = await caches.open(RUNTIME)
  let index = []
  try {
    const stored = await cache.match(key(INDEX))
    if (stored) index = await stored.json()
  } catch (e) {
    index = []
  }
  if (!Array.isArray(index)) index = []
  index = index.filter((entry) => entry && entry.u !== target.href)
  index.push({ u: target.href, s: size, t: Date.now() })
  let total = index.reduce((sum, entry) => sum + (entry.s || 0), 0)
  while (total > RUNTIME_MAX && index.length > 1) {
    const oldest = index.shift()
    total -= oldest.s || 0
    try {
      await cache.delete(oldest.u)
    } catch (e) {
      /* already gone */
    }
  }
  await cache.put(typeof request === 'string' ? new Request(key(request)) : request, response)
  await cache.put(key(INDEX), new Response(JSON.stringify(index), { headers: { 'content-type': 'application/json' } }))
}

// kept for the page: a lesson download asks the active worker which build it is
self.buildId = buildId
