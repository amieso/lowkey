import { Resend } from 'resend'
import { render } from '@react-email/components'
import { NextResponse, after } from 'next/server'
import { z } from 'zod'
import { WelcomeEmail } from '@/emails/welcome'
import { addSubscriber, emailPlatformConfigured, sendEmail } from '@/lib/email-platform'

const emailSchema = z.string().email()

export async function POST(request: Request) {
  const apiKey = process.env.RESEND_API_KEY

  if (!emailPlatformConfigured && !apiKey) {
    console.error('Missing EMAIL_PLATFORM_* and RESEND_API_KEY')
    return NextResponse.json({ error: 'Newsletter not configured' }, { status: 500 })
  }

  const { email } = await request.json()

  const result = emailSchema.safeParse(email)
  if (!result.success) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  }

  // Do the list work after the response is flushed so signup feels instant.
  // It's best-effort anyway (we never surfaced contact/send failures to the
  // user), so nothing here belongs on the critical path.
  after(async () => {
    if (emailPlatformConfigured) {
      await subscribeViaPlatform(email)
    } else {
      await subscribeViaResend(apiKey!, email)
    }
  })

  return NextResponse.json({ success: true })
}

async function subscribeViaPlatform(email: string) {
  let subscriber
  try {
    subscriber = await addSubscriber(email)
  } catch (error) {
    console.error('Email platform subscribe error:', error)
    return
  }

  // Already an active subscriber? Don't re-send the welcome on repeat submits.
  if (!subscriber.created && !subscriber.resubscribed) return

  try {
    const element = WelcomeEmail({ email })
    const [html, text] = await Promise.all([render(element), render(element, { plainText: true })])
    await sendEmail({ to: email, subject: 'welcome to lowkey', html, text, listUnsubscribe: true })
  } catch (error) {
    console.error('Email platform welcome send error:', error)
  }
}

async function subscribeViaResend(apiKey: string, email: string) {
  const resend = new Resend(apiKey)

  // Already an active contact? Don't re-send the welcome on repeat submits.
  // (Contacts land in Resend's default audience — no audienceId needed.)
  const existing = await resend.contacts.get({ email })
  if (existing.data && !existing.data.unsubscribed) return

  // Add to the mailing list, best-effort. A contact failure must NOT block
  // the welcome email — so we log and carry on to the send.
  const { error } = await resend.contacts.create({ email })
  if (error) console.error('Resend contact error:', error)

  const { error: sendError } = await resend.emails.send({
    from: process.env.RESEND_FROM_EMAIL || 'lowkey <onboarding@resend.dev>',
    to: email,
    subject: 'welcome to lowkey',
    react: WelcomeEmail({ email }),
  })

  if (sendError) console.error('Resend send error:', sendError)
}
