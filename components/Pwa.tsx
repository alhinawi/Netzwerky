'use client'

/** Registers the service worker and keeps the device on the current build without
 *  ever asking: when a deploy is waiting, the page takes it at a quiet moment, as
 *  soon as the reader has not touched it for a few seconds or the moment he comes
 *  back to the app, and reloads onto the same URL with its hash. No bar, no
 *  button, nothing to dismiss.
 *
 *  The reload is not optional: the worker drops the old shell when it activates,
 *  so a page left running on the old build would ask for JS chunks this deploy no
 *  longer has. A track that is playing holds the reload off. */

import { useEffect, useState } from 'react'
import { tr } from '@/lib/i18n'
import { useStoredLang } from '@/lib/use-lang'

const QUIET_MS = 15000
const TICK_MS = 2000

export default function PwaManager() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return

    let registration: ServiceWorkerRegistration | null = null
    let checkTimer: ReturnType<typeof setInterval> | null = null
    let quietTimer: ReturnType<typeof setInterval> | null = null
    let reloading = false
    let quietSince = Date.now()
    let pending: ServiceWorker | null = null

    const noteTouch = () => {
      quietSince = Date.now()
    }

    const audioPlaying = () => {
      for (const track of Array.from(document.querySelectorAll('audio'))) {
        if (!track.paused && !track.ended) return true
      }
      return false
    }

    const take = () => {
      if (!pending || reloading) return
      reloading = true
      pending.postMessage({ type: 'SKIP_WAITING' })
      // the new worker claims the page; if that is slow, reload anyway
      setTimeout(() => {
        if (reloading) window.location.reload()
      }, 2500)
    }

    const maybeTake = () => {
      if (!pending || reloading) return
      if (document.visibilityState !== 'visible') return
      if (audioPlaying()) return
      if (Date.now() - quietSince < QUIET_MS) return
      take()
    }

    const onControllerChange = () => {
      if (reloading) window.location.reload()
    }

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        registration = reg
        const watch = (worker: ServiceWorker | null) => {
          // only a worker replacing one already in charge is an update
          if (worker && navigator.serviceWorker.controller) pending = worker
        }
        watch(reg.waiting)
        reg.addEventListener('updatefound', () => {
          const fresh = reg.installing
          if (!fresh) return
          fresh.addEventListener('statechange', () => {
            if (fresh.state === 'installed') watch(reg.waiting)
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
      // he has just come back to the app: take the new build now, not later mid-read
      quietSince = 0
      void registration.update().catch(() => {})
      maybeTake()
    }

    const touches = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const
    for (const name of touches) window.addEventListener(name, noteTouch, { passive: true })
    document.addEventListener('visibilitychange', onVisible)
    quietTimer = setInterval(maybeTake, TICK_MS)

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisible)
      for (const name of touches) window.removeEventListener(name, noteTouch)
      if (checkTimer) clearInterval(checkTimer)
      if (quietTimer) clearInterval(quietTimer)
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
