// Pages Function entry: every /api/* request is handled by the Hono app in
// backend/src — the same API Menschen runs as a Worker (auth, progress sync,
// leaderboard). Same-origin, so session cookies stay first-party.
import { handle } from 'hono/cloudflare-pages'
import app from '../../backend/src/index'

export const onRequest = handle(app)
