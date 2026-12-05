// Builds the allowlist for the netzwerky-tts Worker out of the book content in this
// repo: every text in a page file, the label-stripped sentence the reader actually
// speaks, and every single word of those (a tapped word is sent on its own).
//
//   node scripts/tts-allow.mjs            -> prints the constants for the Worker
//   node scripts/tts-allow.mjs --json     -> { bits, k, count, b64 }
//
// The Worker refuses anything not in this filter, so a stranger who finds the URL can
// only ever ask for text the book already publishes. Re-run it and paste the three
// constants into the Worker whenever pages are added, otherwise the new words fall
// back to the device voice instead of ElevenLabs.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
// the same strip the reader applies before it speaks a sentence, imported rather than
// copied, so the allowlist and the client can never drift apart
import { stripLabel, stripLabelForSpeech } from '../lib/scanLabel.ts'

const K = 7 // hash functions; 10 bits per item gives about 0.8% false positives

const norm = (s) => s.replace(/\s+/g, ' ').trim()

const texts = new Set()
for (const d of readdirSync('content/scan', { withFileTypes: true })) {
  if (!d.isDirectory()) continue
  for (const f of readdirSync(join('content/scan', d.name))) {
    if (!f.endsWith('.ts')) continue
    const src = readFileSync(join('content/scan', d.name, f), 'utf8')
    for (const m of src.matchAll(/text: '((?:[^'\\]|\\.)*)'/g)) {
      const t = norm(m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\'))
      if (t) texts.add(t)
    }
  }
}

// what the client can actually ask for: the printed text, the label-stripped sentence it
// speaks, and any single word of either
const all = new Set()
const add = (s) => {
  const t = norm(s)
  if (!t) return
  all.add(t)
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
const result = { bits, k: K, count: items.length, b64 }
if (process.argv.includes('--json')) {
  process.stdout.write(JSON.stringify(result))
} else {
  console.log(`// ${items.length} published strings, ${bits} bits, ${b64.length} base64 chars`)
  console.log(`const BLOOM_BITS = ${bits}`)
  console.log(`const BLOOM_K = ${K}`)
  console.log(`const BLOOM_B64 = '${b64}'`)
}
