'use client'

import { tr, type Key } from '@/lib/i18n'
import { useGeoLang } from '@/lib/use-geo-lang'

/** One interface string in the visitor's language, for a page that renders on the
 *  server: the page's structure stays on the server, only the wording is resolved in
 *  the browser. */
export default function T({ k, p }: { k: Key; p?: Record<string, string | number> }) {
  const lang = useGeoLang()
  return <>{lang ? tr(lang, k, p) : ''}</>
}
