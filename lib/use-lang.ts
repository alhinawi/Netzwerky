'use client'

import { useEffect, useState } from 'react'
import type { Lang } from './i18n'

/** The interface language the reader last chose, for client widgets that live
 *  outside the reader (offline buttons, install hint). */
export function useStoredLang(fallback: Lang = 'de'): Lang {
  const [lang, setLang] = useState<Lang>(fallback)
  useEffect(() => {
    try {
      const stored = localStorage.getItem('nw-lang')
      if (stored === 'de' || stored === 'en' || stored === 'ar') setLang(stored)
    } catch {
      /* private mode: the fallback stays */
    }
  }, [])
  return lang
}
