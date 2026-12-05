// Builds the allowlist for the netzwerky-tts Worker out of the book content in this
// repo: every text in a page file, the label-stripped sentence the reader actually
// speaks, and every single word of those (a tapped word is sent on its own).
//
//   node scripts/tts-allow.mjs --write out/tts-allow.json  -> the filter the site serves
//   node scripts/tts-allow.mjs --json     -> { bits, k, count, b64, built }
//   node scripts/tts-allow.mjs            -> the constants, for the Worker's embedded copy
//
// The Worker refuses anything not in this filter, so a stranger who finds the URL can
// only ever ask for text the book already publishes.
//
// `npm run build` runs the --write step, so /tts-allow.json is rebuilt from the page
// files on every deploy and is never older than the pages. The Worker reads that file,
// which is why a new page's words are speakable without touching the Worker. The
// printed constants only seed the Worker's embedded fallback, used when the site is
// unreachable; refresh them with a Worker deploy whenever you like.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
// the same strip the reader applies before it speaks a sentence, imported rather than
// copied, so the allowlist and the client can never drift apart
import { stripLabel, stripLabelForSpeech } from '../lib/scanLabel.ts'
// and the cut the client makes before it asks: a text longer than this arrives truncated,
// so the truncated form is what has to be in the filter
import { MAX_SPOKEN_CHARS } from '../lib/tts.ts'

const K = 7 // hash functions; 10 bits per item gives about 0.8% false positives

const norm = (s) => s.replace(/\s+/g, ' ').trim()

const FIELD = /(?<![\w$])text:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\$]|\\.)*)`)/g

/** Undo the escapes a TS string literal carries, in one pass, so \t, \r and \uXXXX become
 *  the characters they stand for instead of entering the filter with the escape in it -
 *  which would refuse the real word. */
const unescapeTs = (s) =>
  s.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (all, e) => {
    if (e[0] === 'u' && e[1] === '{') return String.fromCodePoint(parseInt(e.slice(2, -1), 16))
    if (e[0] === 'u' && e.length === 5) return String.fromCharCode(parseInt(e.slice(1), 16))
    if (e[0] === 'x' && e.length === 3) return String.fromCharCode(parseInt(e.slice(1), 16))
    if (e === 'n' || e === 'r' || e === 't') return ' '
    if (e === '\\') return '\\'
    return e
  })

const texts = new Set()
/** fields the builder could not read: a red build beats a silent drop */
const unread = []
for (const d of readdirSync('content/scan', { withFileTypes: true })) {
  if (!d.isDirectory()) continue
  for (const f of readdirSync(join('content/scan', d.name))) {
    if (!f.endsWith('.ts')) continue
    const file = join('content/scan', d.name, f)
    const src = readFileSync(file, 'utf8')
    // A text field written another way - `text: a + b`, or a template with ${...} - would be
    // dropped without a word, and the reader would fall back to the device voice with nobody
    // the wiser. Count the fields and the ones that were read, and stop the build if they
    // disagree, so a new syntax is a red build instead of the next silent drop.
    const fields = (src.match(/(?<![\w$])text:/g) || []).length
    let read = 0
    for (const m of src.matchAll(FIELD)) {
      read++
      const after = src.slice(m.index + m[0].length).trimStart()
      if (after.startsWith('+') || after.startsWith('[')) unread.push(`${file}: a text field built from more than one piece`)
      const t = norm(unescapeTs(m[1] ?? m[2] ?? m[3] ?? ''))
      if (t) texts.add(t)
    }
    if (read !== fields) unread.push(`${file}: ${fields - read} text field(s) not read`)
  }
}
if (unread.length) {
  console.error('tts-allow: text fields this builder cannot read:')
  for (const u of unread) console.error('  ' + u)
  console.error('tts-allow: refusing to build a filter that silently drops text')
  process.exit(1)
}

// what the client can actually ask for: the printed text, the label-stripped sentence it
// speaks, and any single word of either
const all = new Set()
const add = (s) => {
  const t = norm(s)
  if (!t) return
  all.add(t)
  // the client cuts at MAX_SPOKEN_CHARS, so that cut is what reaches the Worker: without
  // it every text longer than the cut is refused and falls back to the device voice
  if (t.length > MAX_SPOKEN_CHARS) all.add(t.slice(0, MAX_SPOKEN_CHARS))
  for (const w of t.split(' ')) if (w) all.add(w)
}
for (const t of texts) {
  add(t)
  add(stripLabel(t))
  add(stripLabelForSpeech(t))
}

const items = [...all]
const bits = Math.ceil((items.length * 10) / 8) * 8
const bytes = new Uint8Array(bits / 8)

function fnv1a(s) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

function mix(x) {
  x = (x ^ (x >>> 16)) >>> 0
  x = Math.imul(x, 0x7feb352d) >>> 0
  x = (x ^ (x >>> 15)) >>> 0
  x = Math.imul(x, 0x846ca68b) >>> 0
  return (x ^ (x >>> 16)) >>> 0
}

function positions(s) {
  const h1 = fnv1a(s)
  const h2 = mix(h1 ^ s.length) | 1
  const out = []
  for (let i = 0; i < K; i++) out.push(((h1 + Math.imul(i, h2)) >>> 0) % bits)
  return out
}

for (const s of items) for (const p of positions(s)) bytes[p >> 3] |= 1 << (p & 7)

const b64 = Buffer.from(bytes).toString('base64')
const result = { v: 1, bits, k: K, count: items.length, b64, built: new Date().toISOString() }

const w = process.argv.indexOf('--write')
if (w !== -1) {
  const out = process.argv[w + 1]
  if (!out) {
    console.error('--write needs a path, e.g. --write out/tts-allow.json')
    process.exit(1)
  }
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, JSON.stringify(result))
  console.log(`tts-allow: ${items.length} strings, ${bits} bits -> ${out}`)
} else if (process.argv.includes('--json')) {
  process.stdout.write(JSON.stringify(result))
} else {
  console.log(`// ${items.length} published strings, ${bits} bits, ${b64.length} base64 chars`)
  console.log(`const BLOOM_BITS = ${bits}`)
  console.log(`const BLOOM_K = ${K}`)
  console.log(`const BLOOM_B64 = '${b64}'`)
}
