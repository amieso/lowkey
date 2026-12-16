import { NextResponse } from 'next/server'
import { z } from 'zod'
import { emailPlatformConfigured, sendEmail } from '@/lib/email-platform'
import { PARTNER_CONTACT_EMAIL, PARTNER_OPTIONS } from '@/data/partner'

const schema = z.object({
  type: z.string(),
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
  company: z.string().trim().max(200).optional().default(''),
  link: z.string().trim().max(2000).optional().default(''),
  message: z.string().trim().min(1).max(5000),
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
    return NextResponse.json({ error: 'Please fill in your name, email, and message' }, { status: 400 })
  }
  const { type, name, email, company, link, message, website } = parsed.data
  const option = PARTNER_OPTIONS.find((o) => o.id === type)
  if (!option) return NextResponse.json({ error: 'Unknown request type' }, { status: 400 })

  // Pretend success to bots so they don't retry.
  if (website) return NextResponse.json({ success: true })

  const sender = company ? `${name} (${company})` : name
  const subject = `${option.subject} — ${sender}`.replace(/[\r\n]+/g, ' ')
  const fields: [string, string][] = [
    ['Request', option.name],
    ['Name', name],
    ['Email', email],
    ...(company ? [['Company', company] as [string, string]] : []),
    ...(link ? [[option.linkLabel, link] as [string, string]] : []),
  ]

  const text = `${fields.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${message}\n`
  const html = `<div style="font-family:-apple-system,sans-serif;font-size:14px;line-height:1.5;color:#111">
<table style="border-collapse:collapse;margin-bottom:16px">${fields
    .map(
      ([k, v]) =>
        `<tr><td style="padding:2px 16px 2px 0;color:#666">${escape(k)}</td><td>${escape(v)}</td></tr>`
    )
    .join('')}</table>
<div style="white-space:pre-wrap">${escape(message)}</div></div>`

  try {
    await sendEmail({ to: PARTNER_CONTACT_EMAIL, subject, html, text, replyTo: email })
  } catch (error) {
    console.error('Partner contact send error:', error)
    return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 502 })
  }

  return NextResponse.json({ success: true })
}
