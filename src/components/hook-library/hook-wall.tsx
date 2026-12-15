'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Hook, HookType } from '@/lib/hook-library'
import { HOOK_TYPES } from '@/lib/hook-library'
import { formatDuration } from '@/lib/utils'
import { HOOK_SECONDS, HookClock, HookClockContext } from './hook-clock'
import { HookClip } from './hook-clip'

type Sort = 'fastest' | 'slowest' | 'newest'

const seconds = (t: number) => `${+t.toFixed(2)}s`

function revealLabel(t: number | null) {
  if (t === null) return 'No product shot'
  return t < 10 ? seconds(t) : formatDuration(t)
}

export function HookWall({ hooks }: { hooks: Hook[] }) {
  const [clock] = useState(() => new HookClock())
  const paused = useSyncExternalStore(
    (cb) => clock.subscribe(cb), () => clock.paused, () => false,
  )
  const [type, setType] = useState<HookType | 'all'>('all')
  const [sort, setSort] = useState<Sort>('fastest')
  const [sound, setSound] = useState(false)
  const [hovered, setHovered] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  const scrubber = useRef<HTMLInputElement>(null)

  // One frame loop for the whole wall: it advances the clock and hands the
  // time to CSS, so no card re-renders while the clips play.
  useEffect(() => {
    let frame = 0
    const loop = () => {
      const t = clock.tick()
      root.current?.style.setProperty('--t', t.toFixed(3))
      if (readout.current) readout.current.textContent = t.toFixed(2)
      if (scrubber.current && !clock.paused) scrubber.current.value = String(t)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [clock])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea, button')) return
      if (e.key === ' ') {
        e.preventDefault()
        if (clock.paused) clock.play()
        else clock.pause()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const step = e.key === 'ArrowLeft' ? -0.25 : 0.25
        clock.pause(Math.round((clock.now() + step) * 4) / 4)
        if (scrubber.current) scrubber.current.value = String(clock.now())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [clock])

  const counts = useMemo(() => {
    const c = new Map<string, number>()
    for (const h of hooks) c.set(h.hookType, (c.get(h.hookType) ?? 0) + 1)
    return c
  }, [hooks])

  const shown = useMemo(() => {
    const list = hooks.filter((h) => type === 'all' || h.hookType === type)
    const at = (h: Hook) => h.revealAt ?? Infinity
    if (sort === 'newest') return [...list].sort((a, b) => b.publishedDate.localeCompare(a.publishedDate))
    return [...list].sort((a, b) => sort === 'fastest' ? at(a) - at(b) : at(b) - at(a))
  }, [hooks, type, sort])

  return (
    <HookClockContext.Provider value={clock}>
      <div ref={root} style={{ '--t': 0 } as React.CSSProperties}>
        <div className="sticky top-[72px] z-30 -mx-5 mb-8 border-b border-white/10 bg-background/90 px-5 py-4 backdrop-blur md:-mx-8 md:px-8">
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => (paused ? clock.play() : clock.pause())}
              className="w-16 rounded-full border border-white/15 py-1.5 text-xs hover:bg-white/10"
              aria-label={paused ? 'Play all clips' : 'Pause all clips'}>
              {paused ? 'Play' : 'Pause'}
            </button>
            <span className="w-14 font-mono text-sm tabular-nums"><span ref={readout}>0.00</span>s</span>
            <div className="relative h-6 flex-1">
              <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/10">
                <div className="h-full rounded-full bg-white" style={{ width: `calc(var(--t) * ${100 / HOOK_SECONDS}%)` }} />
              </div>
              {[1, 2, 3, 4].map((s) => (
                <span key={s} className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-white/25" style={{ left: `${(s / HOOK_SECONDS) * 100}%` }} />
              ))}
              <input ref={scrubber} type="range" min={0} max={HOOK_SECONDS - 0.01} step={0.01} defaultValue={0}
                aria-label="Scrub every clip to the same second"
                onInput={(e) => clock.pause(Number(e.currentTarget.value))}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
            </div>
            <button type="button" onClick={() => clock.restart()} className="text-xs text-muted hover:text-white">Restart</button>
            <button type="button" onClick={() => setSound((s) => !s)}
              className="hidden text-xs text-muted hover:text-white sm:block" aria-pressed={sound}>
              {sound ? 'Sound on hover' : 'Muted'}
            </button>
          </div>
          <div className="-mx-5 mt-4 flex items-center gap-2 overflow-x-auto px-5 text-xs sm:mx-0 sm:flex-wrap sm:px-0">
            {(['all', ...Object.keys(HOOK_TYPES)] as const).map((key) => {
              const n = key === 'all' ? hooks.length : counts.get(key) ?? 0
              if (!n) return null
              return (
                <button key={key} type="button" onClick={() => setType(key as HookType | 'all')} aria-pressed={type === key}
                  className={`shrink-0 rounded-full border px-3 py-1 ${type === key ? 'border-white bg-white text-black' : 'border-white/15 text-muted hover:text-white'}`}>
                  {key === 'all' ? 'All' : HOOK_TYPES[key as HookType]}
                  <span className="ml-1.5 font-mono opacity-60">{n}</span>
                </button>
              )
            })}
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort clips"
              className="ml-auto rounded-full border border-white/15 bg-transparent px-3 py-1 text-muted">
              <option value="fastest">Fastest product reveal</option>
              <option value="slowest">Slowest product reveal</option>
              <option value="newest">Newest</option>
            </select>
          </div>
        </div>

        <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((h) => (
            <article key={h.id} onMouseEnter={() => setHovered(h.id)} onMouseLeave={() => setHovered(null)}>
              <a href={h.href} className="block">
                <HookClip playbackId={h.playbackId} audible={sound && hovered === h.id} />
              </a>
              <HookBar hook={h} />
              <div className="mt-3 flex items-baseline justify-between gap-3">
                <a href={h.href} className="truncate text-sm hover:underline">
                  {h.company} <span className="text-muted">· {h.title}</span>
                </a>
                <span className="shrink-0 text-xs text-muted">{HOOK_TYPES[h.hookType]}</span>
              </div>
              {h.line && <p className="mt-2 text-sm leading-snug">“{h.line}”</p>}
              <p className="mt-1.5 text-xs leading-relaxed text-muted">{h.opening}</p>
            </article>
          ))}
        </div>
      </div>
    </HookClockContext.Provider>
  )
}

