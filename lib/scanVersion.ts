/** Page scans are served with `Cache-Control: immutable` for a year (public/_headers),
 *  so a replaced image only reaches readers if its URL changes. Every variant
 *  (.jpg, .webp, -900.webp, -tiny.webp) carries this version in `?v=`.
 *  Bump the entry here whenever the image files of those pages are replaced in place.
 *  Pages not listed keep v=2 on the .jpg and no query on the webp variants, so nothing already cached is invalidated. */
const DEFAULT_VER = 2
const REPLACED: { book: string; from: number; to: number; ver: number }[] = [
  { book: 'b1-kb', from: 127, to: 134, ver: 3 }, // de-rotated scans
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
