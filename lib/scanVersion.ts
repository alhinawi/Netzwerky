/** Page scans are served with `Cache-Control: immutable` for a year (public/_headers),
 *  so a replaced image only reaches readers if its URL changes. Every variant
 *  (.jpg, .webp, -900.webp, -tiny.webp) carries this version in `?v=`.
 *  Bump the entry here whenever the image files of those pages are replaced in place.
 *  Pages not listed keep v=2 on the .jpg and no query on the webp variants, so nothing already cached is invalidated. */
const DEFAULT_VER = 2

/** A replaced page range. `full` is the pixel width of the full {page}.webp when it differs
 *  from the .jpg (a 300 dpi render behind a 150 dpi .jpg); `hi` says a -1400.webp exists too,
 *  which is the step a 3x phone needs between -900 and the full scan. */
type Replaced = { book: string; from: number; to: number; ver: number; full?: number; hi?: boolean }

const REPLACED: Replaced[] = [
  { book: 'b1-kb', from: 127, to: 134, ver: 3 }, // de-rotated scans
  // First match wins, so 44..52 keep their sharp 2481 scan (and a -1400 step) ahead of the range below.
  // ver 5 because v=4 of these nine URLs was briefly served as the 1400 file.
  { book: 'a1-kb', from: 44, to: 52, ver: 5, full: 2481, hi: true },
  // a1-kb 14..175 re-rendered from the 300 dpi PDF: full webp 1400 (a 3x phone needs
  // about 1236), a 900 step and a tiny stand-in. The .jpg stays at 1241, since it is only
  // the flip's under-image. Pages 1..13 come from a different source and are not in here.
  { book: 'a1-kb', from: 14, to: 175, ver: 4, full: 1400 },
  // b1-ab pages 1..40 re-rendered from the 300 dpi Uebungsbuch PDF (Netzwerk_B1_UB_S1-40).
  // Same shape as the a1-kb roll: 1400 full, 900 step, .jpg kept.
  { book: 'b1-ab', from: 1, to: 40, ver: 3, full: 1400 },
]

function replaced(book: string, printed: number | null | undefined) {
  return REPLACED.find((r) => r.book === book && printed != null && printed >= r.from && printed <= r.to)
}

/** Version for the .jpg URL (which has always carried ?v=2). */
export function scanVer(book: string, printed: number | null | undefined): number {
  return replaced(book, printed)?.ver ?? DEFAULT_VER
}

/** Query for the other variants: empty for untouched pages so their cached files stay valid. */
export function scanQ(book: string, printed: number | null | undefined): string {
  const r = replaced(book, printed)
  return r ? `?v=${r.ver}` : ''
}

/** Width of the full {page}.webp in pixels: the .jpg width unless the page was re-rendered sharper. */
export function scanFullW(book: string, printed: number | null | undefined, jpgW: number): number {
  return replaced(book, printed)?.full ?? jpgW
}

/** True when the page also has a -1400.webp (a 3x screen wants it before the full scan). */
export function scanHasHi(book: string, printed: number | null | undefined): boolean {
  return Boolean(replaced(book, printed)?.hi)
}

/** The srcset for the scan at zoom 1: a 3x phone takes the sharpest file it can use. */
export function scanSrcSet(book: string, printed: number | null | undefined, jpgW: number): string {
  const base = `/pages/${book}/${String(printed ?? 0).padStart(3, '0')}`
  const q = scanQ(book, printed)
  const parts = [`${base}-900.webp${q} 900w`]
  if (scanHasHi(book, printed)) parts.push(`${base}-1400.webp${q} 1400w`)
  parts.push(`${base}.webp${q} ${scanFullW(book, printed, jpgW)}w`)
  return parts.join(', ')
}
