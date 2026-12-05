/**
 * netzwerky-tts - German text-to-speech for the Netzwerky reader.
 *
 * The reader plays the book's own recordings first. When a word or sentence has no
 * recording, it asks this Worker instead of dropping straight to the device voice.
 *
 *   GET /tts?text=...   -> audio/mpeg (generated once, then served from cache)
 *   GET /status         -> per-key health and remaining free characters (no secrets)
 *   GET /               -> usage line
 *
 * Keys: ELEVENLABS_API_KEY_1..N as Worker secrets. The list is read from the
 * environment, so adding key 10 is a secret write and nothing else.
 *
 * Spreading: every key is a separate free account with 10,000 characters a month.
 * The Worker keeps a quota snapshot (refreshed every 15 minutes from ElevenLabs'
 * own subscription endpoint, which costs no characters) and sends each new text to
 * the key with the most left, so the spend stays level instead of draining one key.
 * A key that reports quota or auth trouble is skipped for six hours. Generated
 * audio is cached for a year, so a word is paid for once and never again.
 *
 * Abuse limits (the endpoint is public and every cache miss spends characters):
 *   - text over MAX_CHARS is refused with 413 before anything is generated; it is
 *     never cut, because a cut sentence is audio nobody asked for
 *   - a cache hit costs nothing and is never counted or limited
 *   - a miss must first pass the Gate Durable Object (see the constants below)
 *   - a refusal is a 429 (or 503 when the limiter is missing) with Retry-After, so
 *     the reader falls back to the device voice, which it already does
 */

let EL = 'https://api.elevenlabs.io'
const VOICE_ID = 'Xb7hH8MSUJpSbSDYk0k2' // Alice, premade: present on every account
const MODEL_ID = 'eleven_multilingual_v2'
const MAX_CHARS = 500
const CACHE_VERSION = 'v1'
const COOLDOWN_SECONDS = 6 * 60 * 60
const AUDIO_TTL = 60 * 60 * 24 * 365
const QUOTA_TTL = 15 * 60
const MIN_REMAINING = 150 // below this a key is not worth a request; it will fail mid-word
const ALLOWED_ORIGIN = '*'

/**
 * Limits for cache misses. Nine free keys are 90,000 characters a month, about
 * 3,000 a day, so the global daily cap is the monthly allowance spread over the
 * month: it can never be overdrawn even if the site is scraped. The per-visitor
 * limits are the second layer: 1,500 characters a day is half of one day's budget,
 * and 40 misses in ten minutes is more than a person reading aloud taps, so a
 * script is stopped without a reader noticing. Popular words are cached and cost
 * nothing, so the budget buys the long tail of the vocabulary, not the repeats.
 */
const IP_WINDOW_MS = 10 * 60 * 1000
const IP_WINDOW_MAX = 40
const IP_DAY_MAX = 80
const IP_DAY_CHARS = 1500
const GLOBAL_DAY_MAX = 300
const GLOBAL_DAY_CHARS = 3000

/** Keys kept at the back of the queue regardless of their balance. */
const LAST = ['ELEVENLABS_API_KEY_7']

const cors = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

function keyList(env) {
  const out = []
  for (const name of Object.keys(env)) {
    const m = /^ELEVENLABS_API_KEY_(\d+)$/.exec(name)
    if (m) out.push({ name, n: Number(m[1]), value: env[name] })
  }
  return out.sort((a, b) => a.n - b.n)
}

const stateKey = (name) => `https://tts-state.internal/cool/${name}`
const QUOTA_KEY = 'https://tts-state.internal/quota/v1'
const STATUS_KEY = 'https://tts-state.internal/status/v1'
/**
 * Which key answers a text. The choice comes from the text itself (FNV-1a over its
 * characters), not from shared state: two requests in different isolates still send
 * two different texts to two different keys, so the spend spreads evenly across the
 * free accounts and no single key drains while the others sit at 10,000. A repeat of
 * the same text never reaches this code at all - it is served from the audio cache.
 */
