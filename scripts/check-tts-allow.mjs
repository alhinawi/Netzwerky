// Is the allowlist production is serving the one this checkout would build?
//
//   node scripts/check-tts-allow.mjs                     -> compares with production
//   node scripts/check-tts-allow.mjs <url-or-json-path>  -> compares with something else
//
// Run it after a deploy. The filter is rebuilt by `npm run build` from content/scan, so a
// page merged today is speakable without anyone running a command - but only once that
// deploy has landed, and a stale artifact is invisible to readers, because a refusal just
// falls back to the device voice. This turns that silence into a non-zero exit.
//
// It also prints the Worker's own view (/status allow: which copy it loaded and when), so
// a Worker that has not yet re-read the site's file (five minute TTL) is visible instead of
// being mistaken for a bad build.
import { execFileSync } from 'node:child_process'

const target = process.argv[2] || 'https://netzwerky.pages.dev/tts-allow.json'
const STATUS = process.env.TTS_STATUS_URL || 'https://netzwerky-tts.hnz.workers.dev/status'

const local = JSON.parse(
  execFileSync(process.execPath, ['scripts/tts-allow.mjs', '--json'], {
    encoding: 'utf8',
    env: { ...process.env, NODE_NO_WARNINGS: '1' },
  }),
)

const text =
  /^https?:\/\//.test(target)
    ? await (await fetch(target, { headers: { 'cache-control': 'no-cache' } })).text()
    : execFileSync('cat', [target], { encoding: 'utf8' })

let live
try {
  live = JSON.parse(text)
} catch (e) {
  console.error(`check-tts-allow: ${target} did not answer with JSON (${String(e).slice(0, 80)})`)
  process.exit(1)
}

const fields = ['count', 'bits', 'k']
const wrong = fields.filter((f) => live[f] !== local[f])
const same = live.b64 === local.b64

let newest = ''
try {
  newest = execFileSync('git', ['log', '-1', '--format=%cI %h %s', '--', 'content/scan'], {
    encoding: 'utf8',
  }).trim()
} catch {}

console.log(`local build   count ${local.count}  bits ${local.bits}  k ${local.k}`)
console.log(`production    count ${live.count}  bits ${live.bits}  k ${live.k}  built ${live.built || '?'}`)
if (newest) console.log(`newest content/scan commit  ${newest}`)

try {
  const st = await (await fetch(STATUS, { headers: { 'cache-control': 'no-cache' } })).json()
  const a = st.allow || {}
  console.log(`worker holds  source ${a.source || '?'}  items ${a.items ?? '?'}  built ${a.built || '?'}`)
} catch (e) {
  console.log(`worker        /status unreachable (${String(e).slice(0, 60)})`)
}

if (wrong.length || !same) {
  if (wrong.length) console.error(`check-tts-allow: MISMATCH on ${wrong.join(', ')}`)
  if (!same) console.error('check-tts-allow: MISMATCH: same shape but a different filter')
  console.error('check-tts-allow: production is not serving this checkout - redeploy, or the deploy has not landed yet')
  process.exit(1)
}
console.log('check-tts-allow: production matches this checkout')
