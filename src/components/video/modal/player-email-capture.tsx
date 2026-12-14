'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { LiquidGlass } from '@/components/ui/liquid-glass'
import { ArrowIcon } from '@/components/ui/player-icons'
import { trackGoal, GOALS } from '@/lib/analytics'
import { hasSubscribed, markSubscribed } from '@/lib/subscription'

// Session-scoped dismissal: closing the pill hides it for the rest of the
// visit, not forever — unlike a successful signup, which hides it for good.
const DISMISSED_KEY = 'lowkey_player_capture_dismissed'

// Let people settle into watching before asking for anything. The title
// chrome fades in at ~0.15s; this arrives well after, as an afterthought.
const APPEAR_DELAY_MS = 2000
// How long the success message lingers before the pill fades away.
const SUCCESS_LINGER_MS = 2400

const OPEN_COUNT_KEY = 'lowkey_player_opens'
let fallbackCount = 0

// Count actual expansions, including arrow navigation and deep links. Keep
// this on the card so switching player layouts doesn't count another open.
export function useFourthVideoPrompt(expanded: boolean) {
  const counted = useRef(false)
  const [prominent, setProminent] = useState(false)
  useEffect(() => {
    if (!expanded) {
      counted.current = false
      setProminent(false)
      return
    }
    if (counted.current) return
    counted.current = true
    let count
    try {
      count = Number(sessionStorage.getItem(OPEN_COUNT_KEY)) + 1
      sessionStorage.setItem(OPEN_COUNT_KEY, String(count))
    } catch {
      count = ++fallbackCount
    }
    setProminent(count === 4)
  }, [expanded])
  return prominent
}

interface PlayerEmailCaptureProps {
  /** Omit top to render inline in the mobile panel. */
  top?: string
  prominent: boolean
}

export function PlayerEmailCapture({ top, prominent }: PlayerEmailCaptureProps) {
  // Decided once per open: already-subscribed browsers and this-session
  // dismissals never see the pill. Only rendered client-side (gated on the
  // mounted player), so storage is safe to read in the initializer.
  const [eligible] = useState(() => {
    if (typeof window === 'undefined' || hasSubscribed()) return false
    try {
      return sessionStorage.getItem(DISMISSED_KEY) === null
    } catch {
      return true
    }
  })
  const [shown, setShown] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [done, setDone] = useState(false)
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')

  useEffect(() => {
    if (!eligible || prominent) return
    const id = window.setTimeout(() => setShown(true), APPEAR_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [eligible, prominent])

  // After a signup, show the confirmation briefly, then bow out.
  useEffect(() => {
    if (status !== 'success') return
    const id = window.setTimeout(() => setDone(true), SUCCESS_LINGER_MS)
    return () => window.clearTimeout(id)
  }, [status])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.includes('@')) {
      setStatus('error')
      return
    }
    setStatus('loading')
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (!res.ok) throw new Error()
      setStatus('success')
      markSubscribed()
      trackGoal(GOALS.newsletterSignup, { location: 'player', variant: prominent ? 'fourth_open' : 'pill' })
    } catch {
      setStatus('error')
    }
  }

  const handleDismiss = () => {
    setDismissed(true)
    try {
      sessionStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      // Still hidden for this render; it may reappear next video.
    }
  }

  const message =
    status === 'success'
      ? "You're in — new launches land in your inbox."
      : status === 'error'
        ? "That email didn't work — try another?"
        : 'Get new launches in your inbox'

  const field = (
    <input
      type="email"
      aria-label="Email address"
      autoComplete="email"
      required
      placeholder="you@email.com"
      value={email}
      onChange={(e) => {
        setEmail(e.target.value)
        if (status === 'error') setStatus('idle')
      }}
      onKeyDown={(e) => {
        // Keep keys inside the field: left/right would flip to
        // the neighbouring video, Escape would close the modal.
        // (First Escape just blurs; a second one still closes.)
        e.stopPropagation()
        if (e.key === 'Escape') e.currentTarget.blur()
      }}
      disabled={status === 'loading'}
      className={prominent
        ? 'min-w-0 flex-1 rounded-full bg-white/10 px-3 text-base text-white placeholder:text-white/60 focus:outline-[#FEFD03] sm:w-44 sm:text-sm'
        : 'h-full w-full bg-transparent text-xs text-white placeholder:text-white/30 focus:outline-none'}
    />
  )

  if (prominent) {
    if (!eligible || dismissed || done) return null
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.2 }}
        className={top ? 'fixed inset-x-0 z-[130] flex justify-center pointer-events-none' : 'shrink-0'}
        style={{ top }}
      >
        <form
          onSubmit={handleSubmit}
          className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl bg-neutral-900 p-3 text-white ring-1 ring-white/20 sm:flex-nowrap sm:rounded-full sm:py-1 sm:pl-4 sm:pr-1"
        >
          <span role="status" className={`flex-1 text-sm font-medium sm:whitespace-nowrap sm:only:pr-3 ${status === 'error' ? 'text-red-300' : ''}`}>
            {message}
          </span>
          {status !== 'success' && (
            <>
              <div className="order-last flex h-10 w-full gap-2 sm:order-none sm:h-8 sm:w-auto">
                {field}
                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className="rounded-full bg-[#FEFD03] px-4 text-sm font-semibold text-black hover:brightness-90 disabled:opacity-70"
                >
                  {status === 'loading' ? 'Joining…' : 'Subscribe'}
                </button>
              </div>
              <button type="button" onClick={handleDismiss} aria-label="Dismiss signup"
                className="h-8 w-8 rounded-full text-xl text-white/70 hover:bg-white/10 hover:text-white">
                ×
              </button>
            </>
          )}
        </form>
      </motion.div>
    )
  }

  return (
    <AnimatePresence>
      {eligible && shown && !dismissed && !done && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 4 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="fixed left-0 right-0 z-[130] flex justify-center pointer-events-none px-4"
          style={{ top }}
        >
          <div className="group/capture flex items-center gap-1.5 pointer-events-auto">
            <LiquidGlass tint="rgba(0,0,0,0.35)">
              <form onSubmit={handleSubmit} className="flex h-9 items-center gap-3 pl-4 pr-[4px]">
                <span
                  className={`text-xs whitespace-nowrap transition-colors ${
                    status === 'error' ? 'text-red-300/90' : 'text-white/60'
                  }`}
                >
                  {message}
                </span>
                {/* Collapses away once subscribed so the pill shrinks around
                    the confirmation instead of jump-cutting. */}
                <div
                  className={`flex items-center gap-3 overflow-hidden transition-all duration-300 ${
                    status === 'success' ? 'w-0 opacity-0' : 'w-[258px] opacity-100'
                  }`}
                >
                  <span className="h-4 w-px shrink-0 bg-white/15" />
                  {field}
                  <button
                    type="submit"
                    disabled={status === 'loading'}
                    aria-label="Subscribe"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-black transition-opacity hover:opacity-90"
                    style={{
                      opacity: email ? 1 : 0,
                      pointerEvents: email ? 'auto' : 'none',
                      transition: 'opacity 150ms ease-out',
                    }}
                  >
                    {status === 'loading' ? (
                      <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black/30 border-t-black" />
                    ) : (
                      <ArrowIcon className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </form>
            </LiquidGlass>
            {status !== 'success' && (
              <button
                onClick={handleDismiss}
                aria-label="Dismiss"
                className="flex h-6 w-6 items-center justify-center rounded-full text-sm leading-none text-white/50 opacity-0 transition-opacity hover:bg-white/10 hover:text-white group-hover/capture:opacity-100 focus-visible:opacity-100"
              >
                ×
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
