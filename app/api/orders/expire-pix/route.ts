import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY não configurada no servidor.')
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

async function executarExpiracaoPix(pedidoIdEspecifico?: string) {
  const supabase = getSupabaseAdmin()
  const mpToken = process.env.MERCADO_PAGO_ACCESS_TOKEN
  const limiteIso = new Date(Date.now() - 10 * 60 * 1000).toISOString()

  let query = supabase
    .from('pedidos')
    .select('id, id_transacao_gateway, criado_em')
    .eq('metodo_pagamento', 'pix')
    .eq('status', 'aguardando_pagamento')

  if (pedidoIdEspecifico) {
    query = query.eq('id', pedidoIdEspecifico)
  } else {
    query = query.lt('criado_em', limiteIso)
  }

  const { data: pendentes, error } = await query
  if (error) {
    throw new Error(error.message)
  }

  let cancelados = 0
  for (const ped of pendentes || []) {
    const criadoMs = new Date(ped.criado_em).getTime()
    if (!pedidoIdEspecifico && Date.now() - criadoMs < 10 * 60 * 1000) continue

    let jaPago = false
    if (mpToken && ped.id_transacao_gateway && !String(ped.id_transacao_gateway).startsWith('GW-')) {
      try {
        const resMp = await fetch('https://api.mercadopago.com/v1/payments/' + ped.id_transacao_gateway, {
          headers: { Authorization: 'Bearer ' + mpToken },
        })
        if (resMp.ok) {
          const dadosMp = await resMp.json()
          if (dadosMp.status === 'approved') {
            jaPago = true
            await supabase.from('pedidos').update({ status: 'pago' }).eq('id', ped.id)
          }
        }
      } catch {}
    }

    if (!jaPago) {
      await supabase
        .from('pedidos')
        .update({ status: 'cancelado' })
        .eq('id', ped.id)
        .eq('status', 'aguardando_pagamento')
      cancelados++
    }
  }

  return { cancelados, verificados: (pendentes || []).length }
}

function autorizarCron(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) return true
  const authHeader = request.headers.get('authorization') || ''
  return authHeader === 'Bearer ' + cronSecret
}

export async function GET(request: Request) {
  try {
    if (!autorizarCron(request)) {
      return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 })
    }
    const { searchParams } = new URL(request.url)
    const pedidoId = searchParams.get('pedidoId') || undefined
    const resultado = await executarExpiracaoPix(pedidoId)
    return NextResponse.json({ ok: true, ...resultado })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao expirar pedidos PIX.'
    return NextResponse.json({ erro: msg }, { status: 500 })
  }
}

export async function POST(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ erro: 'Configuração de servidor incompleta.' }, { status: 500 })
  }

  try {
    let body: { pedidoId?: string } = {}
    try {
      body = await request.json()
    } catch {}
    const resultado = await executarExpiracaoPix(body.pedidoId)
    return NextResponse.json({ ok: true, ...resultado })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao expirar pedidos PIX.'
    return NextResponse.json({ erro: msg }, { status: 500 })
  }
}