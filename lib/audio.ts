/** All audio (book tracks and German pronunciation clips) is served from its own
 *  Cloudflare Pages project, deployed straight from disk and never committed to git.
 *  Absolute URLs so the reader works from the main site and from any preview build. */
export const AUDIO_BASE = (process.env.NEXT_PUBLIC_AUDIO_BASE ?? 'https://netzwerky-audio.pages.dev').replace(/\/+$/, '')

/** The Kursbuch tracks (a1, a2) are served from a second Pages project, re-encoded to mono 64 kbps so they load on slow
 *  connections. Same /audio/<level>/kb/ paths inside it. Pronunciation clips (/audio/de/) stay on AUDIO_BASE.
 *  Rollback: set NEXT_PUBLIC_BOOK_AUDIO_BASE to the AUDIO_BASE value, or change this default back. */
export const BOOK_AUDIO_BASE = (process.env.NEXT_PUBLIC_BOOK_AUDIO_BASE ?? 'https://netzwerky-audio-64.pages.dev').replace(/\/+$/, '')
const baseFor = (path: string) => (/^\/audio\/(a1|a2)\//.test(path) ? BOOK_AUDIO_BASE : AUDIO_BASE)

/** The second audio project, for books whose clips no longer fit in the first one.
 *  Clips are keyed by their text (/audio/de/<slug>.mp3), not by book, so which host
 *  holds a clip cannot be read from its path. The reader asks the main host first and
 *  asks this one for the same path only when that misses: a clip on the wrong host
 *  costs one request, never a machine voice standing in for the recording. */
export const AUDIO2_BASE = (process.env.NEXT_PUBLIC_AUDIO2_BASE ?? 'https://netzwerky-audio2.pages.dev').replace(/\/+$/, '')

/** the same clip on the second host, or null when the URL is not a /audio/de/ clip */
export function clipFallback(url: string): string | null {
  try {
    const u = new URL(url)
    if (!u.pathname.startsWith('/audio/de/')) return null
    return AUDIO2_BASE + u.pathname
  } catch {
    return null
  }
}

/** Counted so a post-build check can read what actually happened on a real page:
 *  how often the main host missed, and how often the second host answered. */
export const clipStats = { primaryMiss: 0, secondaryHit: 0, secondaryMiss: 0 }

/** Build the URL for an audio path as stored in page data.
 *  Accepts '/audio/a1/kb/x.mp3', 'a1/kb/x.mp3' or a bare 'x.mp3' (relative to `dir`). */
export function audioUrl(path: string, dir?: string): string {
  if (/^https?:\/\//.test(path)) return path
  // a track the site itself carries (the A2 Kursbuch CD2 set, added Dec 6 because the
  // audio host could not take them): same origin, never rewritten to a Pages host
  if (path.startsWith('/site-audio/')) return path
  if (path.startsWith('/audio/')) return baseFor(path) + path
  const base = dir ? (dir.startsWith('/audio/') ? dir : `/audio/${dir}`) : '/audio'
  const full = `${base}/${path}`
  return `${baseFor(full)}${full}`
}

/** Cloudflare Pages serves these mp3s without Range support, so the browser marks
 *  the media unseekable and dragging the player's progress bar restarts the track.
 *  Fetching the file once and playing it from a blob: URL makes it fully seekable.
 *  Falls back to the plain URL when the fetch fails. */
const blobs = new Map<string, string>()
const MAX_BLOBS = 6

export async function seekableSrc(url: string): Promise<string> {
  const hit = blobs.get(url)
  if (hit) return hit
  try {
    const res = await fetch(url)
    if (!res.ok) return url
    const obj = URL.createObjectURL(await res.blob())
    blobs.set(url, obj)
    while (blobs.size > MAX_BLOBS) {
      const oldest = blobs.keys().next().value as string
      const old = blobs.get(oldest)
      blobs.delete(oldest)
      if (old) URL.revokeObjectURL(old)
    }
    return obj
  } catch {
    return url
  }
}
