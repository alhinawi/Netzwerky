// tap-audit.mjs - real centre taps on the reader, per box, at two viewport widths.
// Usage: TARGETS=/tmp/targets.json node scripts/tap-audit.mjs <base-url> <boxes.json> [pages]
// boxes.json: [{ page, book, boxes:[{id,dom,text,x,y,w,h}] }] (refit-bands.py dump)
// TARGETS: { "<page>": ["b23", ...] } - boxes whose centre gets tapped; default every box.
// Prints one JSON line per page+width: { page, width, hits:[{id, hit, popup}] }
import { chromium } from 'playwright'
import fs from 'node:fs'

const base = process.argv[2] || 'https://netzwerky.pages.dev'
const boxesFile = process.argv[3]
const only = process.argv[4] ? process.argv[4].split(',').map(Number) : null
const widths = (process.env.WIDTHS || '1400,360').split(',').map(Number)
const targets = process.env.TARGETS ? JSON.parse(fs.readFileSync(process.env.TARGETS, 'utf8')) : null
const data = JSON.parse(fs.readFileSync(boxesFile, 'utf8')).filter((p) => !only || only.includes(p.page))

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const pg of data) {
  for (const width of widths) {
    const ctx = await browser.newContext({
      viewport: { width, height: width < 600 ? 800 : 950 },
      deviceScaleFactor: 1,
      isMobile: width < 600,
      hasTouch: width < 600,
    })
    const page = await ctx.newPage()
    const url = `${base}/read/${pg.book}/${pg.page}/?cb=${Date.now()}`
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForSelector('.tap-grow', { timeout: 20000 })
    await page.waitForTimeout(250)
    const count = await page.evaluate(() => document.querySelectorAll('.tap-grow').length)
    const wanted = targets ? (targets[String(pg.page)] || []) : null
    const boxes = pg.boxes.filter((b) => (!wanted || wanted.includes(b.id)) && b.dom < count)
    const hits = []
    for (const b of boxes) {
      const r = await page.evaluate((i) => {
        const el = document.querySelectorAll('.tap-grow')[i]
        el.scrollIntoView({ block: 'center', inline: 'center' })
        const q = el.getBoundingClientRect()
        return { x: q.left, y: q.top, w: q.width, h: q.height }
      }, b.dom)
      if (!r.w || !r.h) { hits.push({ id: b.id, hit: null, popup: 'no-rect' }); continue }
      const cx = r.x + r.w / 2
      const cy = r.y + r.h / 2
      const hit = await page.evaluate(({ cx, cy }) => {
        const el = document.elementFromPoint(cx, cy)
        const grow = el && el.closest ? el.closest('.tap-grow') : null
        if (!grow) return null
        return [...document.querySelectorAll('.tap-grow')].indexOf(grow)
      }, { cx, cy })
      const hitId = hit === null ? null : (pg.boxes.find((q) => q.dom === hit)?.id ?? `#${hit}`)
      if (width < 600) await page.touchscreen.tap(cx, cy)
      else await page.mouse.click(cx, cy)
      await page.waitForTimeout(300)
      const popup = await page.evaluate(() => {
        const pop = document.querySelector('div[class*="z-30"][class*="bg-neutral-900"]')
        return pop ? pop.innerText.replace(/\s+/g, ' ').slice(0, 70) : null
      })
      if (popup) {
        await page.evaluate(() => {
          const pop = document.querySelector('div[class*="z-30"][class*="bg-neutral-900"]')
          if (!pop) return
          const x = [...pop.querySelectorAll('button')].find((b) => b.textContent.trim() === '×')
          if (x) x.click()
        })
        await page.waitForTimeout(120)
      }
      hits.push({ id: b.id, hit: hitId, popup })
    }
    console.log(JSON.stringify({ page: pg.page, book: pg.book, width, hits }))
    await ctx.close()
  }
}
await browser.close()
