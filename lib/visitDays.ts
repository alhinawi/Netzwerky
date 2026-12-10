/** How many separate days this device has opened the site, and the sign-in gate that
 *  follows from it.
 *
 *  Everything here is device-local on purpose: the count has to work with no network,
 *  and it must never lock a class out of a book at the centre, where there is no
 *  internet at all. A day is one calendar day on which the site was opened. */

const DAYS_KEY = 'nw-visit-days'
const KEEP = 14

/** Reading is free for this many days; the gate starts on the next day of use. */
export const FREE_DAYS = 3

const dayOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

function read(): string[] {
  try {
    const raw = localStorage.getItem(DAYS_KEY)
    const saved: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(saved) ? saved.filter((d): d is string => typeof d === 'string') : []
  } catch {
    return []
  }
}

/** Days this device has opened the site, without counting today. */
export function visitDays(): number {
  return read().length
}

/** Counts today once and returns the number of days the site has been opened. */
export function noteVisitDay(now = new Date()): number {
  const days = read()
  const today = dayOf(now)
  if (!days.includes(today)) {
    days.push(today)
    try {
      localStorage.setItem(DAYS_KEY, JSON.stringify(days.slice(-KEEP)))
    } catch {
      /* private mode: the gate simply never comes due, which is the safe way to fail */
    }
  }
  return Math.min(days.length, KEEP)
}

/** True for the installed app rather than the web site. The gate never applies there:
 *  an install is the offline copy used in class, and a gate in it can only lock a
 *  lesson out. */
export function isInstalled(): boolean {
  try {
    if (window.matchMedia('(display-mode: standalone)').matches) return true
  } catch {
    /* no matchMedia: treat it as the web site */
  }
  return Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
}
