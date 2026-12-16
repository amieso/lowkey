'use client'

import { useEffect, useRef, useState } from 'react'
import { PARTNER_OPTIONS, PARTNER_SELECT_EVENT } from '@/data/partner'
import { cn } from '@/lib/utils'

type Status = 'idle' | 'loading' | 'success' | 'error'

const inputClass =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-dark/60 focus:outline-none focus:border-foreground/40 transition-colors'

export function PartnerContactForm() {
  const [type, setType] = useState(PARTNER_OPTIONS[0].id)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)
  const option = PARTNER_OPTIONS.find((o) => o.id === type) ?? PARTNER_OPTIONS[0]

  useEffect(() => {
    // Deep links (/partner?type=submit#contact) and in-page CTAs preselect a type.
    const fromUrl = new URLSearchParams(window.location.search).get('type')
    if (fromUrl && PARTNER_OPTIONS.some((o) => o.id === fromUrl)) setType(fromUrl)

    const onSelect = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      if (!PARTNER_OPTIONS.some((o) => o.id === id)) return
      setType(id)
      setStatus((s) => (s === 'success' ? 'idle' : s))
      // Focus after the browser's hash scroll so the jump isn't fought.
      setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 300)
    }
    window.addEventListener(PARTNER_SELECT_EVENT, onSelect)
    return () => window.removeEventListener(PARTNER_SELECT_EVENT, onSelect)
  }, [])

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>
    setStatus('loading')
    setError('')
    try {
      const res = await fetch('/api/partner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, type }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not send. Please try again.')
      form.reset()
      setStatus('success')
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Could not send. Please try again.')
    }
  }

  return (
    <section id="contact" className="scroll-mt-28 mt-10 rounded-lg border border-border bg-surface p-6 sm:p-8">
      <h2 className="text-lg font-medium text-foreground mb-1">Get in touch</h2>
      <p className="text-sm text-muted mb-6">Tell us what you need and we&apos;ll get back to you.</p>

      {status === 'success' ? (
        <div className="py-8 text-center">
          <p className="text-sm text-foreground">Thanks, your message is on its way.</p>
          <button
            type="button"
            onClick={() => setStatus('idle')}
            className="mt-3 text-sm text-muted hover:text-foreground transition-colors"
          >
            Send another
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div role="radiogroup" aria-label="Request type" className="flex flex-wrap gap-2">
            {PARTNER_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={o.id === type}
                onClick={() => setType(o.id)}
                className={cn(
                  'h-8 rounded-full px-3 text-sm transition-colors',
                  o.id === type
                    ? 'bg-foreground text-background'
                    : 'bg-foreground/5 text-muted hover:text-foreground'
                )}
              >
                {o.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input ref={nameRef} name="name" required placeholder="Name" autoComplete="name" className={inputClass} />
            <input name="email" type="email" required placeholder="Email" autoComplete="email" className={inputClass} />
            <input name="company" placeholder="Company (optional)" autoComplete="organization" className={inputClass} />
            <input name="link" type="url" placeholder={`${option.linkLabel} (optional)`} className={inputClass} />
          </div>

          <textarea
            name="message"
            required
            rows={5}
            placeholder={option.messagePlaceholder}
            className={cn(inputClass, 'resize-y')}
          />

          {/* Honeypot: hidden from people, filled by bots. */}
          <input
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="absolute -left-[9999px] h-0 w-0 opacity-0"
          />

          <div className="flex items-center gap-4">
            <button
              type="submit"
              disabled={status === 'loading'}
              className="inline-flex h-9 items-center justify-center rounded-full bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-80 disabled:opacity-50"
            >
              {status === 'loading' ? 'Sending…' : 'Send'}
            </button>
            {error && <span className="text-sm text-red-400">{error}</span>}
          </div>
        </form>
      )}
    </section>
  )
}
