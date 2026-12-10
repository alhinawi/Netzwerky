/** The page a book was last open on, kept per book on this device.
 *
 *  Opening a book returns to that page, and only a book never opened starts at its
 *  first page. Nothing here touches the network: the value is a plain localStorage
 *  entry, so a book still opens on the right page offline and in the installed app. */

export const LAST_PAGE_KEY = 'nw-last-page'

/** One key per book, so each book keeps its own place. */
export const lastPageKey = (book: string) => `${LAST_PAGE_KEY}:${book}`

export function readLastPage(book: string): number | null {
  try {
    const raw = localStorage.getItem(lastPageKey(book))
    const printed = raw ? Number(raw) : NaN
    return Number.isInteger(printed) && printed > 0 ? printed : null
  } catch {
    return null
  }
}

export function rememberLastPage(book: string, printed: number): void {
  if (!Number.isInteger(printed) || printed <= 0) return
  try {
    localStorage.setItem(lastPageKey(book), String(printed))
  } catch {
    /* Private mode or a full store must not stop the reader turning pages. */
  }
}
