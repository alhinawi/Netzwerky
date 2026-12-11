import { chromium } from 'playwright'
import fs from 'node:fs'
const base = process.argv[2] || 'https://netzwerky.pages.dev'
const specs = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
const widths = (process.env.WIDTHS || '1400,360').split(',').map(Number)
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const s of specs) {
  for (const width of widths) {
    const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    await page.goto(`${base}/read/${s.book}/${s.page}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
    await page.waitForSelector('.tap-grow', { timeout: 20000 })
    await page.waitForTimeout(200)
    const r = await page.evaluate((s) => {
      const els = [...document.querySelectorAll('.tap-grow')]
      const idx = s.ref.dom
      const ref = idx >= 0 ? els[idx] : null
      if (!ref) return { error: 'ref box not found', count: els.length }
      const refText = (ref.textContent || '').trim().slice(0, 40)
      ref.scrollIntoView({ block: 'center', inline: 'center' })
      const q = ref.getBoundingClientRect()
      const sx = q.width / s.ref.w, sy = q.height / s.ref.h
      return { px: q.left + (s.tap.x - s.ref.x) * sx, py: q.top + (s.tap.y - s.ref.y) * sy, domCount: els.length, refText }
    }, s)
    if (r.error) { console.log(JSON.stringify({ page: s.page, width, ...r })); await ctx.close(); continue }
    await page.mouse.click(r.px, r.py)
    await page.waitForTimeout(600)
    const got = await page.evaluate(({ px, py }) => {
      const el = document.elementFromPoint(px, py)
      const btn = el && el.closest('.tap-grow')
      const popup = [...document.querySelectorAll('[class*=popup],[class*=Popup],[role=dialog]')].map((e) => (e.innerText || '').trim()).filter(Boolean)
      return { under: btn ? (btn.textContent || '').trim().slice(0, 60) : (el ? String(el.className) + '|' + (el.textContent || '').trim().slice(0, 40) : 'none'), popup: popup.slice(0, 2) }
    }, r)
    console.log(JSON.stringify({ page: s.page, width, gone: s.gone, goneText: s.goneText, expect: s.expect, ...got }))
    await ctx.close()
  }
}
await browser.close()
