import type { LeaderboardRow } from './auth/api'

// Presentation-only launch content for the board: fictional Egyptian learners
// with AI-generated portraits (never photos of real people). Nothing here is
// ever written into an account or into progress, and the list is fixed, so the
// board looks the same on every device and every refresh.
//
// A starter disappears one for one as real learners appear on the board, taken
// from the bottom of the list, so a fake never vanishes from the middle and the
// order never reshuffles. Turn the starters off without touching learner data.
export const STARTERS_ENABLED = true

type Starter = { name: string; points: number; avatar: string }

// Scores sit below the pinned owner (120) and fall away down the list; the
// names and photos are Netzwerky's own, not Menschen's.
export const STARTERS: Starter[] = [
  { name: 'Youssef Adel', points: 96, avatar: '/leaderboard/avatar-1.webp' },
  { name: 'Mariam Khaled', points: 88, avatar: '/leaderboard/avatar-2.webp' },
  { name: 'Omar Sherif', points: 79, avatar: '/leaderboard/avatar-3.webp' },
  { name: 'Nourhan Samir', points: 71, avatar: '/leaderboard/avatar-4.webp' },
  { name: 'Karim Hany', points: 63, avatar: '/leaderboard/avatar-5.webp' },
  { name: 'Salma Tarek', points: 54, avatar: '/leaderboard/avatar-6.webp' },
  { name: 'Mahmoud Ezzat', points: 46, avatar: '/leaderboard/avatar-7.webp' },
  { name: 'Aya Fathy', points: 37, avatar: '/leaderboard/avatar-8.webp' },
  { name: 'Hassan Nabil', points: 25, avatar: '/leaderboard/avatar-9.webp' },
]

export const BOARD_SIZE = 10

export type DisplayRow = LeaderboardRow & {
  avatar: string | null
  own: boolean
  pinned: boolean
  /** the learner's own row when it falls outside the visible ten */
  outside?: boolean
}

type Candidate = DisplayRow & { source: number }

// Real rows keep their server order (pinned owner first, then score, then id).
// The starters fill the free slots below them. The signed-in learner's row is
// added when the API could not place them in the top slice, so they always see
// where they stand instead of an empty "you" gap.
export function leaderboardRows(
  top: LeaderboardRow[],
  me: { rank: number; points: number } | null,
  own: { name: string; avatar?: string | null } | null,
  enabled = STARTERS_ENABLED,
): DisplayRow[] {
  const rows: Candidate[] = top.map((r, i) => ({
    ...r,
    avatar: r.avatar ?? null,
    // the API strips account ids from the public board, so the learner's own row is the one whose
    // rank and points match their own `me` (rank is unique per payload); two learners who share a
    // display name no longer both read as "You"
    own: !!own && !!me && r.rank === me.rank && r.points === me.points,
    pinned: !!r.pinned,
    source: i,
  }))
  const ownOnBoard = rows.some((r) => r.own)
  if (own && me && !ownOnBoard) {
    rows.push({
      rank: 0,
      name: own.name,
      points: me.points,
      avatar: own.avatar ?? null,
      own: true,
      pinned: false,
      source: 1000,
    })
  }
  const starters: Candidate[] = STARTERS.slice(0, enabled ? Math.max(0, BOARD_SIZE - top.length) : 0).map((s, i) => ({
    rank: 0,
    name: s.name,
    points: s.points,
    avatar: s.avatar,
    own: false,
    pinned: false,
    source: 2000 + i,
  }))
  const all = [...rows, ...starters].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.points - a.points || a.source - b.source,
  )
  const row = (r: Candidate, rank: number, outside = false): DisplayRow => ({
    rank,
    name: r.name,
    points: r.points,
    avatar: r.avatar,
    own: r.own,
    pinned: r.pinned,
    ...(outside ? { outside } : {}),
  })
  const visible = all.slice(0, BOARD_SIZE).map((r, i) => row(r, i + 1))
  const mine = all.findIndex((r) => r.own)
  if (mine >= BOARD_SIZE) return [...visible, row(all[mine], mine + 1, true)]
  return visible
}
