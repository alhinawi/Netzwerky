import { chromium } from 'playwright'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 1400, height: 950 } })
const page = await ctx.newPage()
await page.goto(`https://netzwerky.pages.dev/read/a1-ab/74/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
await page.waitForSelector('.tap-grow'); await page.waitForTimeout(300)
const d = await page.evaluate(() => {
  const els = [...document.querySelectorAll('.tap-grow')]
  const imgs = [...document.querySelectorAll('img')].map((i) => ({ src: (i.currentSrc || i.src).slice(-30), nw: i.naturalWidth, w: Math.round(i.getBoundingClientRect().width) }))
  return { n: els.length, imgs, sample: els.slice(40, 46).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }) }
})
console.log(JSON.stringify(d, null, 1).slice(0, 1200))
await b.close()
