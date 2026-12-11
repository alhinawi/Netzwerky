import { chromium } from 'playwright'
import { blockAudio } from './block-audio.mjs'
const [,, base, book, pg, id, widthArg] = process.argv
const width = Number(widthArg)
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
await blockAudio(ctx, [])
const page = await ctx.newPage()
await page.goto(`${base}/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
await page.waitForSelector('.tap-grow'); await page.waitForTimeout(400)
const el = page.locator(`[data-word-id="${id}"]`).first()
await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(150)
const box = await el.boundingBox()
await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
await page.waitForTimeout(400)
const r = await page.evaluate(() => [...document.querySelectorAll('div')].filter((d) => d.className.includes('neutral-900')).map((d) => { const q = d.getBoundingClientRect(); return { cls: String(d.className).slice(0, 50), rect: [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)], text: d.innerText.replace(/\s+/g, ' ').slice(0, 60) } }))
console.log(JSON.stringify(r, null, 1))
await b.close()
