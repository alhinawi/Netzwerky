// tap-replica.mjs - hit-test the reader's tap geometry locally, before deploying.
// Builds the same absolute boxes + ::after pads ScanReader renders (percent geometry,
// pad = half the gap to the neighbour capped at 13 content units, full 13 when two
// boxes overlap at all), then asks the browser which element takes a centre tap.
// Usage: node scripts/tap-replica.mjs <boxes.json> [pages] [--shots dir]
import { chromium } from 'playwright'
import fs from 'node:fs'

const file = process.argv[2]
const only = process.argv[3] && process.argv[3] !== '--shots' ? process.argv[3].split(',').map(Number) : null
const data = JSON.parse(fs.readFileSync(file, 'utf8')).filter((p) => !only || only.includes(p.page))

const html = (pg) => {
  const W = 1241, H = 1754
  const boxes = pg.boxes
  const pad = (r) => {
    const MAX = 26
    let up = MAX, down = MAX, left = MAX, right = MAX
    for (const o of boxes) {
      if (o === r) continue
      const vO = Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x)
      const hO = Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y)
      if (vO > 0) {
        if (o.y + o.h <= r.y + 0.5) up = Math.min(up, r.y - (o.y + o.h))
        else if (o.y >= r.y + r.h - 0.5) down = Math.min(down, o.y - (r.y + r.h))
      }
      if (hO > 0) {
        if (o.x + o.w <= r.x + 0.5) left = Math.min(left, r.x - (o.x + o.w))
        else if (o.x >= r.x + r.w - 0.5) right = Math.min(right, o.x - (r.x + r.w))
      }
    }
    return { t: Math.max(0, up) / 2 / Math.max(1, r.h), b: Math.max(0, down) / 2 / Math.max(1, r.h), l: Math.max(0, left) / 2 / Math.max(1, r.w), r: Math.max(0, right) / 2 / Math.max(1, r.w) }
  }
  const els = boxes.map((b, i) => {
    const p = pad(b)
    const st = `left:${(b.x / W) * 100}%;top:${(b.y / H) * 100}%;width:${(b.w / W) * 100}%;height:${(b.h / H) * 100}%;` +
      `--t:${p.t * 100}%;--b:${p.b * 100}%;--l:${p.l * 100}%;--r:${p.r * 100}%`
    return `<div class="tap-grow" data-i="${i}" data-id="${b.id}" style="${st}"></div>`
  }).join('')
  return `<!doctype html><html><head><style>
  *{box-sizing:border-box}body{margin:0}
  #sheet{position:relative;width:100%;aspect-ratio:${W}/${H};background:#fff}
  .tap-grow{position:absolute;border:0}
  .tap-grow::after{content:'';position:absolute;top:calc(-1*var(--t));right:calc(-1*var(--r));bottom:calc(-1*var(--b));left:calc(-1*var(--l))}
  </style></head><body><div id="sheet">${els}</div></body></html>`
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const pg of data) {
  for (const width of [1400, 360]) {
    const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
    const page = await ctx.newPage()
    await page.setContent(html(pg), { waitUntil: 'load' })
    const res = await page.evaluate(() => {
      const els = [...document.querySelectorAll('.tap-grow')]
      return els.map((el, i) => {
        el.scrollIntoView({ block: 'center', inline: 'center' })
        const r = el.getBoundingClientRect()
        const el2 = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        const g = el2 && el2.closest ? el2.closest('.tap-grow') : null
        return { id: el.dataset.id, hit: g ? g.dataset.id : null }
      })
    })
    const bad = res.filter((h) => h.hit !== h.id)
    console.log(JSON.stringify({ page: pg.page, width, bad }))
    await ctx.close()
  }
}
await browser.close()
