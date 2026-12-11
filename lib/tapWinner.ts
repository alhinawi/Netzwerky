/**
 * The reader's tap resolution, as one pure module.
 *
 * ScanReader renders one button per printed word box, and a finger on the page can land
 * inside several of them at once. The button that receives the event therefore does not
 * own the tap: the click handler converts the point to page units and asks tapWinner
 * which box the point belongs to. scripts/validate-scan-overlaps.mjs runs the same three
 * functions over every box of every page before a page-data change ships, so the check
 * and the reader cannot resolve a point differently. Keep the tap geometry here, in one
 * place: a second copy is a gate that measures something the reader does not do.
 */

/** A printed box, in the page's own units (the scan's pixel space). */
export type TapBox = { id: string; x: number; y: number; w: number; h: number }

/** A box's tap area, as fractions of its own width/height: what the CSS ::after pads use. */
export type TapPad = { t: number; b: number; l: number; r: number }

/** A box as the resolver sees it: printed rect, grown rect, and the grown area. */
export type TapTarget = {
  id: string
  live: boolean
  x: number
  y: number
  rw: number
  rh: number
  x0: number
  y0: number
  x1: number
  y1: number
  area: number
}

/** Content units, about 8 rendered px at phone width. */
export const MAX_TAP_GAP = 26

/**
 * Printed word and sentence boxes are only a few rendered px tall on a phone. Each one
 * grows an invisible tap area to the midpoint of the gap to its nearest neighbour on
 * every side, so neighbours meet exactly and never overlap. A side with no neighbour
 * grows by a small fixed amount.
 */
export function tapPadFor(rects: readonly TapBox[]): Map<string, TapPad> {
  const out = new Map<string, TapPad>()
  for (const r of rects) {
    let up = MAX_TAP_GAP, down = MAX_TAP_GAP, left = MAX_TAP_GAP, right = MAX_TAP_GAP
    for (const o of rects) {
      if (o.id === r.id) continue
      const vOverlap = Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x)
      const hOverlap = Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y)
      if (vOverlap > 0) {
        if (o.y + o.h <= r.y + 0.5) up = Math.min(up, r.y - (o.y + o.h))
        else if (o.y >= r.y + r.h - 0.5) down = Math.min(down, o.y - (r.y + r.h))
      }
      if (hOverlap > 0) {
        if (o.x + o.w <= r.x + 0.5) left = Math.min(left, r.x - (o.x + o.w))
        else if (o.x >= r.x + r.w - 0.5) right = Math.min(right, o.x - (r.x + r.w))
      }
    }
    out.set(r.id, {
      t: Math.max(0, up) / 2 / Math.max(1, r.h),
      b: Math.max(0, down) / 2 / Math.max(1, r.h),
      l: Math.max(0, left) / 2 / Math.max(1, r.w),
      r: Math.max(0, right) / 2 / Math.max(1, r.w),
    })
  }
  return out
}

/**
 * A box with no word in it (a marker, a bare number, a rule) opens nothing, so it must
 * not take the point from a real word underneath it. A box that prints only separators
 * but carries a real gloss still counts: it has something to show.
 */
export function isLiveWord(text: string, ar?: string): boolean {
  return /[a-zäöüßA-ZÄÖÜ0-9]/.test(text) || !!(ar && ar.trim().toLowerCase() !== text.trim().toLowerCase())
}

/** Every word box of a page, with its grown tap rect and area. */
export function tapTargetsFor(
  words: readonly (TapBox & { text: string; ar?: string })[],
  pad: Map<string, TapPad>,
): TapTarget[] {
  return words.map((w) => {
    const p = pad.get(w.id) ?? { t: 0, b: 0, l: 0, r: 0 }
    const x0 = w.x - p.l * w.w, y0 = w.y - p.t * w.h
    const x1 = w.x + w.w + p.r * w.w, y1 = w.y + w.h + p.b * w.h
    return { id: w.id, live: isLiveWord(w.text, w.ar), x: w.x, y: w.y, rw: w.w, rh: w.h, x0, y0, x1, y1, area: (x1 - x0) * (y1 - y0) }
  })
}

/**
 * Tap resolution, independent of DOM order. A point can sit inside more than one grown
 * tap area. If a box's own printed rect contains the point, that box is what the finger
 * is on, and among those the shorter line wins; only when no rect contains it do the
 * grown areas decide, smallest first. Ties keep the later box in document order, which
 * is what paint order used to give.
 */
export function tapWinner(targets: readonly TapTarget[], px: number, py: number): string | null {
  let own: TapTarget | null = null
  let padded: TapTarget | null = null
  for (const t of targets) {
    if (!t.live) continue
    if (px >= t.x && px <= t.x + t.rw && py >= t.y && py <= t.y + t.rh) {
      if (!own || t.rh < own.rh || (t.rh === own.rh && t.area <= own.area)) own = t
    }
    if (px >= t.x0 && px <= t.x1 && py >= t.y0 && py <= t.y1) {
      if (!padded || t.area <= padded.area) padded = t
    }
  }
  return (own ?? padded)?.id ?? null
}
