import { chromium } from 'playwright'
import fs from 'node:fs'
const [,, book, pg, ptsFile] = process.argv
const pts = JSON.parse(fs.readFileSync(ptsFile, 'utf8'))
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const width of [1400, 360]) {
  const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
  const page = await ctx.newPage()
  await page.goto(`https://netzwerky.pages.dev/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(300)
  const g = await page.evaluate(({ pg, book }) => {
    const img = [...document.querySelectorAll('img')].find((i) => (i.currentSrc || i.src).includes(`/pages/${book}/`))
    const q = img.getBoundingClientRect(); const s = q.width / img.naturalWidth
    const els = [...document.querySelectorAll('.tap-grow')]
    return { s, rects: els.map((e) => { const r = e.getBoundingClientRect(); return [(r.left - q.left) / s, (r.top - q.top) / s, r.width / s, r.height / s] }) }
  }, { pg, book })
  for (const p of pts) {
    const hits = g.rects.map((r, i) => ({ i, r })).filter(({ r }) => p.x >= r[0] && p.x <= r[0] + r[2] && p.y >= r[1] && p.y <= r[1] + r[3])
    console.log(JSON.stringify({ width, point: p.n, boxes_under: hits.map(({ i, r }) => ({ dom: i, x: Math.round(r[0]), y: Math.round(r[1]), w: Math.round(r[2]), h: Math.round(r[3]) })) }))
  }
  await ctx.close()
}
await b.close()
