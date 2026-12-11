// One page load, one word tap, every request logged. Proves whether a plain tap asks the
// TTS Worker for audio, and proves the probe blocks it (the request is aborted, so no
// ElevenLabs characters are drawn).
import { chromium } from 'playwright'
import { TTS_HOST, blockAudio } from './block-audio.mjs'
const [,, base, book, pg, id, widthArg] = process.argv
const width = Number(widthArg || 360)
const attempts = []
const all = []
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600, serviceWorkers: 'block' })
await blockAudio(ctx, attempts)
ctx.on('request', (r) => all.push(r.url()))
const ttsResponses = []
ctx.on('response', (r) => { if (r.url().includes(TTS_HOST)) ttsResponses.push(r.status()) })
const page = await ctx.newPage()
await page.goto(`${base}/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
await page.waitForSelector('.tap-grow'); await page.waitForTimeout(500)
const before = all.length
const el = page.locator(`[data-word-id="${id}"]`).first()
await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(150)
const box = await el.boundingBox()
const cx = box.x + box.width / 2, cy = box.y + box.height / 2
if (width < 600) await page.touchscreen.tap(cx, cy); else await page.mouse.click(cx, cy)
await page.waitForTimeout(1200)
const after = all.length
console.log(JSON.stringify({
  width, tapped: id,
  requestsAfterTap: all.slice(before, after).map((u) => u.replace(/text=[^&]{0,40}.*/, 'text=…')),
  ttsAttempts: attempts.length,
  ttsResponses,
  ttsUrls: attempts.map((a) => a.url),
  soundOn: await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('nw-sound') || '{}') } catch { return null } }),
  card: await page.evaluate(() => ({ ring: (() => { const a = [...document.querySelectorAll('.tap-grow')].find((e) => e.className.includes('ring-2')); return a ? a.getAttribute('data-word-id') : null })(), text: document.body.innerText.replace(/\s+/g, ' ').slice(-90) })),
}, null, 1))
await b.close()
