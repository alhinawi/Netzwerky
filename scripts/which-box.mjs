import { chromium } from 'playwright'
import fs from 'node:fs'
const [,, book, pg, pw, ptsFile] = process.argv
const pts = JSON.parse(fs.readFileSync(ptsFile, 'utf8'))
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const width of [1400, 360]) {
  const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
  const page = await ctx.newPage()
  await page.goto(`https://netzwerky.pages.dev/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(300)
  for (const p of pts) {
    const r = await page.evaluate(({ PW, x, y }) => {
      const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
      const q = img.getBoundingClientRect(); const s = q.width / PW
      window.scrollBy(0, q.top + y * s - window.innerHeight / 2)
      const q2 = img.getBoundingClientRect(); const s2 = q2.width / PW
      const px = q2.left + x * s2, py = q2.top + y * s2
      const el = document.elementFromPoint(px, py)
      const btn = el && el.closest('.tap-grow')
      if (!btn) return { hit: 'no tap target' }
      const br = btn.getBoundingClientRect()
      return { hit: [Math.round((br.left - q2.left) / s2), Math.round((br.top - q2.top) / s2), Math.round(br.width / s2), Math.round(br.height / s2)] }
    }, { PW: Number(pw), x: p.x, y: p.y })
    console.log(JSON.stringify({ width, point: p.name, hitBox: r.hit }))
  }
  await ctx.close()
}
await b.close()
