import { chromium } from 'playwright'
const [,, book, pg, id] = process.argv
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const W of [1400, 360]) {
  const ctx = await b.newContext({ viewport: { width: W, height: W < 600 ? 800 : 950 }, isMobile: W < 600, hasTouch: W < 600 })
  const page = await ctx.newPage()
  await page.goto(`https://netzwerky.pages.dev/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(200)
  const el = page.locator(`[data-word-id="${id}"]`)
  await el.scrollIntoViewIfNeeded()
  const box = await el.boundingBox()
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2
  const under = await page.evaluate(({ cx, cy }) => document.elementsFromPoint(cx, cy).slice(0, 3).map((e) => `${e.tagName}.${String(e.className).slice(0, 24)}#${e.getAttribute('data-word-id') || ''}`), { cx, cy })
  if (W < 600) await page.touchscreen.tap(cx, cy); else await page.mouse.click(cx, cy)
  await page.waitForTimeout(250)
  const r = await page.evaluate(() => {
    const ringed = [...document.querySelectorAll('.tap-grow')].filter((e) => e.className.includes('ring-2')).map((e) => e.getAttribute('data-word-id'))
    return { ringed, sound: document.body.innerText.includes('صوت'), body: document.body.innerText.replace(/\n/g, ' ').slice(0, 120) }
  })
  console.log(JSON.stringify({ W, id, box: [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)], under, ...r }))
  await ctx.close()
}
await b.close()
