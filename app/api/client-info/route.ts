import { NextResponse } from 'next/server'

export async function GET(req: Request) {
  const forwardedFor = req.headers.get('x-forwarded-for')
  const realIp = req.headers.get('x-real-ip')
  
  const ip = forwardedFor ? forwardedFor.split(',')[0].trim() : realIp || '127.0.0.1'

  return NextResponse.json({ ip })
}