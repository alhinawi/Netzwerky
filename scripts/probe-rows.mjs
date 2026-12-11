import { chromium } from 'playwright'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const width of [1400, 360]) {
  const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
  const page = await ctx.newPage()
  await page.goto(`https://netzwerky.pages.dev/read/a1-ab/74/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(300)
  const g = await page.evaluate(() => {
    const img = [...document.querySelectorAll('img')].find((i) => (i.currentSrc || i.src).includes('/pages/a1-ab/'))
    const q = img.getBoundingClientRect(); const s = q.width / img.naturalWidth
    const els = [...document.querySelectorAll('.tap-grow')]
    return els.map((e, i) => { const r = e.getBoundingClientRect(); return { i, x: Math.round((r.left - q.left) / s), y: Math.round((r.top - q.top) / s), w: Math.round(r.width / s), h: Math.round(r.height / s) } }).filter((r) => r.y > 1440 && r.y < 1540 && r.x < 420)
  })
  console.log(width, JSON.stringify(g))
  await ctx.close()
}
await b.close()
