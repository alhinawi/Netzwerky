'use client'

// The learner's account: email sign-in, the profile photo, the points the
// leaderboard counts, and the top ten. The API is Menschen's, running on
// /api/* in this same deployment (see backend/).

import { useEffect, useState } from 'react'
import * as api from '@/lib/auth/api'
import { startProgressSync } from '@/lib/auth/progress-sync'
import { leaderboardRows } from '@/lib/leaderboard-starters'

type Mode = 'login' | 'register'

export default function AccountPage() {
  const [user, setUser] = useState<api.ApiUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // null until the API answers: never paint a zero or an empty board as real
  const [board, setBoard] = useState<{ top: api.LeaderboardRow[]; me: { rank: number; points: number } | null } | null>(null)

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const d = await api.me()
        if (live) setUser(d.user)
      } catch {
        if (live) setUser(null)
      }
      try {
        const b = await api.getLeaderboard()
        if (live) setBoard(b)
      } catch {
        /* board stays empty */
      }
      if (live) setLoading(false)
    })()
    return () => {
      live = false
    }
  }, [])

  const afterAuth = async (u: api.ApiUser) => {
    setUser(u)
    // bring this device's answers into the account, and the account's onto it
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
          ? 'الإيميل ده متسجل قبل كده، جرّب تدخل بيه.'
          : code === 'invalid_credentials'
            ? 'الإيميل أو الباسورد مش مظبوطين.'
            : code === 'name'
              ? 'اكتب اسمك (حرفين على الأقل).'
              : code === 'password'
                ? 'الباسورد لازم 8 حروف على الأقل.'
                : 'حصلت مشكلة، جرّب تاني.',
      )
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    await api.logout()
    setUser(null)
    try {
      setBoard(await api.getLeaderboard())
    } catch {
      /* ignore */
    }
  }

  const initial = (user?.name || '?').trim().charAt(0).toUpperCase()

  return (
    <main className="mx-auto w-full max-w-md px-5 py-8 text-[15px] text-neutral-900" dir="rtl">
      <div className="mb-6 flex items-baseline justify-between">
        <h1 className="text-xl font-semibold">الحساب · Konto</h1>
        <a href="/" className="text-sm text-neutral-500 underline">
          رجوع للكتاب
        </a>
      </div>

      {loading ? (
        <p className="text-neutral-500">لحظة…</p>
      ) : user ? (
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-4">
            {user.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatar} alt="" className="h-14 w-14 rounded-full object-cover" />
            ) : (
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-neutral-900 text-xl font-semibold text-white">{initial}</span>
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold">{user.name}</p>
              <p className="truncate text-sm text-neutral-500">{user.email}</p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-neutral-50 p-3">
              {board === null ? (
                <span className="mx-auto my-1.5 block h-6 w-10 animate-pulse rounded bg-neutral-200" />
              ) : (
                <p className="text-2xl font-semibold tabular-nums">{board.me?.points ?? 0}</p>
              )}
              <p className="text-xs text-neutral-500">نقطة</p>
            </div>
            <div className="rounded-xl bg-neutral-50 p-3">
              {board === null ? (
                <span className="mx-auto my-1.5 block h-6 w-10 animate-pulse rounded bg-neutral-200" />
              ) : (
                <p className="text-2xl font-semibold tabular-nums">{board.me ? board.me.rank : '—'}</p>
              )}
              <p className="text-xs text-neutral-500">ترتيبك</p>
            </div>
          </div>

          <p className="mt-4 text-sm text-neutral-600">تقدمك بيتزامن على أي جهاز تدخل منه بنفس الحساب.</p>

          <button type="button" onClick={signOut} className="mt-5 w-full rounded-xl border border-neutral-300 py-2.5 text-sm font-medium">
            خروج
          </button>
        </section>
      ) : (
        <form onSubmit={submit} className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex gap-2 rounded-xl bg-neutral-100 p-1 text-sm">
            {(['login', 'register'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m)
                  setError(null)
                }}
                className={`flex-1 rounded-lg py-2 font-medium ${mode === m ? 'bg-white shadow-sm' : 'text-neutral-500'}`}
              >
                {m === 'login' ? 'دخول' : 'حساب جديد'}
              </button>
            ))}
          </div>

          {mode === 'register' && (
            <label className="mb-3 block">
              <span className="mb-1 block text-sm text-neutral-600">الاسم</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2.5 outline-none focus:border-neutral-900"
              />
            </label>
          )}

          <label className="mb-3 block">
            <span className="mb-1 block text-sm text-neutral-600">الإيميل</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              dir="ltr"
              className="w-full rounded-xl border border-neutral-300 px-3 py-2.5 outline-none focus:border-neutral-900"
            />
          </label>

          <label className="mb-1 block">
            <span className="mb-1 block text-sm text-neutral-600">الباسورد</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              dir="ltr"
              className="w-full rounded-xl border border-neutral-300 px-3 py-2.5 outline-none focus:border-neutral-900"
            />
          </label>

          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="mt-4 w-full rounded-xl bg-neutral-900 py-2.5 font-medium text-white disabled:opacity-50"
          >
            {busy ? '…' : mode === 'login' ? 'دخول' : 'اعمل حساب'}
          </button>

          <p className="mt-3 text-xs leading-5 text-neutral-500">
            الحساب بيحفظ إجاباتك ويخليها على كل الأجهزة، وبيظهرك في لوحة المتصدرين.
          </p>
        </form>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold text-neutral-700">أول 10 · Top 10</h2>
        {board === null ? (
          <div aria-busy="true" className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <span className="h-4 w-4 animate-pulse rounded bg-neutral-100" />
                <span className="h-8 w-8 animate-pulse rounded-full bg-neutral-100" />
                <span className="h-3.5 flex-1 animate-pulse rounded bg-neutral-100" />
              </div>
            ))}
          </div>
        ) : board.top.length === 0 ? (
          <p className="text-sm text-neutral-500">لسه محدش على اللوحة.</p>
        ) : (
          <ol className="divide-y divide-neutral-200 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            {leaderboardRows(board.top, board.me, user).map((r) => (
              <li key={`${r.rank}-${r.name}`} className={`flex items-center gap-3 px-4 py-2.5 ${r.own ? 'bg-neutral-50' : ''}`}>
                <span className="w-6 text-sm tabular-nums text-neutral-400">{r.rank}</span>
                {r.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.avatar} alt="" className="h-8 w-8 rounded-full object-cover" />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-xs font-semibold text-neutral-600">
                    {r.name.trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate text-sm">{r.name}</span>
                <span className="text-sm tabular-nums text-neutral-500">{r.points}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  )
}
