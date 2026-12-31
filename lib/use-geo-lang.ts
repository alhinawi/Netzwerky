'use client'

import { useEffect, useState } from 'react'
import { applyGeoDefault, detectLang, firstPaintLang } from './lang-default'
import type { Lang } from './i18n'

/** One lookup per page load, shared by every widget that asks: the cover and the
 *  library each carry several strings, and none of them should send its own request.
 *  Kept in memory for this visit only, so nothing about the country is stored. */
let country: Promise<Lang | null> | null = null

function countryLang(): Promise<Lang | null> {
  if (!country) {
    country = new Promise<Lang | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), 4500)
      void applyGeoDefault((l) => {
        clearTimeout(timer)
        resolve(l)
      })
    })
  }
  return country
}

/** The interface language of this visit, for pages outside the reader (the cover and
 *  the library). The device or a saved pick shows at once, then the visitor's country
 *  replaces it when the answer arrives. Nothing on screen waits for that answer, a
 *  failure leaves the device guess standing, and the result is applied for this visit
 *  only: the country is never written to storage or to a cookie. */
export function useGeoLang(): Lang | null {
  // null until the client knows the language: the static HTML then carries no interface
  // words at all, so the cover cannot open in German and swap to Arabic a second later.
  const [lang, setLang] = useState<Lang | null>(null)
  useEffect(() => {
    setLang(detectLang())
    let live = true
    void countryLang().then((l) => {
      if (live && l) setLang(l)
    })
    return () => {
      live = false
    }
  }, [])
  return lang
}
