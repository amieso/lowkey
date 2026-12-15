// Catch up signups that Resend took as contacts but never welcomed (it hit its
// daily send limit). Each one is added to the Lowkey workspace of the email
// platform and gets the same welcome email the signup route sends.
//
// Who counts as missed: an active Resend contact created after --since with no
// "welcome to lowkey" email in Resend's log. Resend keeps that log only a few
// days, so --since must stay inside it (default: 2026-12-12, the oldest entry).
//
// Dry run by default; --send to actually send. Needs RESEND_API_KEY and
// EMAIL_PLATFORM_URL / EMAIL_PLATFORM_API_KEY in the environment (.env is read).
//
//   npx tsx scripts/send-missed-welcomes.tsx [--since 2026-12-12] [--send]
import { readFileSync, existsSync } from 'fs'
import * as React from 'react'
import { render } from '@react-email/components'

// tsconfig keeps JSX for Next ("preserve"), so tsx compiles the email
// template with the classic runtime, which needs React in scope
;(globalThis as { React?: typeof React }).React = React

for (const file of ['.env', '.env.local']) {
  if (!existsSync(file)) continue
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
  }
}

const args = process.argv.slice(2)
const send = args.includes('--send')
const sinceArg = args[args.indexOf('--since') + 1]
const since = args.includes('--since') && sinceArg ? sinceArg : '2026-12-12'
const WELCOME_SUBJECT = 'welcome to lowkey'

interface Page<T> {
  data: T[]
  has_more?: boolean
}

async function resendList<T extends { id: string }>(path: string): Promise<T[]> {
  const out: T[] = []
  let after: string | undefined
  for (;;) {
    const url = `https://api.resend.com${path}?limit=100${after ? `&after=${after}` : ''}`
    const res = await fetch(url, { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` } })
    if (!res.ok) throw new Error(`Resend ${path}: ${res.status} ${await res.text()}`)
    const page = (await res.json()) as Page<T>
    out.push(...page.data)
    if (!page.has_more || page.data.length === 0) return out
    after = page.data[page.data.length - 1].id
    await new Promise((r) => setTimeout(r, 600)) // Resend: 10 req/s, stay well under
  }
}

async function main() {
  // Imported after env loading: the client reads its config at import time
  const { addSubscriber, sendEmail, emailPlatformConfigured } = await import('../src/lib/email-platform')
  const { WelcomeEmail } = await import('../src/emails/welcome')

  if (send && !emailPlatformConfigured) throw new Error('EMAIL_PLATFORM_URL / EMAIL_PLATFORM_API_KEY not set')

  type Contact = { id: string; email: string; created_at: string; unsubscribed: boolean }
  type Email = { id: string; to: string[]; subject: string; created_at: string }

  const [contacts, emails] = await Promise.all([
    resendList<Contact>('/contacts'),
    resendList<Email>('/emails'),
  ])

  const oldestLogged = emails.map((e) => e.created_at).sort()[0]
  if (oldestLogged && since < oldestLogged.slice(0, 10)) {
    console.warn(`warning: Resend's email log starts ${oldestLogged}; contacts before that may look missed but weren't`)
  }

  const welcomed = new Set(
    emails.filter((e) => e.subject === WELCOME_SUBJECT).flatMap((e) => e.to.map((t) => t.toLowerCase()))
  )
  const missed = contacts
    .filter((c) => !c.unsubscribed && c.created_at >= since && !welcomed.has(c.email.toLowerCase()))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))

  console.log(`${contacts.length} contacts, ${welcomed.size} welcomed, ${missed.length} missed since ${since}`)
  for (const c of missed) console.log(`  ${c.created_at.slice(0, 19)}  ${c.email}`)
  if (!send) {
    console.log('dry run; pass --send to add them to the platform and send the welcome')
    return
  }

  let sent = 0
  for (const c of missed) {
    try {
      // Idempotent: also covers people already imported into the workspace
      await addSubscriber(c.email)
      const element = WelcomeEmail({ email: c.email })
      const [html, text] = await Promise.all([render(element), render(element, { plainText: true })])
      await sendEmail({ to: c.email, subject: WELCOME_SUBJECT, html, text, listUnsubscribe: true })
      sent++
      console.log(`sent  ${c.email}`)
    } catch (error) {
      console.error(`FAILED ${c.email}:`, error instanceof Error ? error.message : error)
    }
    await new Promise((r) => setTimeout(r, 100)) // SES allows 25/s; no hurry
  }
  console.log(`done: ${sent}/${missed.length} sent`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
