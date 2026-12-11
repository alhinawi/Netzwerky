import { chromium } from 'playwright'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const pts = [{ n: 'b77 lower', x: 1087, y: 1481 }, { n: 'b78 lower', x: 1086, y: 1502 }]
for (const width of [1400, 360]) {
  const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
  const page = await ctx.newPage()
  await page.goto(`https://netzwerky.pages.dev/read/a1-ab/72/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(300)
  const geom = await page.evaluate(() => {
    const img = [...document.querySelectorAll('img')].find((i) => (i.currentSrc || i.src).includes('/pages/a1-ab/072'))
    const q = img.getBoundingClientRect(); const s = q.width / 1241
    const els = [...document.querySelectorAll('.tap-grow')]
    return { s, left: q.left, top: q.top, rects: els.map((e) => { const r = e.getBoundingClientRect(); return [(r.left - q.left) / s, (r.top - q.top) / s, r.width / s, r.height / s] }) }
  })
  for (const p of pts) {
    const hits = geom.rects.map((r, i) => ({ i, r })).filter(({ r }) => p.x >= r[0] && p.x <= r[0] + r[2] && p.y >= r[1] && p.y <= r[1] + r[3])
    console.log(JSON.stringify({ width, point: p.n, scale: +geom.s.toFixed(3), boxes_under_point: hits.map(({ i, r }) => ({ dom: i, x: Math.round(r[0]), y: Math.round(r[1]), w: Math.round(r[2]), h: Math.round(r[3]) })) }))
  }
  await ctx.close()
}
await b.close()