function pickIndex(text, n) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return n ? h % n : 0
}

async function cooling(name) {
  const hit = await caches.default.match(new Request(stateKey(name)))
  return Boolean(hit)
}

async function setCooling(name, seconds = COOLDOWN_SECONDS) {
  await caches.default.put(
    new Request(stateKey(name)),
    new Response('1', { headers: { 'Cache-Control': `max-age=${seconds}` } }),
  )
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors },
  })

/** { at, remaining: { KEY_NAME: characters left } }, cached for QUOTA_TTL */
async function quotaSnapshot(env, keys) {
  const hit = await caches.default.match(new Request(QUOTA_KEY))
  if (hit) {
    try {
      return await hit.json()
    } catch {}
  }
  const remaining = {}
  await Promise.all(
    keys.map(async (k) => {
      try {
        const res = await fetch(`${EL}/v1/user/subscription`, { headers: { 'xi-api-key': k.value } })
        if (!res.ok) {
          remaining[k.name] = 0
          return
        }
        const j = await res.json()
        remaining[k.name] = Math.max(0, (j.character_limit || 0) - (j.character_count || 0))
      } catch {
        remaining[k.name] = 0
      }
    }),
  )
  const snap = { at: Date.now(), remaining }
  await caches.default.put(
    new Request(QUOTA_KEY),
    new Response(JSON.stringify(snap), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${QUOTA_TTL}` },
    }),
  )
  return snap
}

async function saveQuota(snap) {
  await caches.default.put(
    new Request(QUOTA_KEY),
    new Response(JSON.stringify(snap), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${QUOTA_TTL}` },
    }),
  )
}

async function synth(key, text) {
  const res = await fetch(`${EL}/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      model_id: MODEL_ID,
      voice_settings: { stability: 0.55, similarity_boost: 0.75, style: 0, use_speaker_boost: true },
    }),
  })
  if (!res.ok) {
    let detail = ''
    try {
      const j = await res.json()
      detail = (j && j.detail && (j.detail.code || j.detail.message)) || ''
    } catch {}
    return { ok: false, status: res.status, detail: String(detail).slice(0, 120) }
  }
  const audio = await res.arrayBuffer()
  if (!audio.byteLength) return { ok: false, status: 502, detail: 'empty audio' }
  return { ok: true, audio }
}

/** 401/402/403/429 mean this key cannot serve now; 400/422 mean the text itself was refused. */
const keyDead = (status) => status === 401 || status === 402 || status === 403 || status === 429

/** One global Gate instance; absent binding is a hard error, never an open door. */
const gateFor = (env) => (env.GATE ? env.GATE.get(env.GATE.idFromName('global')) : null)

async function tts(env, url, request) {
  const raw = (url.searchParams.get('text') || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!raw) return json({ error: 'text is required' }, 400)
  if (raw.length > MAX_CHARS) return json({ error: 'text too long', max: MAX_CHARS }, 413)
  const text = raw

  const cacheKey = new Request(
    `https://tts-cache.internal/${CACHE_VERSION}/${VOICE_ID}/${encodeURIComponent(text)}`,
  )
  const cached = await caches.default.match(cacheKey)
  if (cached) {
    const out = new Response(cached.body, cached)
    out.headers.set('X-TTS-Cache', 'hit')
    return out
  }

  const keys = keyList(env)
  if (!keys.length) return json({ error: 'no ElevenLabs keys configured' }, 503)

  // a miss spends characters, so it is counted before anything is generated
  const gate = gateFor(env)
  if (!gate) return json({ error: 'limiter not configured' }, 503)
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
  const verdict = await (
    await gate.fetch('https://gate/take', { method: 'POST', body: JSON.stringify({ ip, chars: text.length }) })
  ).json()
  if (!verdict.ok) {
    return new Response(JSON.stringify({ error: 'rate limited', reason: verdict.reason }), {
      status: 429,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Retry-After': String(verdict.retry || 600),
        ...cors,
      },
    })
  }
  // nothing was generated after all: give the budget back
  const refund = () =>
    gate
      .fetch('https://gate/refund', { method: 'POST', body: JSON.stringify({ ip, chars: text.length }) })
      .catch(() => {})

  const snap = await quotaSnapshot(env, keys)
  const left = (k) => snap.remaining[k.name] ?? 0
  const alive = []
  for (const k of keys) {
    if (await cooling(k.name)) continue
    alive.push(k)
  }
  // richest key first; the nearly-spent ones only answer when everything else is out
  alive.sort((a, b) => {
    const rank = (k) => (LAST.includes(k.name) ? 1 : 0)
    return rank(a) - rank(b) || left(b) - left(a)
  })
  const roomy = alive.filter((k) => left(k) >= MIN_REMAINING)
  const order = roomy.length ? roomy : alive
  // start at the key this text hashes to, then walk the rest of the list if it fails
  const start = pickIndex(text, order.length)
  const queue = order.slice(start).concat(order.slice(0, start))

  const tried = []
  for (let qi = 0; qi < queue.length; qi++) {
    const k = queue[qi]
    const r = await synth(k.value, text)
    if (r.ok) {
      snap.remaining[k.name] = Math.max(0, left(k) - text.length)
      await saveQuota(snap)
      const res = new Response(r.audio, {
        headers: {
          'Content-Type': 'audio/mpeg',
          'Content-Length': String(r.audio.byteLength),
          'Cache-Control': `public, max-age=${AUDIO_TTL}, immutable`,
          'X-TTS-Key': k.name,
          'X-TTS-Cache': 'miss',
          ...cors,
        },
      })
      await caches.default.put(cacheKey, res.clone())
      return res
    }
    tried.push({ key: k.name, status: r.status, detail: r.detail })
    if (keyDead(r.status)) {
      await setCooling(k.name)
      snap.remaining[k.name] = 0
      await saveQuota(snap)
    }
  }
  await refund()
  return json({ error: 'all keys failed', tried }, 502)
}

