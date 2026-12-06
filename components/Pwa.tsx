'use client'

/** Registers the service worker and keeps the device on the current build without
 *  ever asking: the worker skips waiting as soon as its shell is installed, so a
 *  deploy takes control on its own, and the page reloads onto the same URL with its
 *  hash the moment that happens. No bar, no button, nothing to dismiss.
 *
 *  The reload is not optional: the worker drops the old shell when it activates, so a
 *  page left running on the old build would ask for JS chunks this deploy no longer
 *  has. A track that is playing holds the reload off until it ends. */

import { useEffect, useState } from 'react'
import { tr } from '@/lib/i18n'
import { useStoredLang } from '@/lib/use-lang'

const TICK_MS = 2000
const RELOAD_KEY = 'nw-sw-reload'
const RELOAD_GUARD_MS = 5000

export default function PwaManager() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return

    let checkTimer: ReturnType<typeof setInterval> | null = null
    let tickTimer: ReturnType<typeof setInterval> | null = null
    let wantReload = false
    let reloading = false
    // the worker that answered this load is not a build to move away from
    let controlled = !!navigator.serviceWorker.controller

    const audioPlaying = () => {
      for (const track of Array.from(document.querySelectorAll('audio'))) {
        if (!track.paused && !track.ended) return true
      }
      return false
    }

    const reload = () => {
      if (reloading) return
      reloading = true
      try {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
      } catch (e) {
        /* a blocked sessionStorage only costs the loop guard */
      }
      // reload, not a navigation to the same address: a replace() onto the URL the page
      // already sits on is a same-document no-op and leaves the old build running.
      // reload() keeps the hash, so the reader lands back on the same page and line.
      window.location.reload()
    }

    const onControllerChange = () => {
      if (!controlled) {
        controlled = true
        return
      }
      // a reload of ours has just landed: the worker it brought is the one in charge
      let at = 0
      try {
        at = Number(sessionStorage.getItem(RELOAD_KEY) || 0)
      } catch (e) {
        at = 0
      }
      if (at && Date.now() - at < RELOAD_GUARD_MS) return
      wantReload = true
      if (!audioPlaying()) reload()
    }

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    let registration: ServiceWorkerRegistration | null = null
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        registration = reg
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
    tickTimer = setInterval(() => {
      if (wantReload && !audioPlaying()) reload()
    }, TICK_MS)

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisible)
      if (checkTimer) clearInterval(checkTimer)
      if (tickTimer) clearInterval(tickTimer)
    }
  }, [])

  return null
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