// Five seconds as a track: the white fill is the shared playhead, the warm
// zone is the stretch where the product is on screen, the tick marks the
// first time the product is named. The label lights up as the playhead
// crosses the reveal, so a paused wall shows who has revealed by then.
function HookBar({ hook }: { hook: Hook }) {
  const { revealAt, namedAt } = hook
  const inWindow = revealAt !== null && revealAt < HOOK_SECONDS
  const pct = (t: number) => `${(t / HOOK_SECONDS) * 100}%`
  return (
    <div className="mt-3 flex items-center gap-3">
      <div className="relative h-1 flex-1 rounded-full bg-white/10">
        {inWindow && <div className="absolute inset-y-0 right-0 rounded-r-full bg-amber-300/40" style={{ left: pct(revealAt) }} />}
        <div className="absolute inset-y-0 left-0 rounded-full bg-white/80" style={{ width: `calc(var(--t) * ${100 / HOOK_SECONDS}%)` }} />
        {namedAt !== null && namedAt < HOOK_SECONDS && (
          <span title={`Named at ${seconds(namedAt)}`} className="absolute -top-1 h-3 w-px bg-white" style={{ left: pct(namedAt) }} />
        )}
      </div>
      <span className="w-28 shrink-0 text-right font-mono text-xs"
        style={inWindow ? { opacity: `clamp(0.35, calc((var(--t) - ${revealAt}) * 100), 1)` } : { opacity: 0.35 }}>
        <span className={inWindow ? 'text-amber-200' : ''}>Product</span> {revealLabel(revealAt)}
      </span>
    </div>
  )
}
