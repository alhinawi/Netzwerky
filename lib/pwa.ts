/** Client helpers for the installed app: registering the worker, asking it which
 *  build is live, and downloading one lesson (pages, scans, audio) into its own
 *  cache so it opens with no network.
 *
 *  A lesson download is all or nothing: if any file fails the cache is dropped
 *  again, so a half-downloaded lesson can never look downloaded. */

export type Lesson = { n: string; first: number; last: number; files: string[]; bytes: number }
export type LessonManifest = { book: string; lessons: Lesson[] }
export type LessonMeta = { book: string; n: string; build: string | null; files: number; bytes: number; at: number }

const META = '/__nw-meta'

/** Cache keys are absolute: a relative string throws in the Request constructor. */
const metaKey = () => new URL(META, window.location.origin).href
const PREFIX = 'nw-lesson-'

export const swSupported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'caches' in window

export const lessonCacheName = (book: string, n: string) => `${PREFIX}${book}-${n}`

const manifests = new Map<string, Promise<LessonManifest | null>>()

/** The lesson list of one book, as the build wrote it (out/offline/<book>.json). */
export function loadManifest(book: string): Promise<LessonManifest | null> {
  const hit = manifests.get(book)
  if (hit) return hit
  const job = fetch(`/offline/${book}.json`, { cache: 'no-cache' })
    .then((r) => (r.ok ? (r.json() as Promise<LessonManifest>) : null))
    .catch(() => null)
  manifests.set(book, job)
  return job
}

/** The build id of the worker that controls this page. Null when no worker is in
 *  charge yet (first visit), which the download button treats as "not ready". */
export async function activeBuild(): Promise<string | null> {
  if (!swSupported()) return null
  const controller = navigator.serviceWorker.controller
  if (!controller) return null
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const timer = setTimeout(() => resolve(null), 1500)
    channel.port1.onmessage = (event) => {
      clearTimeout(timer)
      resolve(typeof event.data?.build === 'string' ? event.data.build : null)
    }
    try {
      controller.postMessage({ type: 'GET_BUILD' }, [channel.port2])
    } catch {
      clearTimeout(timer)
      resolve(null)
    }
  })
}

export async function lessonMeta(book: string, n: string): Promise<LessonMeta | null> {
  if (!swSupported()) return null
  try {
    if (!(await caches.has(lessonCacheName(book, n)))) return null
    const cache = await caches.open(lessonCacheName(book, n))
    const stored = await cache.match(metaKey())
    if (!stored) return null
    const meta = (await stored.json()) as LessonMeta
    return meta && typeof meta.bytes === 'number' ? meta : null
  } catch {
    return null
  }
}

/** Every downloaded lesson of one book, keyed by lesson number. */
export async function bookDownloads(book: string): Promise<Record<string, LessonMeta>> {
  const out: Record<string, LessonMeta> = {}
  if (!swSupported()) return out
  try {
    const names = await caches.keys()
    for (const name of names) {
      if (!name.startsWith(`${PREFIX}${book}-`)) continue
      const n = name.slice(`${PREFIX}${book}-`.length)
      const meta = await lessonMeta(book, n)
      if (meta) out[n] = meta
    }
  } catch {
    /* a cache list that cannot be read reads as "nothing downloaded" */
  }
  return out
}

async function grab(url: string): Promise<Response> {
  let lastError: unknown = null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, { cache: 'no-cache' })
      if (response.ok || response.type === 'opaque') return response
      lastError = new Error(`${response.status} ${url}`)
      // 404 will not fix itself: no point in three tries
      if (response.status === 404) break
    } catch (error) {
      lastError = error
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)))
  }
  throw lastError instanceof Error ? lastError : new Error(`failed ${url}`)
}

export type Progress = { done: number; total: number; bytes: number }

/** Fetch every file of one lesson into its own cache, then record what it cost.
 *  Throws (and leaves nothing behind) if a file cannot be fetched. */
export async function downloadLesson(book: string, n: string, files: string[], onProgress?: (p: Progress) => void): Promise<LessonMeta> {
  if (!swSupported()) throw new Error('no service worker')
  await navigator.serviceWorker.ready
  const build = await activeBuild()
  const name = lessonCacheName(book, n)
  await caches.delete(name)
  const cache = await caches.open(name)
  const queue = [...files]
  let done = 0
  let bytes = 0
  const total = files.length
  const worker = async () => {
    for (;;) {
      const url = queue.shift()
      if (!url) return
      const response = await grab(url)
      const copy = response.clone()
      let size = Number(response.headers.get('content-length') || 0)
      if (!size) {
        try {
          size = (await copy.blob()).size
        } catch {
          size = 0
        }
      }
      await cache.put(url, response)
      done += 1
      bytes += size
      onProgress?.({ done, total, bytes })
    }
  }
  let meta: LessonMeta
  try {
    await Promise.all(Array.from({ length: 4 }, worker))
    meta = { book, n, build, files: done, bytes, at: Date.now() }
    await cache.put(metaKey(), new Response(JSON.stringify(meta), { headers: { 'content-type': 'application/json' } }))
  } catch (error) {
    // all or nothing: a lesson that lost a file must not look downloaded
    await caches.delete(name)
    throw error
  }
  return meta
}

export async function removeLesson(book: string, n: string): Promise<void> {
  if (!swSupported()) return
  await caches.delete(lessonCacheName(book, n))
}

export const offlineChanged = 'nw-offline-changed'
export const announceChange = () => {
  try {
    window.dispatchEvent(new Event(offlineChanged))
  } catch {
    /* no window, nothing to tell */
  }
}

/** "12 ميجا" is the number the reader sees; keep it short, one decimal at most. */
export function mb(bytes: number): string {
  const value = bytes / (1024 * 1024)
  if (!value) return '0'
  return value >= 10 ? String(Math.round(value)) : value.toFixed(1)
}
