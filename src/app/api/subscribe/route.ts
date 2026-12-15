import { render } from '@react-email/components'
import { NextResponse, after } from 'next/server'
import { z } from 'zod'
import { WelcomeEmail } from '@/emails/welcome'
import { addSubscriber, emailPlatformConfigured, sendEmail } from '@/lib/email-platform'

const emailSchema = z.string().email()

export async function POST(request: Request) {
  if (!emailPlatformConfigured) {
    console.error('Missing EMAIL_PLATFORM_URL / EMAIL_PLATFORM_API_KEY')
    return NextResponse.json({ error: 'Newsletter not configured' }, { status: 500 })
  }

  const { email } = await request.json()

  const result = emailSchema.safeParse(email)
  if (!result.success) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  }

  // Do the list work after the response is flushed so signup feels instant.
  // It's best-effort anyway (we never surfaced subscribe/send failures to the
  // user), so nothing here belongs on the critical path.
  after(async () => {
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
  })

  return NextResponse.json({ success: true })
}
