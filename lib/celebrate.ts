// Short confetti burst for a fully correct check. Canvas only, no dependencies.
// Under prefers-reduced-motion nothing is drawn.
let stopCurrent: (() => void) | undefined

export function celebrate() {
  if (typeof document === 'undefined') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  stopCurrent?.()
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '60' })
  const w = window.innerWidth
  const h = window.innerHeight
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = w * dpr
  canvas.height = h * dpr
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  document.body.append(canvas)
  ctx.scale(dpr, dpr)
  const colors = ['#d9304f', '#ffb83e', '#2f9e6b', '#4aa8d8', '#8a6fe0']
  const parts = Array.from({ length: 70 }, (_, i) => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9
    const v = 7 + Math.random() * 7
    return { x: w / 2, y: h * 0.7, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 3 + Math.random() * 3, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[i % colors.length] }
  })
  const t0 = performance.now()
  let frame = 0
  const stop = () => { cancelAnimationFrame(frame); canvas.remove(); if (stopCurrent === stop) stopCurrent = undefined }
  stopCurrent = stop
  const draw = (now: number) => {
    const t = now - t0
    ctx.clearRect(0, 0, w, h)
    for (const p of parts) {
      p.vy += 0.28
      p.vx *= 0.99
      p.x += p.vx
      p.y += p.vy
      p.rot += p.vr
      ctx.globalAlpha = Math.max(0, 1 - t / 1500)
      ctx.fillStyle = p.c
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r)
      ctx.restore()
    }
    if (t < 1500) frame = requestAnimationFrame(draw)
    else stop()
  }
  frame = requestAnimationFrame(draw)
}
