'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowIcon, CloseIcon } from '@/components/ui/player-icons'
import { trackGoal, GOALS } from '@/lib/analytics'
import { markSubscribed } from '@/lib/subscription'
import { dismissSignup } from '@/hooks/use-fourth-video-prompt'

const EASE = [0.23, 1, 0.32, 1] as const
// Let the video start before the timeline grows its extra chapter, then let
// the chapter land before the card asks anything.
const GROW_DELAY_MS = 1200
const CARD_DELAY_S = 0.55
const GHOST_WIDTH = '9%'
// How long the confirmation stays before the chapter folds away.
const SUCCESS_LINGER_MS = 2600

interface SignupChapterProps {
  /** Mirrors the timeline's idle state: thin bar, no label. */
  compact: boolean
  onClose: () => void
}

// The fourth-video newsletter ask, told in the player's own language: a
// dashed extra chapter grows onto the end of the timeline, with a small glass
// card above it. Rendered as the last flex child of the chapter row; the card
// is absolutely placed against that row.
export function SignupChapter({ compact, onClose }: SignupChapterProps) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')

  useEffect(() => {
    const id = window.setTimeout(() => setOpen(true), GROW_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    if (status !== 'success') return
    const id = window.setTimeout(() => setOpen(false), SUCCESS_LINGER_MS)
    return () => window.clearTimeout(id)
  }, [status])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setStatus('error')
      return
    }
    setStatus('loading')
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      })
      if (!res.ok) throw new Error()
      setStatus('success')
      markSubscribed()
      trackGoal(GOALS.newsletterSignup, { location: 'player_chapter' })
    } catch {
      setStatus('error')
    }
  }

  const handleDismiss = () => {
    dismissSignup()
    setOpen(false)
  }

  return (
    <AnimatePresence onExitComplete={onClose}>
      {open && (
        <motion.div
          key="signup-chapter"
          className="relative shrink-0"
          initial={{ width: 0, marginLeft: -6, opacity: 0 }}
          animate={{ width: GHOST_WIDTH, marginLeft: 0, opacity: 1 }}
          exit={{ width: 0, marginLeft: -6, opacity: 0 }}
          transition={{ duration: 0.9, ease: EASE }}
          // Not a seekable chapter: keep the row's mousedown from seeking.
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div
            className={`w-full border border-dashed border-white/50 transition-all duration-300 ease-out ${
              compact ? 'h-1.5 rounded-[3px]' : 'h-10 rounded-xl'
            }`}
          />

          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, transition: { duration: 0.2 } }}
            transition={{ delay: CARD_DELAY_S, duration: 0.6, ease: EASE }}
            style={{ transformOrigin: '90% 100%' }}
            className="absolute right-0 bottom-[calc(100%+14px)] w-[300px] rounded-2xl border border-white/[0.14] bg-neutral-900/70 p-4 shadow-2xl backdrop-blur-2xl backdrop-saturate-150 cursor-default"
          >
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss"
              className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/10 hover:text-white"
            >
              <CloseIcon className="h-3 w-3" />
            </button>

            {status === 'success' ? (
              <motion.p
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: EASE }}
                className="pr-6 text-sm font-medium text-white"
              >
                You&rsquo;re in. New launches land in your inbox.
              </motion.p>
            ) : (
              <>
                <p className="mb-3 pr-6 text-sm font-medium leading-snug tracking-tight text-white">
                  Four launches deep. The next ones come to you.
                </p>
                <form
                  noValidate
                  onSubmit={handleSubmit}
                  className="flex h-9 items-center gap-2 rounded-full bg-white/[0.07] pl-3.5 pr-[3px]"
                >
                  <input
                    type="email"
                    aria-label="Email address"
                    autoComplete="email"
                    placeholder="you@email.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (status === 'error') setStatus('idle')
                    }}
                    onKeyDown={(e) => {
                      // Keep keys in the field: arrows would switch videos,
                      // Escape would close the modal (first Escape just blurs).
                      e.stopPropagation()
                      if (e.key === 'Escape') e.currentTarget.blur()
                    }}
                    disabled={status === 'loading'}
                    className="h-full min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-white/30 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={status === 'loading'}
                    aria-label="Subscribe"
                    className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105"
                  >
                    {status === 'loading' ? (
                      <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black/30 border-t-black" />
                    ) : (
                      <ArrowIcon className="h-3.5 w-3.5" />
                    )}
                  </button>
                </form>
                {status === 'error' && (
                  <p className="mt-2 text-[11px] text-red-300/90">That email didn&rsquo;t work. Try another?</p>
                )}
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
