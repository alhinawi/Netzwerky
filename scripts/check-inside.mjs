import { chromium } from 'playwright'
import fs from 'node:fs'
const spec = JSON.parse(fs.readFileSync('/tmp/inside-check.json', 'utf8'))
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
let ok = 0, bad = 0, none = 0
for (const [pg, v] of Object.entries(spec)) {
  for (const width of [1400, 360]) {
    const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
    const page = await ctx.newPage()
    await page.goto(`https://netzwerky.pages.dev/read/a2-kb/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
    await page.waitForSelector('.tap-grow'); await page.waitForTimeout(200)
    for (const p of v.pts) {
      const r = await page.evaluate(({ PW, x, y }) => {
        const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
        const q = img.getBoundingClientRect(); const s = q.width / PW
        window.scrollBy(0, q.top + y * s - window.innerHeight / 2)
        const q2 = img.getBoundingClientRect(); const s2 = q2.width / PW
        const el = document.elementFromPoint(q2.left + x * s2, q2.top + y * s2)
        const btn = el && el.closest('.tap-grow')
        if (!btn) return null
        const br = btn.getBoundingClientRect()
        return [Math.round((br.left - q2.left) / s2), Math.round((br.top - q2.top) / s2), Math.round(br.width / s2), Math.round(br.height / s2)]
      }, { PW: v.w, x: p.x, y: p.y })
      const same = r && r.every((n, i) => Math.abs(n - p.expect[i]) <= 2)
      if (!r) none++; else if (same) ok++; else bad++
      console.log(JSON.stringify({ width, point: p.name, got: r, expect: p.expect, verdict: !r ? 'no-target' : same ? 'own' : 'other' }))
    }
    await ctx.close()
  }
}
console.log(JSON.stringify({ ok, bad, none }))
await b.close()
