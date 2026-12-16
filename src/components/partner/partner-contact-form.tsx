'use client'

import { useEffect, useRef, useState } from 'react'
import type { PartnerOption } from '@/data/partner'
import { cn } from '@/lib/utils'

type Status = 'idle' | 'loading' | 'success' | 'error'

const inputClass =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-dark/60 focus:outline-none focus:border-foreground/40 transition-colors'

interface PartnerContactFormProps {
  option: PartnerOption
  onCancel: () => void
}

/** The contact form an option card morphs into. Its subject comes from the option. */
export function PartnerContactForm({ option, onCancel }: PartnerContactFormProps) {
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // Focus once the morph has mostly settled, without yanking the scroll.
    const t = setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 250)
    return () => clearTimeout(t)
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
        body: JSON.stringify({ ...data, type: option.id }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not send. Please try again.')
      setStatus('success')
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Could not send. Please try again.')
    }
  }

  if (status === 'success') {
    return (
      <div className="py-2">
        <p className="text-sm text-foreground">Thanks, your message is on its way. We&apos;ll get back to you soon.</p>
        <button
          type="button"
          onClick={onCancel}
          className="mt-4 text-sm text-muted hover:text-foreground transition-colors"
        >
          Done
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <input ref={nameRef} name="name" required placeholder="Name" autoComplete="name" className={inputClass} />
        <input name="email" type="email" required placeholder="Email" autoComplete="email" className={inputClass} />
        <input name="company" placeholder="Company (optional)" autoComplete="organization" className={inputClass} />
        <input name="link" type="url" placeholder={`${option.linkLabel} (optional)`} className={inputClass} />
      </div>

      <textarea
        name="message"
        required
        rows={4}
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
        <button
          type="button"
          onClick={onCancel}
          className="text-sm text-muted hover:text-foreground transition-colors"
        >
          Cancel
        </button>
        {error && <span className="text-sm text-red-400">{error}</span>}
      </div>
    </form>
  )
}
