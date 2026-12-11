import { chromium } from 'playwright'
import fs from 'node:fs'
const [,, book, pg, pw] = process.argv
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
await page.goto(`https://netzwerky.pages.dev/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
await page.waitForSelector('.tap-grow'); await page.waitForTimeout(300)
const d = await page.evaluate((PW) => {
  const imgs = [...document.querySelectorAll('img')].map((i) => ({ src: (i.currentSrc || i.src).slice(-28), nw: i.naturalWidth, w: Math.round(i.getBoundingClientRect().width), l: Math.round(i.getBoundingClientRect().left), t: Math.round(i.getBoundingClientRect().top) }))
  const els = [...document.querySelectorAll('.tap-grow')]
  const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
  const q = img.getBoundingClientRect(); const s = q.width / PW
  return { n: els.length, s: +s.toFixed(3), imgs, rects: els.slice(0, 4).map((e) => { const r = e.getBoundingClientRect(); return [Math.round((r.left - q.left) / s), Math.round((r.top - q.top) / s), Math.round(r.width / s), Math.round(r.height / s)] }) }
}, Number(pw))
console.log(JSON.stringify(d))
await b.close()
