// Baseline/after probe: for each (book,page) tap real points and report which box wins.
// usage: node scripts/probe-winners.mjs <targets.json> <out.jsonl> [maxPerPage]
import { chromium } from 'playwright'
import fs from 'node:fs'
const [,, targetsFile, outFile, maxArg] = process.argv
const maxPerPage = Number(maxArg || 6)
const targets = JSON.parse(fs.readFileSync(targetsFile, 'utf8'))
const out = fs.createWriteStream(outFile)
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const t of targets) {
  for (const width of [1400, 360]) {
    const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
    const page = await ctx.newPage()
    try {
      await page.goto(`https://netzwerky.pages.dev/read/${t.book}/${t.page}/?cb=${Date.now()}`, { waitUntil: 'networkidle', timeout: 25000 })
      await page.waitForSelector('.tap-grow', { timeout: 15000 })
      await page.waitForTimeout(120)
      for (const p of t.points.slice(0, maxPerPage)) {
        const got = await page.evaluate(({ x, y, PW }) => {
          const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
          if (!img) return null
          const q = img.getBoundingClientRect(); const s = q.width / PW
          window.scrollBy(0, q.top + y * s - window.innerHeight / 2)
          const q2 = img.getBoundingClientRect(); const s2 = q2.width / PW
          const el = document.elementFromPoint(q2.left + x * s2, q2.top + y * s2)
          const btn = el && el.closest('.tap-grow')
          if (!btn) return null
          const br = btn.getBoundingClientRect()
          return [Math.round((br.left - q2.left) / s2), Math.round((br.top - q2.top) / s2), Math.round(br.width / s2), Math.round(br.height / s2)]
        }, { x: p.x, y: p.y, PW: t.width })
        out.write(JSON.stringify({ book: t.book, page: t.page, width, name: p.name, got }) + '\n')
      }
    } catch (e) {
      out.write(JSON.stringify({ book: t.book, page: t.page, width, error: String(e).slice(0, 80) }) + '\n')
    }
    await ctx.close()
  }
}
out.end()
await b.close()
