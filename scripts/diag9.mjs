// Screen-pixel taps on one box: centre, one pixel lower, two pixels inside top and bottom.
import { chromium } from 'playwright'
import { blockAudio } from './block-audio.mjs'
const [,, base, book, pg, id] = process.argv
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const W of [320, 360, 1400]) {
  const ctx = await b.newContext({ viewport: { width: W, height: W < 600 ? 800 : 950 }, isMobile: W < 600, hasTouch: W < 600, serviceWorkers: 'block' })
  await blockAudio(ctx, globalThis.__tts || (globalThis.__tts = []))
  const page = await ctx.newPage()
  await page.goto(`${base}/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(400)
  const el = page.locator(`[data-word-id="${id}"]`).first()
  await el.scrollIntoViewIfNeeded()
  await page.waitForTimeout(200)
  const box = await el.boundingBox()
  const pts = {
    centre: [box.x + box.width / 2, box.y + box.height / 2],
    lower1: [box.x + box.width / 2, box.y + box.height / 2 + 1],
    topIn2: [box.x + box.width / 2, box.y + 2],
    botIn2: [box.x + box.width / 2, box.y + box.height - 2],
  }
  const out = {}
  for (const [k, [cx, cy]] of Object.entries(pts)) {
    if (W < 600) await page.touchscreen.tap(cx, cy); else await page.mouse.click(cx, cy)
    await page.waitForTimeout(200)
    out[k] = await page.evaluate(() => {
      const act = [...document.querySelectorAll('.tap-grow')].find((e) => e.className.includes('ring-2'))
      const body = document.body.innerText.replace(/\s+/g, ' ')
      return { ring: act ? act.getAttribute('data-word-id') : null, card: /مفيش معنى|LeoB/.test(body) }
    })
    await page.keyboard.press('Escape').catch(() => {})
    await page.waitForTimeout(80)
  }
  console.log(JSON.stringify({ W, box: [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)], out }))
  await ctx.close()
}
console.error(JSON.stringify({ blockedTts: (globalThis.__tts || []).length }))
await b.close()
