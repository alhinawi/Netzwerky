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
 * the device falls back to /offline instead of the browser's error page.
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
const SHELLMETA = '/__nw-shell-meta'
// cache keys are absolute URLs: a bare path throws in the Request constructor
const key = (path) => new URL(path, self.location.origin).href
const LESSON = 'nw-lesson-'
/** Files whose URL carries their content hash: a build that does not change one keeps
 *  its name, so the previous build's copy is the same bytes and is reused without a
 *  request. Everything else (pages, manifest, glossary, icons) is re-fetched, and with
 *  the browser's own cache in front of it an unchanged file answers 304, not its body. */
const IMMUTABLE = /^\/_next\/static\//
const OFFLINE = '/offline'
const RUNTIME_MAX = 80 * 1024 * 1024
const MAX_ENTRY = 8 * 1024 * 1024
const IMAGE = /\.(png|jpe?g|webp|gif|svg|avif|ico)$/i
const AUDIO = /\.(mp3|m4a|ogg|wav)$/i
const PIXEL = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), (c) => c.charCodeAt(0))

/** When a shell was installed. A shell written by this version carries the time in its
 *  own meta entry; a shell from an older version falls back to the Date header of the
 *  page it stored, which every shell has. Sorting cache names instead would sort by
 *  build hash, which says nothing about age, and the predecessor has to be the build
 *  before this one in time: it is what the failed-fetch fallback copies a page from. */
async function shellStamp(name) {
  const cache = await caches.open(name)
  const meta = await cache.match(key(SHELLMETA))
  if (meta) {
    try {
      const data = await meta.json()
      if (data && data.at) return data.at
    } catch (e) {
      /* an unreadable meta entry falls back to the stored page's date */
    }
  }
  const page = await cache.match(key('/'))
  const date = page && page.headers.get('date')
  const at = date ? Date.parse(date) : NaN
  return Number.isFinite(at) ? at : 0
}

/** The shell this build follows: the newest older shell by install time, ties broken by
 *  name so two shells stamped in the same millisecond still resolve the same way. */
async function predecessor() {
  const names = (await caches.keys()).filter((n) => n.startsWith('nw-shell-') && n !== SHELL)
  const stamped = []
  for (const name of names) stamped.push({ name, at: await shellStamp(name) })
  stamped.sort((a, b) => b.at - a.at || (a.name < b.name ? 1 : -1))
  return stamped.length ? caches.open(stamped[0].name) : null
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL)
      // the shell before this one in time is this build's predecessor: what did not
      // change is copied from it instead of being downloaded again on every deploy
      const prev = await predecessor()
      // one at a time: a single 404 must not throw away the whole shell
      for (const url of PRECACHE) {
        try {
          const before = prev ? await prev.match(key(url)) : null
          if (before && IMMUTABLE.test(url)) {
            await cache.put(key(url), before)
            continue
          }
          const res = await fetch(url)
          if (!res || !res.ok) {
            if (before) await cache.put(key(url), before)
            continue
          }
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
      // this shell's own install time, so the next build can tell which shell came before it
      await cache.put(
        key(SHELLMETA),
        new Response(JSON.stringify({ build: BUILD, at: Date.now() }), {
          headers: { 'content-type': 'application/json' },
        }),
      )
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
  event.respondWith(asset(request, url, event))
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
  const stored = await caches.match(request)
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
  if (inRuntime || !(await caches.match(request))) await remember(request, response.clone(), new URL(request.url))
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
  const hit = await caches.match(request)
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
  const hit = await caches.match(request)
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
