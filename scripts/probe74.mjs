import { chromium } from 'playwright'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const width of [1400, 360]) {
  const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
  const page = await ctx.newPage()
  await page.goto(`https://netzwerky.pages.dev/read/a1-ab/74/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(200)
  const r = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.tap-grow')]
    const nb = els.find((e) => (e.textContent || '').includes('Kartoffelsuppe'))
    if (!nb) return { err: 'no nb', n: els.length }
    nb.scrollIntoView({ block: 'center', inline: 'center' })
    const q = nb.getBoundingClientRect()
    const out = []
    for (const dx of [-14, -8, -4, 0, 4]) {
      const el = document.elementFromPoint(q.left + dx, q.top + q.height / 2)
      const btn = el && el.closest('.tap-grow')
      out.push({ dx, under: btn ? (btn.textContent || '').trim().slice(0, 24) : String(el && el.className).slice(0, 30) })
    }
    return { left: q.left, w: q.width, out }
  })
  console.log(width, JSON.stringify(r))
  await ctx.close()
}
await b.close()
