// Real-tap probe: click the point with a real pointer/finger and report which box took
// the tap. Records the winning box's page rect, whether that box's own printed rect
// contains the point, and the popup state, so before/after runs compare like for like.
// usage: node scripts/probe-tap.mjs <targets.json> <out.jsonl> [concurrency] [maxPerPage]
import { chromium } from 'playwright'
import { blockAudio } from './block-audio.mjs'
import fs from 'node:fs'
const [,, targetsFile, outFile, concArg, maxArg] = process.argv
const conc = Number(concArg || 4)
const maxPerPage = Number(maxArg || 6)
const targets = JSON.parse(fs.readFileSync(targetsFile, 'utf8'))
const done = new Set()
if (process.env.RESUME && fs.existsSync(outFile)) {
  for (const line of fs.readFileSync(outFile, 'utf8').split('\n')) {
    if (!line.trim()) continue
    try { const r = JSON.parse(line); if (r.name) done.add(`${r.book}|${r.page}|${r.width}|${r.name}`) } catch {}
  }
}
const out = fs.createWriteStream(outFile, { flags: process.env.RESUME ? 'a' : 'w' })
const jobs = []
for (const t of targets) for (const width of [1400, 360]) jobs.push({ t, width })
let next = 0
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
async function worker() {
  while (next < jobs.length) {
    const { t, width } = jobs[next++]
    const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600, serviceWorkers: 'block' })
    await blockAudio(ctx, globalThis.__tts || (globalThis.__tts = []))
    const page = await ctx.newPage()
    try {
      await page.goto(`${process.env.BASE || 'https://netzwerky.pages.dev'}/read/${t.book}/${t.page}/?cb=${Date.now()}`, { waitUntil: 'networkidle', timeout: 25000 })
      await page.waitForSelector('.tap-grow', { timeout: 15000 })
      await page.waitForTimeout(100)
      for (const p of t.points.slice(0, maxPerPage)) {
        if (done.has(`${t.book}|${t.page}|${width}|${p.name}`)) continue
        const at = await page.evaluate(({ x, y, PW }) => {
          const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
          if (!img) return null
          const q = img.getBoundingClientRect(); const s = q.width / PW
          window.scrollBy(0, q.top + y * s - window.innerHeight / 2)
          const q2 = img.getBoundingClientRect(); const s2 = q2.width / PW
          return { cx: q2.left + x * s2, cy: q2.top + y * s2, left: q2.left, top: q2.top, s: s2 }
        }, { x: p.x, y: p.y, PW: t.width })
        if (!at) { out.write(JSON.stringify({ book: t.book, page: t.page, width, name: p.name, winner: null, why: 'noimg' }) + '\n'); continue }
        // clear any open popup first: a second tap on the box that is already active
        // closes it again, which would read as a dead tap
        const neutral = await page.evaluate(({ top }) => {
          const q = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0].getBoundingClientRect()
          return { x: q.left + 6, y: Math.max(4, q.top + 6) }
        }, { top: at.top })
        if (width < 600) await page.touchscreen.tap(neutral.x, neutral.y)
        else await page.mouse.click(neutral.x, neutral.y)
        await page.waitForTimeout(40)
        if (width < 600) await page.touchscreen.tap(at.cx, at.cy)
        else await page.mouse.click(at.cx, at.cy)
        await page.waitForTimeout(90)
        const win = await page.evaluate(({ left, top, s, x, y }) => {
          const act = [...document.querySelectorAll('.tap-grow')].find((e) => e.className.includes('ring-2'))
          if (!act) return null
          const r = act.getBoundingClientRect()
          const box = [Math.round((r.left - left) / s), Math.round((r.top - top) / s), Math.round(r.width / s), Math.round(r.height / s)]
          const own = x >= box[0] && x <= box[0] + box[2] && y >= box[1] && y <= box[1] + box[3]
          return { box, own, id: act.getAttribute('data-word-id') || null }
        }, { left: at.left, top: at.top, s: at.s, x: p.x, y: p.y })
        out.write(JSON.stringify({ book: t.book, page: t.page, width, name: p.name, winner: win ? win.box : null, own: win ? win.own : false, id: win ? win.id : null }) + '\n')
        // close whatever opened so the next tap starts clean
        await page.keyboard.press('Escape').catch(() => {})
      }
    } catch (e) {
      out.write(JSON.stringify({ book: t.book, page: t.page, width, error: String(e).slice(0, 80) }) + '\n')
    }
    await ctx.close()
  }
}
await Promise.all(Array.from({ length: conc }, () => worker()))
out.end()
console.error(JSON.stringify({ blockedTts: (globalThis.__tts || []).length }))
await b.close()
