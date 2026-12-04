'use client'

// The account part of the reader's profile panel: the learner's identity, the
// sign-in form when nobody is signed in, the points the leaderboard counts,
// and the top ten. The panel itself (settings, language, the sidebar rows)
// stays in ScanReader.

import { useEffect, useState } from 'react'
import * as api from '@/lib/auth/api'
import { tr, type Lang } from '@/lib/i18n'
import { startProgressSync } from '@/lib/auth/progress-sync'

type Mode = 'login' | 'register'

// The last profile the API returned, so a returning learner sees their own name,
// email and points on the first frame instead of a spinner while /auth/me answers.
const PROFILE_CACHE = 'nw-profile'
function cachedUser(): api.ApiUser | null {
  try {
    const raw = localStorage.getItem(PROFILE_CACHE)
    return raw ? (JSON.parse(raw) as api.ApiUser) : null
  } catch {
    return null
  }
}
function rememberUser(u: api.ApiUser | null) {
  try {
    if (u) localStorage.setItem(PROFILE_CACHE, JSON.stringify(u))
    else localStorage.removeItem(PROFILE_CACHE)
  } catch {
    /* private mode */
  }
}

export default function ProfileAccount({ onSignedIn, lang = 'ar' }: { onSignedIn?: () => void; lang?: Lang }) {
  const t = (k: Parameters<typeof tr>[1]) => tr(lang, k)
  const [user, setUser] = useState<api.ApiUser | null>(() =>
    typeof window !== 'undefined' && api.getToken() ? cachedUser() : null,
  )
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [board, setBoard] = useState<{ top: api.LeaderboardRow[]; me: { rank: number; points: number } | null }>({ top: [], me: null })
  // the Google button appears only when the backend has its OAuth secrets
  const [google, setGoogle] = useState(false)

  useEffect(() => {
    if (api.getToken()) return
    let live = true
    api.getAuthConfig().then((c) => { if (live) setGoogle(c.google) }).catch(() => {})
    return () => { live = false }
  }, [])

  // Signed out the panel needs no request at all: the form renders on the first frame.
  // Signed in, the cached profile shows at once and the live one replaces it when it lands.
  useEffect(() => {
    if (!api.getToken()) return
    let live = true
    ;(async () => {
      try {
        const d = await api.me()
        if (!live) return
        setUser(d.user)
        rememberUser(d.user)
      } catch {
        if (live) {
          setUser(null)
          rememberUser(null)
        }
      }
      try {
        const b = await api.getLeaderboard()
        if (live) setBoard(b)
      } catch {
        /* board stays empty */
      }
    })()
    return () => {
      live = false
    }
  }, [])

  const afterAuth = async (u: api.ApiUser) => {
    setUser(u)
    rememberUser(u)
    try {
      await startProgressSync()
    } catch {
      /* sync retries on the next write */
    }
    try {
      setBoard(await api.getLeaderboard())
    } catch {
      /* board stays as it was */
    }
    onSignedIn?.()
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'register') {
        if (name.trim().length < 2) throw new Error('name')
        if (password.length < 8) throw new Error('password')
        await afterAuth(await api.register(name.trim(), email.trim(), password))
      } else {
        await afterAuth(await api.login(email.trim(), password))
      }
      setPassword('')
    } catch (err) {
      const code = err instanceof Error ? err.message : 'error'
      setError(
        code === 'email_taken'
          ? t('accErrTaken')
          : code === 'invalid_credentials'
            ? t('accErrCreds')
            : code === 'name'
              ? t('accErrName')
              : code === 'password'
                ? t('accErrPassword')
                : t('accErrGeneric'),
      )
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    await api.logout()
    setUser(null)
    rememberUser(null)
    try {
      setBoard(await api.getLeaderboard())
    } catch {
      /* ignore */
    }
  }

  if (!user) {
    return (
      <form onSubmit={submit} className="mb-3">
        {google && (
          <>
            <button
              type="button"
              onClick={() => { window.location.href = api.googleLoginUrl() }}
              className="mb-2 flex w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 py-2 text-[14px] font-medium text-neutral-800"
            >
              <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.2 17.6 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 7l7.1 5.5c4.2-3.9 6.6-9.6 6.6-16.9z" />
                <path fill="#FBBC05" d="M10.4 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.8-6.1z" />
                <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.9l-7.1-5.5c-2 1.3-4.6 2.1-7.8 2.1-6.4 0-11.7-3.7-13.6-8.8l-7.8 6.1C6.5 42.6 14.6 48 24 48z" />
              </svg>
              {t('accGoogle')}
            </button>
            <div className="mb-2 flex items-center gap-2 text-[11px] text-neutral-400">
              <span className="h-px flex-1 bg-neutral-200" />
              {t('accOr')}
              <span className="h-px flex-1 bg-neutral-200" />
            </div>
          </>
        )}
        <div className="mb-2 flex gap-1 rounded-xl bg-neutral-100 p-1 text-[13px]">
          {(['login', 'register'] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m)
                setError(null)
              }}
              className={`flex-1 rounded-lg py-1.5 font-medium ${mode === m ? 'bg-white shadow-sm' : 'text-neutral-500'}`}
            >
              {m === 'login' ? t('accSignIn') : t('accSignUp')}
            </button>
          ))}
        </div>

        {mode === 'register' && (
          <label className="mb-2 block">
            <span className="mb-1 block text-[12px] text-neutral-600">{t('accName')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-[14px] outline-none focus:border-neutral-900" />
          </label>
        )}

        <label className="mb-2 block">
          <span className="mb-1 block text-[12px] text-neutral-600">{t('accEmail')}</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" dir="ltr" className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-[14px] outline-none focus:border-neutral-900" />
        </label>

        <label className="mb-1 block">
          <span className="mb-1 block text-[12px] text-neutral-600">{t('accPassword')}</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            dir="ltr"
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-[14px] outline-none focus:border-neutral-900"
          />
        </label>

        {error && <p className="mt-2 text-[12px] text-red-600">{error}</p>}

        <button type="submit" disabled={busy} className="mt-2 w-full rounded-xl bg-neutral-900 py-2 text-[14px] font-medium text-white disabled:opacity-50">
          {busy ? '…' : mode === 'login' ? t('accSubmitIn') : t('accSubmitUp')}
        </button>

        <p className="mt-2 text-[11px] leading-4 text-neutral-500">{t('accNote')}</p>
      </form>
    )
  }

  const initial = (user.name || '?').trim().charAt(0).toUpperCase()

  return (
    <div className="mb-3">
      <div className="flex flex-col items-center">
        {user.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatar} alt="" className="h-14 w-14 rounded-full object-cover" />
        ) : (
          <span className="grid h-14 w-14 place-items-center rounded-full bg-neutral-100 text-[18px] font-bold text-neutral-500">{initial}</span>
        )}
        <span className="mt-2 text-[15px] font-semibold text-neutral-800">{user.name}</span>
        <span className="text-[12px] text-neutral-500" dir="ltr">{user.email}</span>
        <span className="mt-1 flex items-center gap-1 text-[12px] text-neutral-500">
          {t('accSynced')} <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-neutral-50 p-2">
          <p className="text-lg font-semibold tabular-nums">{board.me?.points ?? 0}</p>
          <p className="text-[11px] text-neutral-500">{t('accPoints')}</p>
        </div>
        <div className="rounded-xl bg-neutral-50 p-2">
          <p className="text-lg font-semibold tabular-nums">{board.me ? board.me.rank : '—'}</p>
          <p className="text-[11px] text-neutral-500">{t('accRank')}</p>
        </div>
      </div>

      <button type="button" onClick={signOut} className="mt-2 w-full rounded-xl border border-neutral-300 py-1.5 text-[13px] font-medium text-neutral-700">
        {t('accSignOut')}
      </button>

      <div className="mt-3 border-t border-neutral-200 pt-2">
        <div className="mb-1 text-[12px] font-semibold text-neutral-400">{t('accTop10')}</div>
        {board.top.length === 0 ? (
          <p className="text-[12px] text-neutral-500">{t('accBoardEmpty')}</p>
        ) : (
          <ol className="divide-y divide-neutral-100">
            {board.top.map((r) => (
              <li key={`${r.rank}-${r.name}`} className="flex items-center gap-2 py-1">
                <span className="w-5 text-[12px] tabular-nums text-neutral-400">{r.rank}</span>
                {r.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.avatar} alt="" className="h-6 w-6 rounded-full object-cover" />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-neutral-100 text-[10px] font-semibold text-neutral-600">
                    {r.name.trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate text-[12px]">{r.name}</span>
                <span className="text-[12px] tabular-nums text-neutral-500">{r.points}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}
