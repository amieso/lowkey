'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CloseIcon } from '@/components/ui/player-icons'
import { markSvg } from '@/lib/brand-mark'
import { dismissSignup } from '@/hooks/use-fourth-video-prompt'
import { useNewsletterSignup } from '@/hooks/use-newsletter-signup'

// Let the video get going before anything rises over the panel.
const OPEN_DELAY_MS = 3000
// The drawn check needs ~0.75s; hold a beat after it before sliding away.
const SUCCESS_LINGER_MS = 1300
// Drag past this, or flick faster than this, and the sheet closes.
const DISMISS_DISTANCE = 110
const DISMISS_VELOCITY = 0.6 // px per ms
const SPRING = { type: 'spring', damping: 32, stiffness: 340, mass: 0.9 } as const
const TILE = markSvg('tile', { id: 'signup-sheet' })

interface SignupSheetProps {
  /** Top edge of the mobile panel: the dim stops here so the video stays clear. */
  top: string
}

// The fourth-video newsletter ask on phones: a floating sheet in the Apple Pay
// style over the mobile player panel. The video keeps playing above it. The
// field carries autocomplete="email" and no autofocus, so tapping it raises
// the keyboard with the person's own address suggested above it, and signing
// up is two taps.
export function SignupSheet({ top }: SignupSheetProps) {
  const [open, setOpen] = useState(false)
  const [drag, setDrag] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [shake, setShake] = useState(0)
  const keyboardInset = useKeyboardInset()
  const inputRef = useRef<HTMLInputElement>(null)
  const gesture = useRef<{ y0: number; samples: [number, number][] } | null>(null)
  const { email, setEmail, status, submit } = useNewsletterSignup('player_sheet')

  useEffect(() => {
    const id = window.setTimeout(() => setOpen(true), OPEN_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    if (status !== 'success') return
    const id = window.setTimeout(() => setOpen(false), SUCCESS_LINGER_MS)
    return () => window.clearTimeout(id)
  }, [status])

  const close = () => {
    inputRef.current?.blur()
    if (status !== 'success') dismissSignup()
    setOpen(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    inputRef.current?.blur()
    const ok = await submit()
    if (!ok) setShake((n) => n + 1)
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('input,button')) return
    gesture.current = { y0: e.clientY, samples: [[e.timeStamp, e.clientY]] }
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current
    if (!g) return
    const raw = e.clientY - g.y0
    // Follow the finger down; resist upwards like a rubber band.
    setDrag(raw > 0 ? raw : -Math.sqrt(-raw) * 2)
    g.samples.push([e.timeStamp, e.clientY])
    if (g.samples.length > 5) g.samples.shift()
  }
  const onPointerEnd = () => {
    const g = gesture.current
    if (!g) return
    gesture.current = null
    setDragging(false)
    const [a, b] = [g.samples[0], g.samples[g.samples.length - 1]]
    const velocity = (b[1] - a[1]) / Math.max(1, b[0] - a[0])
    if (drag > DISMISS_DISTANCE || velocity > DISMISS_VELOCITY) close()
    setDrag(0)
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="dim"
            className="pointer-events-auto fixed inset-x-0 bottom-0 z-[140] bg-black/50"
            style={{ top }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            onClick={(e) => {
              e.stopPropagation()
              close()
            }}
          />
          <motion.div
            key="sheet"
            role="dialog"
            aria-label="Get new launches by email"
            className="pointer-events-auto fixed inset-x-2 z-[141] touch-none select-none rounded-[40px] bg-[#1c1c1e] px-5 pt-2 shadow-[0_-10px_60px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)]"
            style={{
              bottom: `calc(${keyboardInset}px + 8px)`,
              paddingBottom: keyboardInset > 0 ? 20 : 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
              transition: 'bottom 0.35s cubic-bezier(0.32, 0.72, 0, 1)',
            }}
            initial={{ y: '110%' }}
            animate={{ y: drag }}
            exit={{ y: '110%' }}
            transition={dragging ? { duration: 0 } : SPRING}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          >
            <div className="mx-auto mb-3.5 h-[5px] w-9 rounded-full bg-white/30" aria-hidden />

            <div className="mb-4 flex items-center gap-3">
              <div
                className="h-11 w-11 shrink-0 drop-shadow-[0_4px_14px_rgba(243,215,168,0.18)] [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: TILE }}
                aria-hidden
              />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="text-[17px] font-semibold tracking-tight text-white">Four launches deep</p>
                <p className="text-[13px] text-white/55">The next ones come to you.</p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Dismiss"
                className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-white/10 text-white/70 active:bg-white/20"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </div>

            <form noValidate onSubmit={handleSubmit}>
              <div className="mb-[18px] overflow-hidden rounded-[14px] bg-[#2c2c2e] text-[15px]">
                <motion.label
                  key={shake}
                  animate={shake ? { x: [0, -6, 6, -6, 6, 0] } : undefined}
                  transition={{ duration: 0.4 }}
                  className="flex min-h-12 items-center gap-3 px-3.5"
                >
                  <span className="w-[62px] shrink-0 text-white/55">Email</span>
                  <input
                    ref={inputRef}
                    type="email"
                    autoComplete="email"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="go"
                    placeholder="you@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={status === 'loading' || status === 'success'}
                    // 16px keeps iOS Safari from zooming the page on focus.
                    className="min-w-0 flex-1 select-text bg-transparent text-base text-white caret-[#ffd79a] placeholder:text-white/30 focus:outline-none"
                  />
                </motion.label>
                <div className="flex min-h-12 items-center gap-3 border-t-[0.5px] border-white/[0.12] px-3.5">
                  <span className="w-[62px] shrink-0 text-white/55">Sends</span>
                  <span className="text-white">
                    Once a week
                  </span>
                </div>
              </div>

              {status === 'error' && (
                <p className="-mt-2.5 mb-3 ml-1 text-xs text-[#ff8a80]">That email didn&rsquo;t work. Try another?</p>
              )}

              <button
                type="submit"
                disabled={status === 'loading' || status === 'success'}
                className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-white text-[17px] font-semibold tracking-tight text-black transition-transform active:scale-[0.98]"
              >
                {status === 'loading' ? (
                  <span className="h-5 w-5 animate-spin rounded-full border-[2.5px] border-black/20 border-t-black" />
                ) : status === 'success' ? (
                  <>
                    <DrawnCheck />
                    You&rsquo;re in
                  </>
                ) : (
                  'Get new launches'
                )}
              </button>
              <p className="mt-3 text-center text-xs text-white/40">Unsubscribe with one tap, any time.</p>
            </form>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

// A circle, then a tick, drawn in like the Apple Pay "Done" check.
function DrawnCheck() {
  const ease = [0.23, 1, 0.32, 1] as const
  return (
    <svg className="h-[26px] w-[26px]" viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <motion.circle cx="13" cy="13" r="11" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, ease }} />
      <motion.path d="M8.5 13.5l3 3 6-6.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.3, duration: 0.35, ease }} />
    </svg>
  )
}

// How far the on-screen keyboard covers the layout viewport, so a fixed
// bottom sheet can sit on top of it instead of behind it (iOS Safari keeps
// fixed elements on the layout viewport while the keyboard shrinks the
// visual one). iOS 26 Safari also reports a gap of ~70px with no keyboard
// up (its floating toolbar), so the gap measured while nothing is focused is
// the baseline, and only the growth past it counts as keyboard.
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    let baseline = 0
    const typing = () => {
      const el = document.activeElement
      return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
    }
    const update = () => {
      const gap = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      if (!typing()) {
        baseline = gap
        setInset(0)
        return
      }
      setInset(Math.max(0, Math.round(gap - baseline)))
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', update)
    }
  }, [])
  return inset
}
