import { chromium } from 'playwright'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const pts = [
  { name: 'b77 lower (Meier/Maier)', x: 1087, y: 1481 },
  { name: 'b78 lower (Kreutner/Krauetner)', x: 1086, y: 1502 },
]
for (const width of [1400, 360]) {
  const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
  const page = await ctx.newPage()
  await page.goto(`https://netzwerky.pages.dev/read/a1-ab/72/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(300)
  for (const p of pts) {
    const r = await page.evaluate((p) => {
      const img = [...document.querySelectorAll('img')].find((i) => (i.currentSrc || i.src).includes('/pages/a1-ab/072'))
      if (!img) return { err: 'no img' }
      img.scrollIntoView({ block: 'center' })
      const q = img.getBoundingClientRect()
      const s = q.width / 1241
      const px = q.left + p.x * s, py = q.top + p.y * s
      const el = document.elementFromPoint(px, py)
      const btn = el && el.closest('.tap-grow')
      return { px, py, s, before: btn ? 'tapgrow' : String(el && el.className).slice(0, 24) }
    }, p)
    if (r.err) { console.log(width, p.name, JSON.stringify(r)); continue }
    await page.mouse.click(r.px, r.py)
    await page.waitForTimeout(700)
    const got = await page.evaluate(({ px, py }) => {
      const el = document.elementFromPoint(px, py)
      const pop = el && el.closest('[class*=z-30],[role=dialog]')
      return { text: pop ? (pop.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60) : 'nothing' }
    }, r)
    console.log(JSON.stringify({ width, point: p.name, scale: +r.s.toFixed(3), under_before: r.before, after_click: got.text }))
    await page.keyboard.press('Escape'); await page.waitForTimeout(250)
  }
  await ctx.close()
}
await b.close()
