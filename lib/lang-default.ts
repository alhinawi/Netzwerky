import { LANG_KEY, LANGS, isLang, type Lang } from './i18n'

/** Interface language of a first visit: where the visitor is, then what the device
 *  speaks, then English. A choice the visitor made is never overridden.
 *
 *  "Where the visitor is" comes from the device time zone, not an IP lookup: the
 *  site is static, so a lookup would mean a request before the first paint, and a
 *  VPN (which this owner runs) moves an IP to the wrong country anyway while the
 *  time zone stays right. The zones below cover the countries the owner named plus
 *  the rest of the German- and Arabic-speaking world; everything else opens in
 *  English, which is the most common language left over. */
export const TZ_LANG: Record<string, Lang> = {
  // German-speaking
  'Europe/Berlin': 'de', 'Europe/Vienna': 'de', 'Europe/Zurich': 'de', 'Europe/Luxembourg': 'de',
  'Europe/Liechtenstein': 'de', 'Europe/Busingen': 'de', 'Europe/Vaduz': 'de',
  // Arabic-speaking
  'Africa/Cairo': 'ar', 'Africa/Alexandria': 'ar', 'Africa/Khartoum': 'ar', 'Africa/Tripoli': 'ar',
  'Africa/Tunis': 'ar', 'Africa/Algiers': 'ar', 'Africa/Casablanca': 'ar', 'Africa/El_Aaiun': 'ar',
  'Asia/Riyadh': 'ar', 'Asia/Dubai': 'ar', 'Asia/Qatar': 'ar', 'Asia/Kuwait': 'ar',
  'Asia/Bahrain': 'ar', 'Asia/Muscat': 'ar', 'Asia/Amman': 'ar', 'Asia/Beirut': 'ar',
  'Asia/Damascus': 'ar', 'Asia/Baghdad': 'ar', 'Asia/Aden': 'ar', 'Asia/Gaza': 'ar',
  'Asia/Hebron': 'ar', 'Africa/Mogadishu': 'ar', 'Africa/Nouakchott': 'ar',
  // English is the common language: United Kingdom, Ireland, United States, Canada,
  // Australia, New Zealand, Singapore, South Africa, Nigeria, Kenya, India, the Gulf
  // states where English is the working language, and the rest of the world by default.
  'Europe/London': 'en', 'Europe/Dublin': 'en', 'Europe/Isle_of_Man': 'en', 'Europe/Jersey': 'en',
  'Europe/Guernsey': 'en', 'Europe/Gibraltar': 'en', 'America/New_York': 'en', 'America/Chicago': 'en',
  'America/Denver': 'en', 'America/Los_Angeles': 'en', 'America/Phoenix': 'en', 'America/Anchorage': 'en',
  'Pacific/Honolulu': 'en', 'America/Toronto': 'en', 'America/Vancouver': 'en', 'America/Edmonton': 'en',
  'America/Winnipeg': 'en', 'America/Halifax': 'en', 'Australia/Sydney': 'en', 'Australia/Melbourne': 'en',
  'Australia/Brisbane': 'en', 'Australia/Perth': 'en', 'Australia/Adelaide': 'en', 'Pacific/Auckland': 'en',
  'Asia/Singapore': 'en', 'Africa/Johannesburg': 'en', 'Africa/Lagos': 'en', 'Africa/Nairobi': 'en',
  'Asia/Kolkata': 'en', 'Asia/Karachi': 'en', 'Asia/Dhaka': 'en', 'Asia/Manila': 'en',
  'Asia/Kuala_Lumpur': 'en', 'Asia/Hong_Kong': 'en',
}

const deviceLang = (): Lang | null => {
  try {
    for (const tag of navigator.languages ?? [navigator.language]) {
      const base = String(tag).toLowerCase().split('-')[0]
      if (base === 'ar' || base === 'de' || base === 'en') return base as Lang
    }
  } catch {
    /* no navigator */
  }
  return null
}

/** The language this visit should open in. Runs in the browser only. */
export function detectLang(): Lang {
  const painted = firstPaintLang()
  if (painted) return painted
  try {
    const stored = localStorage.getItem(LANG_KEY)
    if (isLang(stored)) return stored
  } catch {
    /* private mode */
  }
  try {
    const m = document.cookie.match(/(?:^|;\s*)nw-lang=([a-z]{2})/)
    if (m && isLang(m[1])) return m[1]
  } catch {
    /* no cookies */
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (tz && TZ_LANG[tz]) return TZ_LANG[tz]
  } catch {
    /* no Intl */
  }
  return deviceLang() ?? 'en'
}

