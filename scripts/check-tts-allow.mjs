// Is the allowlist production is serving the one this checkout would build, and is the
// Worker actually holding it?
//
//   node scripts/check-tts-allow.mjs                     -> compares with production
//   node scripts/check-tts-allow.mjs <url-or-json-path>  -> compares with something else
//
// Run it after a deploy. The filter is rebuilt by `npm run build` from content/scan, so a
// page merged today is speakable without anyone running a command - but only once that
// deploy has landed, and a stale artifact is invisible to readers, because a refusal just
// falls back to the device voice. This turns that silence into a non-zero exit.
//
// The Worker's own view is asserted too, not just printed: it keeps the filter for five
// minutes, so for a few minutes after a deploy it legitimately still holds the previous
// copy - which is exactly when a reader is being refused for text the site now publishes.
// Set TTS_STATUS_TOKEN (or put the token in the file it names) to read the detail; the
// public /status carries the same allow block.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const target = process.argv[2] || 'https://netzwerky.pages.dev/tts-allow.json'
const STATUS = process.env.TTS_STATUS_URL || 'https://netzwerky-tts.hnz.workers.dev/status'

const local = JSON.parse(
  execFileSync(process.execPath, ['scripts/tts-allow.mjs', '--json'], {
    encoding: 'utf8',
    env: { ...process.env, NODE_NO_WARNINGS: '1' },
  }),
)

// a request header is a hint the edge may ignore; a changing query is a different URL
const liveUrl = /^https?:\/\//.test(target) ? `${target}?v=${Date.now()}` : null
const live = JSON.parse(liveUrl ? await (await fetch(liveUrl)).text() : readFileSync(target, 'utf8'))

const failures = []
const wrong = ['count', 'bits', 'k'].filter((f) => live[f] !== local[f])
if (wrong.length) failures.push(`production differs from this checkout on ${wrong.join(', ')}`)
if (live.b64 !== local.b64) failures.push('same shape, different filter: production is not this checkout')

let newest = ''
try {
  newest = execFileSync('git', ['log', '-1', '--format=%cI %h %s', '--', 'content/scan'], {
    encoding: 'utf8',
  }).trim()
} catch {}

console.log(`local build   count ${local.count}  bits ${local.bits}  k ${local.k}`)
console.log(`production    count ${live.count}  bits ${live.bits}  k ${live.k}  built ${live.built || '?'}`)
if (newest) console.log(`newest content/scan commit  ${newest}`)

let token = process.env.TTS_STATUS_TOKEN || ''
if (!token && process.env.TTS_STATUS_TOKEN_FILE) {
  try {
    token = readFileSync(process.env.TTS_STATUS_TOKEN_FILE, 'utf8').trim()
  } catch {}
}

try {
  const res = await fetch(`${STATUS}?v=${Date.now()}`, {
    headers: token ? { 'x-status-token': token } : {},
  })
  const st = await res.json()
  const a = st.allow || {}
  console.log(`worker holds  source ${a.source || '?'}  items ${a.items ?? '?'}  built ${a.built || '?'}`)
  if (a.items !== live.count || a.built !== live.built) {
    failures.push(
      `the Worker still holds another copy (items ${a.items ?? '?'}, built ${a.built || '?'}); ` +
        'it re-reads the site within five minutes, so a reader is refused for new text until then',
    )
  }
  if (token && Array.isArray(st.refused_recent) && st.refused_recent.length) {
    console.log(`refused today ${st.refused_today}, latest ${JSON.stringify(st.refused_recent[0].text)}`)
  }
} catch (e) {
  failures.push(`/status unreachable (${String(e).slice(0, 60)})`)
}

if (failures.length) {
  for (const f of failures) console.error('check-tts-allow: ' + f)
  process.exit(1)
}
console.log('check-tts-allow: production and the Worker both match this checkout')
