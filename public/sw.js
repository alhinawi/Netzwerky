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
 * Pages are asked of the network first, so a reader who reloads after a deploy gets the
 * new build and not the copy on the device; the copy on the device answers when the
 * network fails, is too slow, or the host is erroring, and a page on neither ends at
 * /offline instead of the browser's own error page. Assets, scans and the tracks of a
 * downloaded lesson stay cache-first: a tap is never waiting on the network.
 *
 * A cache entry may only hold the kind of file its URL names. A 200 HTML body stored
 * under an .mp3 key makes the player throw Format error and, because this worker is
 * cache-first, it would keep throwing it; so a body of the wrong kind is never stored
 * and a stored one is deleted the moment it is asked for.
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
const OFFLINE = '/offline'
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
          const res = await fetch(new Request(url, { cache: 'reload' }))
          if (!res || !res.ok) continue
          if (res.redirected) {
            // a stored redirect can never answer a navigation: Chrome refuses it and the
            // reader lands on its own error page. So the flag goes before the body is kept,
            // and the entry is a plain 200 under the address that was asked for.
            const headers = new Headers(res.headers)
            headers.delete('content-encoding')
            headers.delete('content-length')
            await cache.put(key(url), new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers }))
          } else {
            await cache.put(key(url), res)
          }
        } catch (e) {
          /* a shell file that failed to cache is fetched again on first use */
        }
      }
      // The new worker waits here instead of taking over. It has its shell cached, so
      // the switch is instant once the page asks for it; until then the old worker keeps
      // answering and the old shell stays where it is, which is what lets a reader sit in
      // an open lesson across a deploy without losing the page under him. The page asks
      // for the switch (message SKIP_WAITING) the next time a reload costs nothing, and
      // components/Pwa.tsx reloads on controllerchange, hash and all.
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
    // the page has found a moment where the reload costs nothing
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
    event.respondWith(navigate(request, event))
    return
  }
  // the client router asks for <route>/index.txt?_rsc=<hash>: the hash changes with
  // every build, so the cached copy is matched without the query
  if (sameOrigin && url.searchParams.has('_rsc')) {
    event.respondWith(rsc(request, url))
    return
  }
  event.respondWith(asset(request, url, event))
})

/** How long a page that is not on the device may take before the offline page
 *  answers instead. Nine seconds, not four: on a slow mobile connection a real page
 *  often needs six, and being told the site is down is worse than waiting. The
 *  instant offline path is only for a browser that already knows it is offline. */
const NAV_TIMEOUT_MS = 9000
/** A page the device already has must never leave the reader in front of a blank screen while a
 *  bad connection times out. It races the network for a moment, enough for a good connection to
 *  win and hand over the new build, and then the copy on the device answers. */
const NAV_TIMEOUT_CACHED_MS = 1750

/** Look a request up in this build first, then in what a downloaded lesson needs, then
 *  anywhere else. A bare caches.match() answers from the oldest cache on the origin, and
 *  after a deploy that is the previous build's shell: on a slow or missing connection the
 *  page then comes back as that older build, with the chunks it names. This build's own
 *  caches are asked first, so a shared URL is always this deploy's file; a lesson keeps
 *  its own files and the shell of the build it was taken from, which are asked next. */
async function lookup(request) {
  const mine = await caches.match(request, { cacheName: SHELL })
  if (mine) return mine
  const run = await caches.match(request, { cacheName: RUNTIME })
  if (run) return run
  const rest = (await caches.keys()).filter((name) => name !== SHELL && name !== RUNTIME)
  const order = [
    ...rest.filter((name) => name.startsWith(LESSON)),
    ...rest.filter((name) => name.startsWith('nw-shell-')),
    ...rest.filter((name) => !name.startsWith(LESSON) && !name.startsWith('nw-shell-')),
  ]
  for (const name of order) {
    const hit = await caches.match(request, { cacheName: name })
    if (hit) return hit
  }
  return undefined
}

async function navigate(request, event) {
  const cached = await lookup(request)
  // no connection: do not wait for a fetch that cannot answer, the copy on the device
  // (or the offline page) answers at once
  if (self.navigator.onLine === false) return cached || offlinePage()
  // a page we cannot show yet may take its time; one we already have may not
  const budget = cached ? NAV_TIMEOUT_CACHED_MS : NAV_TIMEOUT_MS
  const network = fetch(request)
  try {
    const response = await Promise.race([
      network,
      new Promise((resolve) => setTimeout(() => resolve(null), budget)),
    ])
    // too slow to be an answer: the copy on the device serves the page, and the answer that
    // lost the race is stored behind the reader when it lands, so the next navigation is
    // current. It never touches this response: a late answer may not delay or fail the page.
    if (!response) {
      if (cached) {
        const late = network
          .then((after) => { if (after && after.ok && !after.redirected) remember(request, after.clone()) })
          .catch(() => {})
        if (event && typeof event.waitUntil === 'function') event.waitUntil(late)
      }
      return cached || offlinePage()
    }
    if (response.ok) {
      remember(request, response.clone())
      return response
    }
    // the host is failing, not the page: the copy on the device beats a 5xx
    if (response.status >= 500 && cached) return cached
    return response
  } catch (e) {
    return cached || offlinePage()
  }
}