/** Most common language of a country, limited to the languages the site ships.
 *  The UAE opens in English on purpose, as on Menschen. */
const ARABIC_COUNTRY = new Set(['EG', 'SA', 'IQ', 'JO', 'KW', 'LB', 'LY', 'MA', 'DZ', 'TN', 'SD', 'SY', 'YE', 'OM', 'QA', 'BH', 'PS', 'MR'])
const GERMAN_COUNTRY = new Set(['DE', 'AT', 'LI', 'CH'])

export function languageForCountry(country: string): Lang {
  const c = country.trim().toUpperCase()
  return ARABIC_COUNTRY.has(c) ? 'ar' : GERMAN_COUNTRY.has(c) ? 'de' : 'en'
}

/** True when the visitor has picked a language themselves. That choice always wins. */
export function hasSavedLang(): boolean {
  try {
    const stored = localStorage.getItem(LANG_KEY)
    if (isLang(stored)) return true
  } catch { /* private mode */ }
  try {
    return /(?:^|;\s*)nw-lang=([a-z]{2})/.test(document.cookie)
  } catch { return false }
}

/** A visitor who has never chosen follows the country they are in, not the device
 *  clock: the time zone is wrong behind a VPN and right only by luck when the phone
 *  was bought elsewhere. The country comes from the edge (/api/geo). The result is
 *  applied, never saved, so it follows the visitor instead of sticking to the device. */
export async function applyGeoDefault(apply: (l: Lang) => void): Promise<void> {
  if (hasSavedLang()) return
  try {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), 4000)
    const r = await fetch('/api/geo', { signal: ctl.signal, cache: 'no-store' })
    clearTimeout(timer)
    const body = (await r.json()) as { country?: string }
    if (!body?.country) return
    if (hasSavedLang()) return // a pick made while the request was in flight wins
    apply(languageForCountry(body.country))
  } catch { /* offline, or no endpoint: keep what detectLang chose */ }
}

// The resolved interface language is remembered for the life of the page. Without this
// a page turn rebuilt the reader with the default language and painted English labels
// for a frame before the stored choice was read (reviewer, 2026-12-06).
let langCache: Lang | null = null

export function rememberLang(l: Lang) { langCache = l }

export function cachedLang(): Lang | null { return langCache }

/** The language the page already settled before its first paint. The head script below
 *  reads the same sources in the same order as detectLang(), so what it wrote on <html>
 *  is what this visit is showing; reading it first keeps the chrome from painting
 *  German and flipping a second later (reviewer, 2026-12-06). */
export function firstPaintLang(): Lang | null {
  try {
    const v = document.documentElement.getAttribute('data-nw-lang')
    if (isLang(v)) return v
  } catch {
    /* no document: the server pass */
  }
  return null
}

/** The decision above as a string of JavaScript, for the head of a static page.
 *
 *  The site is a static export, so the server cannot read the visitor's cookie: the
 *  HTML leaves the build with one language. The script settles the real one before the
 *  first paint, with no request and without waiting for the bundle, and writes it on
 *  <html> so the document's lang is right for the whole visit. It is generated from
 *  this module's own table, so the script and detectLang() cannot drift apart. */
export function firstPaintScript(): string {
  const langs = JSON.stringify(LANGS)
  const tz = JSON.stringify(TZ_LANG)
  const key = JSON.stringify(LANG_KEY)
  return (
    '(function(){try{var d=document.documentElement,L=' + langs + ',TZ=' + tz + ',l=null;' +
    'try{var s=localStorage.getItem(' + key + ');if(s&&L.indexOf(s)>=0)l=s}catch(e){}' +
    'if(!l){try{var m=document.cookie.match(/(?:^|;\\s*)nw-lang=([a-z]{2})/);if(m&&L.indexOf(m[1])>=0)l=m[1]}catch(e){}}' +
    'if(!l){try{var z=Intl.DateTimeFormat().resolvedOptions().timeZone;if(z&&TZ[z])l=TZ[z]}catch(e){}}' +
    'if(!l){try{var a=navigator.languages||[navigator.language];for(var i=0;i<a.length;i++){var b=String(a[i]).toLowerCase().split("-")[0];if(L.indexOf(b)>=0){l=b;break}}}catch(e){}}' +
    'if(!l)l="en";' +
    'd.setAttribute("data-nw-lang",l);d.lang=l;' +
    '}catch(e){}})()'
  )
}
