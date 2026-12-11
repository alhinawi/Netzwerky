import { chromium } from 'playwright'
const [,, book, pg, px, py, label] = process.argv
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const W of [1400, 360]) {
  const ctx = await b.newContext({ viewport: { width: W, height: W < 600 ? 800 : 950 }, isMobile: W < 600, hasTouch: W < 600 })
  const page = await ctx.newPage()
  await page.goto(`https://netzwerky.pages.dev/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(200)
  const at = await page.evaluate(({ x, y }) => {
    const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
    const q = img.getBoundingClientRect(); const s = q.width / 1241
    window.scrollBy(0, q.top + y * s - window.innerHeight / 2)
    const q2 = img.getBoundingClientRect(); const s2 = q2.width / 1241
    return { cx: q2.left + x * s2, cy: q2.top + y * s2 }
  }, { x: Number(px), y: Number(py) })
  if (W < 600) await page.touchscreen.tap(at.cx, at.cy); else await page.mouse.click(at.cx, at.cy)
  await page.waitForTimeout(250)
  const r = await page.evaluate(() => {
    const ringed = [...document.querySelectorAll('.tap-grow')].filter((e) => e.className.includes('ring-2')).map((e) => e.getAttribute('data-word-id'))
    const body = document.body.innerText
    return { ringed, arabic: /صوت|حوار/.test(body) ? body.match(/[\u0600-\u06FF\u0750-\u077F ]{2,20}/g)?.slice(0, 4) : null, hasSound: body.includes('صوت') }
  })
  console.log(JSON.stringify({ label, W, ...r }))
  await ctx.close()
}
await b.close()
