import crypto from 'crypto'
import { sincronizarEstoquePedido } from '@/lib/estoque'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    return null
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

function validarAssinaturaMercadoPago(request: Request, dataId: string): boolean {
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET
  const isProd = process.env.NODE_ENV === 'production'

  if (!secret) {
    return !isProd
  }

  const xSignature = request.headers.get('x-signature') || ''
  const xRequestId = request.headers.get('x-request-id') || ''

  if (!xSignature) {
    return false
  }

  const partes = xSignature.split(',').map((p) => p.trim())
  let ts = ''
  let v1 = ''

  for (const parte of partes) {
    const [chave, valor] = parte.split('=', 2)
    if (chave === 'ts' && valor) ts = valor.trim()
    if (chave === 'v1' && valor) v1 = valor.trim()
  }

  if (!ts || !v1 || !/^[0-9a-fA-F]+$/.test(v1)) {
    return false
  }

  const manifestPartes: string[] = []
  if (dataId) manifestPartes.push(`id:${dataId.toLowerCase()}`)
  if (xRequestId) manifestPartes.push(`request-id:${xRequestId}`)
  manifestPartes.push(`ts:${ts}`)
  const manifesto = manifestPartes.join(';') + ';'

  const assinaturaEsperadaHex = crypto
    .createHmac('sha256', secret)
    .update(manifesto)
    .digest('hex')

  const bufRecebida = Buffer.from(v1.toLowerCase(), 'hex')
  const bufEsperada = Buffer.from(assinaturaEsperadaHex.toLowerCase(), 'hex')

  if (bufRecebida.length !== bufEsperada.length) {
    return false
  }

  return crypto.timingSafeEqual(bufRecebida, bufEsperada)
}


export async function POST(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    let topic = searchParams.get('topic') || searchParams.get('type') || ''
    let paymentId = searchParams.get('id') || searchParams.get('data.id') || ''

    try {
      const body = await request.json()
      if (!topic && (body?.type || body?.topic)) {
        topic = String(body.type || body.topic)
      }
      if (!paymentId && (body?.data?.id || body?.id)) {
        paymentId = String(body.data?.id || body.id)
      }
    } catch {
      // Requisição sem corpo JSON (apenas query params)
    }

    if (!validarAssinaturaMercadoPago(request, paymentId)) {
      return NextResponse.json({ error: 'Assinatura de webhook inválida.' }, { status: 401 })
    }

    if ((topic === 'payment' || topic === 'payment.updated' || topic === 'payment.created') && paymentId) {
      const token = process.env.MERCADO_PAGO_ACCESS_TOKEN
      const supabase = getSupabaseAdmin()

      if (token && supabase) {
        const resposta = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (resposta.ok) {
          const dadosPagamento = await resposta.json()
          const status = dadosPagamento.status
          const pedidoId = dadosPagamento.external_reference

          if (pedidoId) {
            const { data: pedidoAtual } = await supabase
              .from('pedidos')
              .select('status')
              .eq('id', pedidoId)
              .maybeSingle()

            const statusAnterior = pedidoAtual?.status || 'aguardando_pagamento'

            if (status === 'approved') {
              await supabase
                .from('pedidos')
                .update({
                  status: 'pago',
                  id_transacao_gateway: String(paymentId),
                })
                .eq('id', pedidoId)

              await sincronizarEstoquePedido(supabase, pedidoId, statusAnterior, 'pago')
            } else if (status === 'cancelled' || status === 'rejected') {
              await supabase
                .from('pedidos')
                .update({
                  status: 'cancelado',
                  id_transacao_gateway: String(paymentId),
                })
                .eq('id', pedidoId)

              await sincronizarEstoquePedido(supabase, pedidoId, statusAnterior, 'cancelado')
            }
          }
        }
      }
    }

    return NextResponse.json({ received: true }, { status: 200 })
  } catch (error) {
    console.error('Erro no processamento do Webhook Mercado Pago:', error)
    return NextResponse.json({ error: 'Erro no Webhook' }, { status: 500 })
  }
}
