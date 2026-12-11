import { chromium } from 'playwright'
import { blockAudio } from './block-audio.mjs'
const [,, base, book, pg, id, W] = process.argv
const width = Number(W)
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600, serviceWorkers: 'block' })
await blockAudio(ctx, globalThis.__tts || (globalThis.__tts = []))
const page = await ctx.newPage()
await page.goto(`${base}/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
await page.waitForSelector('.tap-grow'); await page.waitForTimeout(200)
const info = await page.evaluate((id) => {
  const els = [...document.querySelectorAll(`[data-word-id="${id}"]`)]
  return els.map((e) => {
    const r = e.getBoundingClientRect()
    const cs = getComputedStyle(e)
    return { cls: String(e.className).slice(0, 40), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], z: cs.zIndex, pe: cs.pointerEvents, op: cs.opacity }
  })
}, id)
console.log(JSON.stringify({ count: info.length, info }))
// click the centre of the first one
const target = page.locator(`[data-word-id="${id}"]`).first()
await target.scrollIntoViewIfNeeded()
const box = await target.boundingBox()
const cx = box.x + box.width / 2, cy = box.y + box.height / 2
const under = await page.evaluate(({ cx, cy }) => document.elementsFromPoint(cx, cy).slice(0, 4).map((e) => `${e.tagName}.${String(e.className).slice(0, 22)}#${e.getAttribute('data-word-id') || ''}`), { cx, cy })
if (width < 600) await page.touchscreen.tap(cx, cy); else await page.mouse.click(cx, cy)
await page.waitForTimeout(250)
const after = await page.evaluate(() => {
  const ringed = [...document.querySelectorAll('.tap-grow')].filter((e) => e.className.includes('ring-2')).map((e) => e.getAttribute('data-word-id'))
  const body = document.body.innerText.replace(/\s+/g, ' ')
  return { ringed, popup: !!document.querySelector('.word-pop,[role="dialog"]'), tail: body.slice(-160) }
})
console.log(JSON.stringify({ box: [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)], under, after }))
await b.close()
