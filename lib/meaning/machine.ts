// On-demand translation of a page's German text into the reader's language.
//
// Curated glosses stay the first choice and the Arabic ones ship with the pages.
// English and German have no curated glosses yet, so they come from a machine
// translation that is cached on the device: the same word is translated once and
// every later tap is instant, including after a reload. Nothing here writes into
// the curated data.

export type MeaningLang = 'ar' | 'en' | 'de'

/** where the reader's choice of explanation language is remembered */
export const MEANING_KEY = 'nw-meaning-lang'

export function readMeaningLang(): MeaningLang | null {
  try {
    const v = localStorage.getItem(MEANING_KEY)
    return v === 'ar' || v === 'en' || v === 'de' ? v : null
  } catch {
    return null
  }
}

const CACHE_KEY = 'nw-machine-v1'
const MAX_CACHE = 800

const key = (from: string, to: string, text: string) =>
  `${from}>${to}|${text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()}`

type Cache = Record<string, string>

function readCache(): Cache {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    return raw ? (JSON.parse(raw) as Cache) : {}
  } catch {
    return {}
  }
}

function writeCache(cache: Cache) {
  try {
    const entries = Object.entries(cache).slice(-MAX_CACHE)
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch {
    /* private mode or full storage must never stop a translation */
  }
}

/** the API takes chunks of at most ~480 bytes */
function chunks(text: string): string[] {
  const out: string[] = []
  let part = ''
  for (const word of text.split(/\s+/)) {
    if (new TextEncoder().encode(word).length > 480) throw new Error('text too long')
    const next = part ? `${part} ${word}` : word
    if (new TextEncoder().encode(next).length > 460) {
      out.push(part)
      part = word
    } else part = next
  }
  if (part) out.push(part)
  return out
}

async function viaGoogle(part: string, from: string, to: string): Promise<string> {
  const params = new URLSearchParams({ client: 'gtx', sl: from, tl: to, dt: 't', q: part })
  const r = await fetch(`https://translate.googleapis.com/translate_a/single?${params}`, {
    signal: AbortSignal.timeout(12000),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!r.ok) throw new Error('translation unavailable')
  const data = await r.json()
  const segments: unknown = data?.[0]
  const text = (Array.isArray(segments) ? segments : [])
    .map((s) => (Array.isArray(s) && typeof s[0] === 'string' ? s[0] : ''))
    .join('')
  if (!text.trim()) throw new Error('translation unavailable')
  return text
}

async function viaMyMemory(part: string, from: string, to: string): Promise<string> {
  const params = new URLSearchParams({ q: part, langpair: `${from}|${to}`, mt: '1' })
  const r = await fetch(`https://api.mymemory.translated.net/get?${params}`, {
    signal: AbortSignal.timeout(12000),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!r.ok) throw new Error('translation unavailable')
  const data = await r.json()
  const text = data?.responseData?.translatedText
  if (Number(data?.responseStatus) !== 200 || typeof text !== 'string' || !text.trim()) {
    throw new Error('translation unavailable')
  }
  const decoder = document.createElement('textarea')
  decoder.innerHTML = text
  return decoder.value
}

const inFlight = new Map<string, Promise<string>>()

/** A translation already on this device, for a render that must not wait. */
export function cachedTranslation(text: string, from: 'de' | 'ar', to: 'en' | 'de'): string | null {
  if (!text.trim()) return null
  return readCache()[key(from, to, text)] ?? null
}

/** Translate one short text. Cached on the device; concurrent asks share one request. */
export function machineTranslate(text: string, from: 'de' | 'ar', to: 'en' | 'de'): Promise<string> {
  const k = key(from, to, text)
  const cached = readCache()[k]
  if (cached) return Promise.resolve(cached)
  const running = inFlight.get(k)
  if (running) return running
  const request = (async () => {
    if (!text.trim() || text.length > 2000) throw new Error('text too long')
    const out: string[] = []
    for (const part of chunks(text)) {
      try {
        out.push(await viaGoogle(part, from, to))
      } catch {
        out.push(await viaMyMemory(part, from, to))
      }
    }
    const result = out.join(' ')
    const cache = readCache()
    cache[k] = result
    writeCache(cache)
    return result
  })()
  inFlight.set(k, request)
  void request.finally(() => inFlight.delete(k)).catch(() => {})
  return request
}
