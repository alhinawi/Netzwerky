// Jitter test: tap a point at -1, at the point and at +1 page unit, so a point that
// sits on a box edge is not counted as dead on a single unlucky landing.
// usage: node scripts/probe-jitter.mjs <points.json> <out.jsonl> [concurrency]
import { chromium } from 'playwright'
import { blockAudio } from './block-audio.mjs'
import fs from 'node:fs'
const [,, pointsFile, outFile, concArg] = process.argv
const conc = Number(concArg || 5)
const pts = JSON.parse(fs.readFileSync(pointsFile, 'utf8'))
const out = fs.createWriteStream(outFile)
const groups = new Map()
for (const p of pts) {
  const k = `${p.book}|${p.page}|${p.width}`
  if (!groups.has(k)) groups.set(k, [])
  groups.get(k).push(p)
}
const jobs = [...groups.values()]
let next = 0
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
async function worker() {
  while (next < jobs.length) {
    const group = jobs[next++]
    const { book, page, width } = group[0]
    const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600, serviceWorkers: 'block' })
    await blockAudio(ctx, globalThis.__tts || (globalThis.__tts = []))
    const pg = await ctx.newPage()
    try {
      await pg.goto(`${process.env.BASE || 'http://localhost:8813'}/read/${book}/${page}/?cb=${Date.now()}`, { waitUntil: 'networkidle', timeout: 25000 })
      await pg.waitForSelector('.tap-grow', { timeout: 15000 })
      await pg.waitForTimeout(150)
      for (const p of group) {
        const res = []
        for (const dy of [-1, 0, 1]) {
          const at = await pg.evaluate(({ x, y, PW }) => {
            const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
            const q = img.getBoundingClientRect(); const s = q.width / PW
            window.scrollBy(0, q.top + y * s - window.innerHeight / 2)
            const q2 = img.getBoundingClientRect(); const s2 = q2.width / PW
            return { cx: q2.left + x * s2, cy: q2.top + y * s2, left: q2.left, top: q2.top, s: s2 }
          }, { x: p.x, y: p.y + dy, PW: 1241 })
          // clear the open popup so a second tap on the same box is not read as a toggle
          if (width < 600) await pg.touchscreen.tap(at.left + 6, at.top + 6); else await pg.mouse.click(at.left + 6, at.top + 6)
          await pg.waitForTimeout(40)
          if (width < 600) await pg.touchscreen.tap(at.cx, at.cy); else await pg.mouse.click(at.cx, at.cy)
          await pg.waitForTimeout(140)
          const r = await pg.evaluate(({ left, top, s, x, y }) => {
            const act = [...document.querySelectorAll('.tap-grow')].find((e) => e.className.includes('ring-2'))
            if (!act) return null
            const q = act.getBoundingClientRect()
            const box = [Math.round((q.left - left) / s), Math.round((q.top - top) / s), Math.round(q.width / s), Math.round(q.height / s)]
            const own = x >= box[0] && x <= box[0] + box[2] && y >= box[1] && y <= box[1] + box[3]
            return { box, own }
          }, { left: at.left, top: at.top, s: at.s, x: p.x, y: p.y + dy })
          res.push({ dy, winner: r ? r.box : null, own: r ? r.own : false })
        }
        out.write(JSON.stringify({ book, page, width, name: p.name, taps: res, anyOwn: res.some((r) => r.own) }) + '\n')
      }
    } catch (e) {
      out.write(JSON.stringify({ book, page, width, error: String(e).slice(0, 70) }) + '\n')
    }
    await ctx.close()
  }
}
await Promise.all(Array.from({ length: conc }, () => worker()))
out.end()
console.error(JSON.stringify({ blockedTts: (globalThis.__tts || []).length }))
await b.close()
