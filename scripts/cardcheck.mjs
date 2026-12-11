// Card check: tap a box, then measure and photograph the card at a given width.
// Audio is blocked, so no TTS characters are drawn.
import { chromium } from 'playwright'
import { blockAudio } from './block-audio.mjs'
const [,, base, book, pg, id, widthArg, shot] = process.argv
const width = Number(widthArg)
const attempts = []
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600, serviceWorkers: 'block' })
await blockAudio(ctx, attempts)
const page = await ctx.newPage()
await page.goto(`${base}/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
await page.waitForSelector('.tap-grow'); await page.waitForTimeout(400)
const el = page.locator(`[data-word-id="${id}"]`).first()
await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(150)
const box = await el.boundingBox()
const cx = box.x + box.width / 2, cy = box.y + box.height / 2
if (width < 600) await page.touchscreen.tap(cx, cy); else await page.mouse.click(cx, cy)
await page.waitForTimeout(400)
const info = await page.evaluate(() => {
  const card = [...document.querySelectorAll('div')].find((d) => d.className.includes('bg-neutral-900') && d.getBoundingClientRect().top > 60) || null
  if (!card) return { card: null }
  const r = card.getBoundingClientRect()
  const cs = getComputedStyle(card)
  return {
    text: card.innerText.replace(/\s+/g, ' ').trim(),
    rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
    insideViewport: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1,
    scrollOverflow: card.scrollWidth > card.clientWidth + 1 || card.scrollHeight > card.clientHeight + 1,
    dir: cs.direction,
    latinSentence: /[A-Za-z]{3,}\s+[A-Za-z]{3,}/.test(card.innerText),
  }
})
if (shot) await page.screenshot({ path: shot, clip: { x: 0, y: Math.max(0, info.rect[1] - 40), width, height: Math.min(400, 950 - Math.max(0, info.rect[1] - 40)) } })
console.log(JSON.stringify({ width, id, ...info, blockedTts: attempts.length }))
await b.close()
