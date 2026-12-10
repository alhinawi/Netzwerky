'use client'

import { useEffect, useState } from 'react'
import { getAuthConfig, getToken, googleLoginUrl } from '@/lib/auth/api'
import { FREE_DAYS, isInstalled, noteVisitDay, visitDays } from '@/lib/visitDays'
import { useStoredLang } from '@/lib/use-lang'
import { tr } from '@/lib/i18n'

/** After three days of reading, the reader signs in with Google once.
 *
 *  Three rules keep this from ever locking a class out:
 *  - the installed app and the offline builds are exempt (isInstalled);
 *  - the gate only stands while the device is online: offline the book opens and one
 *    line asks for the sign-in, so a centre with no internet keeps reading;
 *  - a device with a stored account is never gated, and that token already lives in
 *    localStorage, so signed-in reading keeps working offline. */
export default function SignInGate() {
  const lang = useStoredLang()
  const [state, setState] = useState<'idle' | 'off' | 'gate' | 'notice'>('idle')

  useEffect(() => {
    if (isInstalled()) {
      setState('off')
      return
    }
    noteVisitDay()
    const signedIn = Boolean(getToken())
    const decide = () => {
      if (signedIn || visitDays() <= FREE_DAYS) {
        setState('off')
        return
      }
      setState(navigator.onLine ? 'gate' : 'notice')
    }
    decide()
    window.addEventListener('online', decide)
    window.addEventListener('offline', decide)
    // a backend without the OAuth secrets cannot sign anyone in: never show a dead button
    getAuthConfig()
      .then((c) => { if (!c.google) setState('off') })
      .catch(() => {})
    return () => {
      window.removeEventListener('online', decide)
      window.removeEventListener('offline', decide)
    }
  }, [])

  if (state === 'idle' || state === 'off') return null

  if (state === 'notice') {
    return (
      <div role="status" className="fixed inset-x-0 bottom-0 z-[95] bg-[#3f4438] px-4 py-2 text-center text-[12.5px] leading-snug text-white">
        {tr(lang, 'gateOffline')}
      </div>
    )
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={tr(lang, 'gateTitle')} className="fixed inset-0 z-[95] flex items-center justify-center bg-[#f3f5ef]/97 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 text-center shadow-xl">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-nw/10 text-[22px] font-black text-nw">3</div>
        <p className="text-[16px] font-bold leading-snug text-neutral-900">{tr(lang, 'gateTitle')}</p>
        <p className="ar mt-1 text-[13.5px] leading-relaxed text-neutral-600">{tr(lang, 'gateBody')}</p>
        <button
          type="button"
          onClick={() => { window.location.href = googleLoginUrl() }}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-nw px-4 py-3 text-[15px] font-semibold text-white"
        >
          {tr(lang, 'accGoogle')}
        </button>
        <p className="mt-3 text-[11.5px] leading-snug text-neutral-400">{tr(lang, 'gateOffline')}</p>
      </div>
    </div>
  )
}
