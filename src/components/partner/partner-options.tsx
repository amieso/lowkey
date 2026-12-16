'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { PARTNER_OPTIONS, type PartnerOption } from '@/data/partner'
import { PartnerContactForm } from '@/components/partner/partner-contact-form'
import { trackGoal, GOALS } from '@/lib/analytics'
import { cn } from '@/lib/utils'

const EASE = [0.23, 1, 0.32, 1] as const

// Note: ad blockers strip elements whose id contains "advertise"/"ad-", so the
// Advertise option keeps a neutral id ('reach') to survive cosmetic filtering.
const PRIMARY_IDS = ['reach']
const PRIMARY_OPTIONS = PRIMARY_IDS.map((id) => PARTNER_OPTIONS.find((o) => o.id === id)!)
const SECONDARY_OPTIONS = PARTNER_OPTIONS.filter((o) => !PRIMARY_IDS.includes(o.id))

/** Animates its height to whatever its content measures, so swaps morph instead of jump. */
function AutoHeight({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <motion.div
      initial={false}
      animate={{ height }}
      transition={{ duration: 0.45, ease: EASE }}
      className="overflow-hidden"
    >
      <div ref={ref}>{children}</div>
    </motion.div>
  )
}

/** Crossfades between an option's resting content and its form. */
function Swap({ open, closed, form }: { open: boolean; closed: React.ReactNode; form: React.ReactNode }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div
        key={open ? 'form' : 'closed'}
        initial={{ opacity: 0, filter: 'blur(4px)' }}
        animate={{ opacity: 1, filter: 'blur(0px)' }}
        exit={{ opacity: 0, filter: 'blur(4px)' }}
        transition={{ duration: 0.25, ease: EASE }}
      >
        {open ? form : closed}
      </motion.div>
    </AnimatePresence>
  )
}

export function PartnerOptions() {
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    // Deep links from the grid card (/partner?type=submit#submit) open that option.
    const type = new URLSearchParams(window.location.search).get('type')
    if (type && PARTNER_OPTIONS.some((o) => o.id === type)) setOpenId(type)
  }, [])

  const open = (option: PartnerOption) => {
    trackGoal(GOALS.partnerCtaClick, { option: option.id })
    setOpenId(option.id)
  }
  const form = (option: PartnerOption) => (
    <PartnerContactForm option={option} onCancel={() => setOpenId(null)} />
  )

  return (
    <>
      {/* Primary options - featured side by side (single one spans full width) */}
      <div className={cn('grid grid-cols-1 gap-4', PRIMARY_OPTIONS.length > 1 && 'sm:grid-cols-2')}>
        {PRIMARY_OPTIONS.map((option) => {
          const isOpen = openId === option.id
          return (
            <section
              key={option.id}
              id={option.id}
              className="scroll-mt-28 rounded-lg border border-border bg-surface p-6 sm:p-8"
            >
              <h2 className="text-lg font-medium text-foreground mb-3">{option.name}</h2>
              <AutoHeight>
                <Swap
                  open={isOpen}
                  form={form(option)}
                  closed={
                    <>
                      <p className="text-sm text-muted leading-relaxed mb-6">{option.description}</p>
                      <button
                        type="button"
                        onClick={() => open(option)}
                        className="inline-flex h-9 w-fit items-center justify-center rounded-full bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-80"
                      >
                        Get in touch
                      </button>
                    </>
                  }
                />
              </AutoHeight>
            </section>
          )
        })}
      </div>

      {/* Secondary options - deemphasized; a row opens into its form in place */}
      <div className="mt-10 divide-y divide-border rounded-lg border border-border">
        {SECONDARY_OPTIONS.map((option) => {
          const isOpen = openId === option.id
          return (
            <section
              key={option.id}
              id={option.id}
              className={cn('scroll-mt-28 transition-colors', isOpen && 'bg-surface')}
            >
              <button
                type="button"
                onClick={() => (isOpen ? setOpenId(null) : open(option))}
                aria-expanded={isOpen}
                className="group flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-surface"
              >
                <div>
                  <h2
                    className={cn(
                      'text-sm font-medium transition-colors group-hover:text-foreground',
                      isOpen ? 'text-foreground' : 'text-muted'
                    )}
                  >
                    {option.name}
                  </h2>
                  <p className="text-sm text-muted-dark leading-relaxed">{option.tagline}</p>
                </div>
                <span className="text-sm text-muted-dark group-hover:text-foreground transition-colors shrink-0">
                  {isOpen ? 'Close' : 'Get in touch →'}
                </span>
              </button>
              <AutoHeight>
                {isOpen && <div className="px-5 pb-5 pt-1">{form(option)}</div>}
              </AutoHeight>
            </section>
          )
        })}
      </div>
    </>
  )
}
