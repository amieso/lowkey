import { NextResponse } from 'next/server'
import { z } from 'zod'
import { emailPlatformConfigured, sendEmail } from '@/lib/email-platform'
import { PARTNER_CONTACT_EMAIL, PARTNER_OPTIONS } from '@/data/partner'

const schema = z.object({
  type: z.string(),
  email: z.string().trim().email().max(320),
  // Honeypot: real visitors never see this field, so any value means a bot.
  website: z.string().optional().default(''),
})

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export async function POST(request: Request) {
  if (!emailPlatformConfigured) {
    console.error('Missing EMAIL_PLATFORM_URL / EMAIL_PLATFORM_API_KEY')
    return NextResponse.json({ error: 'Contact form not configured' }, { status: 500 })
  }

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please enter a valid email' }, { status: 400 })
  }
  const { type, email, website } = parsed.data
  const option = PARTNER_OPTIONS.find((o) => o.id === type)
  if (!option) return NextResponse.json({ error: 'Unknown request type' }, { status: 400 })

  // Pretend success to bots so they don't retry.
  if (website) return NextResponse.json({ success: true })

  const subject = `${option.subject} — ${email}`
  const text = `${option.name} request from ${email}. Reply to this email to get in touch.\n`
  const html = `<p style="font-family:-apple-system,sans-serif;font-size:14px;color:#111">${escape(option.name)} request from <a href="mailto:${escape(email)}">${escape(email)}</a>. Reply to this email to get in touch.</p>`

  try {
    await sendEmail({ to: PARTNER_CONTACT_EMAIL, subject, html, text, replyTo: email })
  } catch (error) {
    console.error('Partner contact send error:', error)
    return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 502 })
  }

  return NextResponse.json({ success: true })
}
