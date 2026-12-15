import { Resend } from 'resend'
import { NextResponse } from 'next/server'
import { emailPlatformConfigured, unsubscribe } from '@/lib/email-platform'

export async function POST(request: Request) {
  const apiKey = process.env.RESEND_API_KEY

  if (!emailPlatformConfigured && !apiKey) {
    return NextResponse.json({ error: 'Not configured' }, { status: 500 })
  }

  const { email } = await request.json()

  if (!email || !email.includes('@')) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  }

  if (emailPlatformConfigured) {
    try {
      await unsubscribe(email)
    } catch (error) {
      // Unknown address: nothing to unsubscribe, which is the outcome they want
      if ((error as { status?: number }).status !== 404) {
        console.error('Unsubscribe error:', error)
        return NextResponse.json({ error: 'Failed to unsubscribe' }, { status: 500 })
      }
    }
    return NextResponse.json({ success: true })
  }

  const resend = new Resend(apiKey)

  const { error } = await resend.contacts.remove({ email })

  if (error) {
    console.error('Unsubscribe error:', error)
    return NextResponse.json({ error: 'Failed to unsubscribe' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
