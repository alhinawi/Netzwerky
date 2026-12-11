import { chromium } from 'playwright'
import fs from 'node:fs'
const [,, specFile] = process.argv
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8')) // [{book,page,pw,name,x,y}]
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const width of [1400, 360]) {
  const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
  const page = await ctx.newPage()
  for (const s of spec) {
    await page.goto(`https://netzwerky.pages.dev/read/${s.book}/${s.page}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
    await page.waitForSelector('.tap-grow'); await page.waitForTimeout(250)
    const r = await page.evaluate(({ PW, x, y }) => {
      const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
      const q = img.getBoundingClientRect(); const sc = q.width / PW
      window.scrollBy(0, q.top + y * sc - window.innerHeight / 2)
      const q2 = img.getBoundingClientRect()
      const px = q2.left + x * sc, py = q2.top + y * sc
      const el = document.elementFromPoint(px, py)
      return { px, py, under: el ? (el.className || 'img') : 'none' }
    }, { PW: s.pw, x: s.x, y: s.y })
    await page.mouse.click(r.px, r.py); await page.waitForTimeout(500)
    const txt = await page.evaluate(({ px, py }) => {
      const els = [...document.querySelectorAll('div,section')].filter((e) => { const c = String(e.className); return c.includes('z-30') || c.includes('absolute') })
      const shown = els.map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()).filter((t) => t.length > 1 && t.length < 120)
      return shown.slice(-1)[0] || 'nothing'
    }, r)
    console.log(JSON.stringify({ width, point: s.name, under: String(r.under).slice(0, 24), opened: txt.slice(0, 60) }))
    await page.keyboard.press('Escape')
  }
  await ctx.close()
}
await b.close()
