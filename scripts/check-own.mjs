import { chromium } from 'playwright'
import fs from 'node:fs'
const [,, book, dumpFile, pagesArg] = process.argv
const dump = JSON.parse(fs.readFileSync(dumpFile, 'utf8'))
const byPage = Object.fromEntries(dump.map((p) => [p.page, p.boxes]))
const pages = pagesArg.split(',').map(Number)
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
let ok = 0, bad = 0, none = 0
for (const pg of pages) {
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  await page.goto(`https://netzwerky.pages.dev/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(200)
  for (const t of byPage[pg].slice(0, 25)) {
    const cx = t.x + t.w / 2, cy = t.y + t.h / 2
    const got = await page.evaluate(({ x, y, PW }) => {
      const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
      const q = img.getBoundingClientRect(); const s = q.width / PW
      window.scrollBy(0, q.top + y * s - window.innerHeight / 2)
      const q2 = img.getBoundingClientRect(); const s2 = q2.width / PW
      const el = document.elementFromPoint(q2.left + x * s2, q2.top + y * s2)
      const btn = el && el.closest('.tap-grow')
      if (!btn) return null
      const br = btn.getBoundingClientRect()
      return [Math.round((br.left - q2.left) / s2), Math.round((br.top - q2.top) / s2), Math.round(br.width / s2), Math.round(br.height / s2)]
    }, { x: cx, y: cy, PW: 1241 })
    const same = got && got.every((n, i) => Math.abs(n - [t.x, t.y, t.w, t.h][i]) <= 2)
    if (!got) none++; else if (same) ok++; else bad++
  }
  await ctx.close()
}
console.log(JSON.stringify({ ok, bad, none }))
await b.close()
