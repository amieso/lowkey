import { NextResponse } from 'next/server'
import { emailPlatformConfigured, unsubscribe } from '@/lib/email-platform'

export async function POST(request: Request) {
  if (!emailPlatformConfigured) {
    return NextResponse.json({ error: 'Not configured' }, { status: 500 })
  }

  const { email } = await request.json()

  if (!email || !email.includes('@')) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  }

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
