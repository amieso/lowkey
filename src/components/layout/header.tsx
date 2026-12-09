'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { LowkeyLight } from '@/components/ui/lowkey-light'
import { LiquidGlass } from '@/components/ui/liquid-glass'
import { useIntroContext } from '@/context/intro-context'

// How long the logo (and the partner button beside it) trails the intro's
// 'settling' signal. The grid cards key off the same signal but lead it, so
// the row is already arriving as the logo flies up into the header.
const LOGO_LEAD_S = 0.4

export function Header() {
  const { introComplete, shouldShowIntro, introPhase } = useIntroContext()

  // Logo should be visible if: no intro needed OR intro is settling/done
  const showLogo = !shouldShowIntro || introPhase === 'settling' || introPhase === 'done'
  const isSettling = shouldShowIntro && introPhase === 'settling'

  return (
    <>
      {/* The light hangs from the page's ceiling: it sits in the flow at the
          top and scrolls away with the content, while the nav bar below stays
          fixed. This block also reserves the bar's 72px (h-16 row + pb-2).
          z-50 keeps it above the bar's backdrop blur, which would smear it. */}
      <div className="relative z-50 h-[72px] shrink-0 px-4 md:px-6">
        <div className="flex h-16 items-center justify-center pt-6 sm:pt-9">
          {/* Fades in on the same beat as the partner button. */}
          <Link href="/" className="flex items-center">
            <motion.div
              initial={{ opacity: shouldShowIntro ? 0 : 1 }}
              animate={{ opacity: showLogo ? 1 : 0 }}
              transition={{ duration: 0.2, delay: isSettling ? LOGO_LEAD_S : 0 }}
            >
              <LowkeyLight on={introComplete} />
            </motion.div>
          </Link>
        </div>
      </div>
      <header className="fixed inset-x-0 top-0 z-40 w-full pb-2">
        {/* Progressive blur layers. Hidden while a video modal covers the page
            (VideoBackdrop sets data-video-modal): six blurs nobody can see
            still cost GPU on every frame the video paints. */}
        <div className="[html[data-video-modal]_&]:hidden">
          <div className="absolute inset-0 backdrop-blur-[16px] [mask-image:linear-gradient(to_bottom,black_0%,transparent_25%)]" />
          <div className="absolute inset-0 backdrop-blur-[12px] [mask-image:linear-gradient(to_bottom,black_10%,transparent_40%)]" />
          <div className="absolute inset-0 backdrop-blur-[8px] [mask-image:linear-gradient(to_bottom,black_20%,transparent_55%)]" />
          <div className="absolute inset-0 backdrop-blur-[4px] [mask-image:linear-gradient(to_bottom,black_35%,transparent_70%)]" />
          <div className="absolute inset-0 backdrop-blur-[2px] [mask-image:linear-gradient(to_bottom,black_50%,transparent_85%)]" />
          <div className="absolute inset-0 backdrop-blur-[1px] [mask-image:linear-gradient(to_bottom,black_65%,transparent_100%)]" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-background/70 to-transparent" />
        <div className="relative px-4 md:px-6">
          <div className="flex h-16 items-center justify-center pt-6 sm:pt-9">
            {/* Partner button - top right */}
            <motion.div
              className="absolute right-4 md:right-6 top-1/2 -translate-y-1/2 mt-3 sm:mt-[18px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: showLogo ? 1 : 0 }}
              transition={{ duration: 0.2, delay: isSettling ? LOGO_LEAD_S : 0 }}
            >
              <div className="flex items-center gap-2">
                <Link
                  href="https://x.com/viewlowkey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden sm:inline-flex h-9 items-center rounded-full px-4 text-sm text-muted hover:text-foreground transition-colors"
                >
                  Follow on X
                </Link>
                {/* Covered by a video modal: drop the SVG-filter glass (inline
                    style, hence the !important) so it stops costing GPU. */}
                <LiquidGlass className="[html[data-video-modal]_&]:![backdrop-filter:none]">
                  <Link
                    href="/partner"
                    className="inline-flex h-9 items-center rounded-full bg-foreground/5 px-4 text-sm text-foreground hover:bg-foreground/10 transition-colors"
                  >
                    Partner with us
                  </Link>
                </LiquidGlass>
              </div>
            </motion.div>
          </div>
        </div>
      </header>
    </>
  )
}
