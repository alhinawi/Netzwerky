'use client'

/** Registers the service worker and keeps the device on the current build:
 *  when a deploy is waiting, a small bar offers the refresh instead of leaving
 *  the reader on a stale copy. It also offers the install prompt when Chrome
 *  makes one available, and the Home-Screen hint on iOS. */

import { useEffect, useRef, useState } from 'react'
import { tr } from '@/lib/i18n'
import { useStoredLang } from '@/lib/use-lang'

export default function PwaManager() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const reloading = useRef(false)
  const lang = useStoredLang()

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return

    let registration: ServiceWorkerRegistration | null = null
    let checkTimer: ReturnType<typeof setInterval> | null = null

    const show = (worker: ServiceWorker | null) => {
      if (worker && navigator.serviceWorker.controller) setWaiting(worker)
    }

    const onControllerChange = () => {
      if (reloading.current) window.location.reload()
    }

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        registration = reg
        show(reg.waiting)
        reg.addEventListener('updatefound', () => {
          const fresh = reg.installing
          if (!fresh) return
          fresh.addEventListener('statechange', () => {
            if (fresh.state === 'installed') show(reg.waiting)
          })
        })
        // a phone that stays open for days still gets the new build
        checkTimer = setInterval(() => {
          void reg.update().catch(() => {})
        }, 30 * 60 * 1000)
      })
      .catch(() => {})

    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !registration) return
      void registration.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisible)
      if (checkTimer) clearInterval(checkTimer)
    }
  }, [])

  if (!waiting || dismissed) return null

  const apply = () => {
    reloading.current = true
    waiting.postMessage({ type: 'SKIP_WAITING' })
    // the new worker claims the page; if controllerchange is slow, reload anyway
    setTimeout(() => {
      if (reloading.current) window.location.reload()
    }, 2500)
  }

  return (
    <div className="fixed inset-x-2 top-2 z-50 mx-auto flex max-w-md items-center gap-2 rounded-xl border border-neutral-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
      <span className="min-w-0 flex-1 text-[13px] font-medium text-neutral-800">{tr(lang, 'updateReady')}</span>
      <button type="button" onClick={apply} className="shrink-0 rounded-md bg-nw px-3 py-1.5 text-[12.5px] font-semibold text-white">
        {tr(lang, 'updateNow')}
      </button>
      <button type="button" onClick={() => setDismissed(true)} className="shrink-0 rounded-md border border-neutral-300 px-2.5 py-1.5 text-[12.5px] text-neutral-600">
        {tr(lang, 'updateLater')}
      </button>
    </div>
  )
}

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

/** The install affordance: Chrome's own prompt where it exists, the Share-sheet
 *  hint on iOS. Hidden once the app runs from the home screen. */
export function InstallApp({ className = '' }: { className?: string }) {
  const [prompt, setPrompt] = useState<PromptEvent | null>(null)
  const [ios, setIos] = useState(false)
  const [installed, setInstalled] = useState(true)
  const lang = useStoredLang()

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    setInstalled(standalone)
    const ua = navigator.userAgent
    setIos(/iPad|iPhone|iPod/.test(ua) && !standalone)

    const onPrompt = (event: Event) => {
      event.preventDefault()
      setPrompt(event as PromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (installed) return null
  if (!prompt && !ios) return null

  const install = async () => {
    if (!prompt) return
    await prompt.prompt()
    const choice = await prompt.userChoice
    if (choice.outcome === 'accepted') setInstalled(true)
    setPrompt(null)
  }

  return (
    <button
      type="button"
      onClick={install}
      className={`flex items-center gap-2 rounded-lg border border-nw/30 bg-nw/5 px-3 py-2 text-left text-[12.5px] text-neutral-700 ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-nw" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 4v10m0 0l-3.5-3.5M12 14l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5 17.5v1A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5v-1" strokeLinecap="round" />
      </svg>
      <span className="min-w-0">
        <span className="block font-semibold">{prompt ? tr(lang, 'installApp') : tr(lang, 'installIos')}</span>
        <span className="block text-[11px] text-neutral-500">{tr(lang, 'installHint')}</span>
      </span>
    </button>
  )
}