/** A page that is not on the device must never end as the browser's own error page. */
async function offlinePage() {
  try {
    const cached = await lookup(key(OFFLINE))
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
  const cached = await lookup(key(clean))
  const offline = () => new Response('', { status: 503, statusText: 'offline' })
  if (self.navigator.onLine === false) return cached || offline()
  try {
    const response = await fetch(request)
    if (response && response.ok) {
      remember(clean, response.clone())
      return response
    }
    if (cached && (!response || response.status >= 500)) return cached
    return response || offline()
  } catch (e) {
    return cached || offline()
  }
}

/** Which kind of file a URL names: a cached body must be that kind or it is poison. */
function kindOf(url) {
  if (AUDIO.test(url.pathname)) return 'audio'
  if (IMAGE.test(url.pathname)) return 'image'
  return 'other'
}

/** 'good' when the body is the kind its URL names, 'poison' when it is another kind,
 *  'unknown' when the response hides its headers (an opaque one) and nothing can be
 *  judged. Only 'good' is ever stored; only 'poison' is ever thrown away. */
function kindCheck(kind, response) {
  if (kind === 'other') return 'good'
  if (!response || response.type === 'opaque') return 'unknown'
  const type = (response.headers.get('content-type') || '').toLowerCase()
  if (!type) return 'unknown'
  return type.startsWith(kind === 'audio' ? 'audio/' : 'image/') ? 'good' : 'poison'
}

/** Delete a stored body from every cache it lives in, a downloaded lesson's included:
 *  a lesson keeps a track of its own, and a poisoned copy there fails the same way. */
async function purge(request) {
  for (const name of await caches.keys()) {
    try {
      const cache = await caches.open(name)
      if (await cache.match(request)) await cache.delete(request)
    } catch (e) {
      /* a cache that cannot be read holds nothing to purge */
    }
  }
}

/** Two bodies are the same recording when every byte matches: a re-encode can keep the
 *  same length and change the bytes, so length alone cannot answer this. */
async function sameBody(a, b) {
  try {
    const [x, y] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()])
    if (x.byteLength !== y.byteLength) return false
    const left = new Uint8Array(x)
    const right = new Uint8Array(y)
    for (let i = 0; i < left.length; i += 1) if (left[i] !== right[i]) return false
    return true
  } catch (e) {
    return false
  }
}

/** Put the server's body where the old one was stored, in every cache it lives in, a
 *  downloaded lesson's included, so the copy kept for offline use is the recording the
 *  host serves now and not a second stale one. Nothing is written when the bytes match. */
async function replaceStored(request, response) {
  const stored = await lookup(request)
  if (stored && (await sameBody(stored.clone(), response.clone()))) return
  let inRuntime = false
  for (const name of await caches.keys()) {
    const cache = await caches.open(name)
    if (!(await cache.match(request))) continue
    if (name === RUNTIME) {
      inRuntime = true
      await cache.delete(request)
    } else {
      await cache.put(request, response.clone())
    }
  }
  if (inRuntime || !(await lookup(request))) await remember(request, response.clone(), new URL(request.url))
}

/** Ask the host for the track and keep the answer if it really is audio. The audio host
 *  answers with cache-control must-revalidate and an ETag, so the browser revalidates its
 *  own copy first and an unchanged recording costs a conditional request, not a download. */
async function fetchTrack(request) {
  try {
    const response = await fetch(request)
    if (!response) return null
    const verdict = kindCheck('audio', response)
    if (response.status === 200 && verdict === 'good') {
      await replaceStored(request, response.clone())
      return response
    }
    // a media element asks without CORS, so its answer is opaque and its headers cannot
    // be read: it is the host's own body and it is what plays, but it is never stored
    if (response.type === 'opaque' && response.status === 0) return response
  } catch (e) {
    /* offline, or the host answered with something that is not a recording */
  }
  return null
}

/** A good stored track starts playing at once, so a tap is never waiting on the network;
 *  the host is asked in the background and the stored copy is replaced everywhere when the
 *  recording has changed. A track that is not stored, or whose stored body is the wrong
 *  kind, goes to the network first: there the cache has nothing worth the wait. */
async function audioAsset(request, url, event) {
  const hit = await lookup(request)
  if (hit) {
    if (kindCheck('audio', hit) === 'poison') {
      await purge(request)
      return (await fetchTrack(request)) || fallback(url)
    }
    if (event && typeof event.waitUntil === 'function') event.waitUntil(fetchTrack(request).catch(() => {}))
    return hit
  }
  return (await fetchTrack(request)) || fallback(url)
}

async function asset(request, url, event) {
  const kind = kindOf(url)
  if (kind === 'audio') return audioAsset(request, url, event)
  const hit = await lookup(request)
  if (hit) {
    if (kindCheck(kind, hit) !== 'poison') return hit
    await purge(request)
  }
  try {
    const response = await fetch(request)
    if (response && response.status === 200 && kindCheck(kind, response) === 'good') remember(request, response.clone(), url)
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