/**
 * Health for monitoring. The public answer is deliberately coarse: how many keys can
 * serve, whether the budget is healthy, and nothing per key. Key names, per-key
 * usage and reset dates advertise the setup and the free-tier budget to anyone who
 * finds the URL, so they are only returned when STATUS_TOKEN is set as a Worker
 * secret and the request carries it in x-status-token.
 */
async function status(env, full = false) {
  const keys = keyList(env)
  const out = []
  for (const k of keys) {
    const entry = { key: k.name, cooling: await cooling(k.name) }
    try {
      const res = await fetch(`${EL}/v1/user/subscription`, { headers: { 'xi-api-key': k.value } })
      if (!res.ok) {
        entry.ok = false
        entry.http = res.status
      } else {
        const j = await res.json()
        entry.ok = true
        entry.used = j.character_count
        entry.limit = j.character_limit
        entry.remaining = Math.max(0, (j.character_limit || 0) - (j.character_count || 0))
        entry.reset_at = j.next_character_count_reset_unix
          ? new Date(j.next_character_count_reset_unix * 1000).toISOString()
          : null
        entry.tier = j.tier
      }
    } catch (e) {
      entry.ok = false
      entry.error = String(e).slice(0, 120)
    }
    out.push(entry)
  }
  const usable = out.filter((e) => e.ok && (e.remaining || 0) >= MIN_REMAINING && !e.cooling)
  const remaining = out.reduce((a, e) => a + (e.ok ? e.remaining || 0 : 0), 0)
  if (full) {
    return json({
      worker: 'netzwerky-tts',
      voice: VOICE_ID,
      model: MODEL_ID,
      keys: out,
      usable_keys: usable.length,
      remaining_total: remaining,
    })
  }
  // low: less than a day's paid budget left; out: nothing left to generate with
  const budget = usable.length === 0 ? 'out' : remaining < GLOBAL_DAY_CHARS ? 'low' : 'ok'
  return json({ worker: 'netzwerky-tts', ok: usable.length > 0, usable_keys: usable.length, keys: out.length, budget })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (env.EL_BASE) EL = env.EL_BASE // local tests only; not set in production
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    try {
      if (url.pathname === '/status') {
        // The detail asks ElevenLabs once per key, so the coarse answer is cached for a
        // minute. The per-key detail is never cached anywhere: it is only for a caller
        // holding STATUS_TOKEN, and a cached copy could be handed to the next visitor.
        const full = Boolean(env.STATUS_TOKEN) && request.headers.get('x-status-token') === env.STATUS_TOKEN
        if (full) return await status(env, true)
        const sk = new Request(`${STATUS_KEY}/${Math.floor(Date.now() / 60000)}`)
        const hit = await caches.default.match(sk)
        if (hit) return hit
        const res = await status(env, false)
        const copy = new Response(res.body, res)
        copy.headers.set('Cache-Control', 'public, max-age=60')
        await caches.default.put(sk, copy.clone())
        return copy
      }
      if (url.pathname === '/tts' || url.pathname === '/') {
        if (url.pathname === '/' && !url.searchParams.get('text')) {
          return new Response('netzwerky-tts: GET /tts?text=Hallo  |  GET /status\n', {
            headers: { 'Content-Type': 'text/plain; charset=utf-8', ...cors },
          })
        }
        return await tts(env, url, request)
      }
      return json({ error: 'not found' }, 404)
    } catch (e) {
      return json({ error: String(e).slice(0, 200) }, 500)
    }
  },
}

