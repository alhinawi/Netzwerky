import { chromium } from 'playwright'
const [,, book, pg, pw, y0, y1] = process.argv
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const width of [1400, 360]) {
  const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
  const page = await ctx.newPage()
  await page.goto(`https://netzwerky.pages.dev/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(300)
  const d = await page.evaluate(({ PW, y0, y1 }) => {
    const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
    const q = img.getBoundingClientRect(); const s = q.width / PW
    return [...document.querySelectorAll('.tap-grow')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round((r.left - q.left) / s), Math.round((r.top - q.top) / s), Math.round(r.width / s), Math.round(r.height / s)] }).filter((r) => r[1] > y0 && r[1] < y1)
  }, { PW: Number(pw), y0: Number(y0), y1: Number(y1) })
  console.log(width, JSON.stringify(d))
  await ctx.close()
}
await b.close()
