import { chromium } from 'playwright'
import { TTS_HOST } from './block-audio.mjs'
const base = process.argv[2] || 'http://127.0.0.1:3000'
const cases = [
  { book: 'a1-kb', page: 72, id: 'v2', widths: [{ w: 360, h: 640, scroll: 10 }, { w: 320, h: 568, scroll: 9 }] },
  { book: 'a2-kb', page: 103, id: 'n5b', widths: [{ w: 360, h: 640, scroll: 10 }, { w: 320, h: 568, scroll: 9 }] },
]
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
let failures = 0
for (const c of cases) for (const vp of c.widths) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
  const requests = [], blocked = []
  await ctx.route('**/*', async route => {
    const url = route.request().url()
    requests.push(url)
    if (url.includes(TTS_HOST) || /\/tts\?|\/api\/tts|\/audio\//i.test(url)) { blocked.push(url); await route.abort('blockedbyclient'); return }
    await route.continue()
  })
  const page = await ctx.newPage()
  await page.goto(`${base}/read/${c.book}/${c.page}/?tapverify=${Date.now()}`, { waitUntil: 'networkidle' })
  const before = await page.evaluate(({ id, scroll }) => {
    const host = document.querySelector('[data-word-id]')?.parentElement?.parentElement
    const target = document.querySelector(`[data-word-id="${id}"]`)
    const pageNo = location.pathname.match(/(\d+)\/?$/)?.[1]
    const scan = [...document.querySelectorAll('img')].find(i => i.complete && i.naturalWidth > 0 && (i.currentSrc || i.src).includes(`/${String(pageNo).padStart(3, '0')}-900.webp`))
    const box = target?.getBoundingClientRect(), image = scan?.getBoundingClientRect()
    const container = scan?.parentElement
    if (!target || !scan || !container) return { error: 'target, base image or scroll container not found', pageNo }
    container.scrollTop = scroll
    const post = scan.getBoundingClientRect()
    const r = target.getBoundingClientRect()
    return { scrollTop: container.scrollTop, scrollHeight: container.scrollHeight, clientHeight: container.clientHeight, containerTag: container.tagName, containerClass: String(container.className), targetTop: r.top, scanTop: post.top, containerTop: container.getBoundingClientRect().top, x: r.left + r.width / 2, y: r.top + 1, baseSrc: scan.currentSrc || scan.src, initialScanTop: image.top }
  }, { id: c.id, scroll: vp.scroll })
  if (before.error) { console.log(JSON.stringify({ book: c.book, page: c.page, width: vp.w, error: before.error, requests: requests.length })); failures++; await ctx.close(); continue }
  await page.mouse.click(before.x, before.y)
  await page.waitForTimeout(250)
  const selected = await page.evaluate(id => {
    const el = document.querySelector(`[data-word-id="${id}"]`)
    return { targetSelected: /ring-2/.test(el?.className || ''), selected: [...document.querySelectorAll('[data-word-id]')].filter(e => /ring-2/.test(e.className)).map(e => e.getAttribute('data-word-id')) }
  }, c.id)
  const ok = selected.targetSelected
  if (!ok) failures++
  console.log(JSON.stringify({ book: c.book, page: c.page, width: vp.w, expected: c.id, scrollTop: before.scrollTop, clientHeight: before.clientHeight, scrollHeight: before.scrollHeight, containerTop: before.containerTop, scanTop: before.scanTop, targetTop: before.targetTop, selected: selected.selected, ok, requests: requests.length, audioAndTtsBlocked: blocked.length }))
  await ctx.close()
}
await browser.close()
process.exit(failures ? 1 : 0)