/**
 * One global instance counts the cache misses: per visitor in a ten minute window and
 * per day, and the site as a whole per day. State is one object per UTC day, so the
 * counters reset at midnight UTC and nothing accumulates across days.
 */
export class Gate {
  constructor(state) {
    this.state = state
    this.s = null
  }
  async load(now) {
    if (!this.s) this.s = (await this.state.storage.get('s')) || null
    const day = new Date(now).toISOString().slice(0, 10)
    if (!this.s || this.s.day !== day) this.s = { day, n: 0, chars: 0, ips: {} }
    return this.s
  }
  async fetch(request) {
    const now = Date.now()
    const s = await this.load(now)
    const { ip, chars } = await request.json()
    const path = new URL(request.url).pathname
    const rec = s.ips[ip]

    if (path === '/refund') {
      s.n = Math.max(0, s.n - 1)
      s.chars = Math.max(0, s.chars - chars)
      if (rec) {
        rec.n = Math.max(0, rec.n - 1)
        rec.chars = Math.max(0, rec.chars - chars)
        rec.t.pop()
      }
      await this.state.storage.put('s', s)
      return Response.json({ ok: true })
    }

    const untilMidnight = Math.max(
      60,
      Math.ceil((Date.parse(s.day + 'T00:00:00Z') + 86400000 - now) / 1000),
    )
    if (s.n >= GLOBAL_DAY_MAX || s.chars + chars > GLOBAL_DAY_CHARS) {
      return Response.json({ ok: false, reason: 'daily budget', retry: untilMidnight })
    }
    if (rec) {
      rec.t = rec.t.filter((t) => now - t < IP_WINDOW_MS)
      if (rec.t.length >= IP_WINDOW_MAX) {
        return Response.json({
          ok: false,
          reason: 'too fast',
          retry: Math.max(1, Math.ceil((IP_WINDOW_MS - (now - rec.t[0])) / 1000)),
        })
      }
      if (rec.n >= IP_DAY_MAX || rec.chars + chars > IP_DAY_CHARS) {
        return Response.json({ ok: false, reason: 'daily per-visitor limit', retry: untilMidnight })
      }
    }
    const r = rec || (s.ips[ip] = { n: 0, chars: 0, t: [] })
    r.n += 1
    r.chars += chars
    r.t.push(now)
    s.n += 1
    s.chars += chars
    await this.state.storage.put('s', s)
    return Response.json({ ok: true })
  }
}
