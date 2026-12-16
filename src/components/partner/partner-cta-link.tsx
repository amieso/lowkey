'use client'

import { trackGoal, GOALS } from '@/lib/analytics'
import { PARTNER_SELECT_EVENT } from '@/data/partner'

interface PartnerCtaLinkProps {
  href: string
  /** Partner option id (e.g. 'reach', 'data') for attribution. */
  optionId: string
  /** Optional DOM id, used as a scroll anchor target (e.g. /partner#data). */
  id?: string
  className?: string
  children: React.ReactNode
}

// Client wrapper around a partner CTA so we can record the click as a DataFast
// goal while keeping the /partner page itself a server component. An in-page
// link (#contact) also preselects its option in the contact form.
export function PartnerCtaLink({ href, optionId, id, className, children }: PartnerCtaLinkProps) {
  return (
    <a
      href={href}
      id={id}
      onClick={() => {
        trackGoal(GOALS.partnerCtaClick, { option: optionId })
        if (href.startsWith('#')) {
          window.dispatchEvent(new CustomEvent(PARTNER_SELECT_EVENT, { detail: optionId }))
        }
      }}
      className={className}
    >
      {children}
    </a>
  )
}
