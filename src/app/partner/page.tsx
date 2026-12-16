import type { Metadata } from 'next'
import { Header } from '@/components/layout/header'
import { PartnerOptions } from '@/components/partner/partner-options'

const PARTNER_TITLE = 'Partner with Lowkey'
const PARTNER_DESCRIPTION = 'Advertise, get launch support, or submit your launch video to Lowkey.'

export const metadata: Metadata = {
  alternates: { canonical: '/partner' },
  title: { absolute: PARTNER_TITLE },
  description: PARTNER_DESCRIPTION,
  openGraph: { title: PARTNER_TITLE, description: PARTNER_DESCRIPTION, url: '/partner' },
  twitter: { title: PARTNER_TITLE, description: PARTNER_DESCRIPTION },
}

export default function PartnerPage() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="mx-auto max-w-[880px] px-4 sm:px-6 py-12">
        <h1 className="text-2xl md:text-3xl font-medium text-foreground tracking-tight leading-[1.1] mb-4">
          Partner with us
        </h1>
        <p className="text-sm md:text-base text-muted leading-relaxed max-w-xl mb-12">
          Lowkey is where founders, designers, and product teams come to study the best launch
          videos. Here are a few ways to work with us.
        </p>

        <PartnerOptions />
      </main>
    </div>
  )
}
