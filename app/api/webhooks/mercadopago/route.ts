import { sincronizarEstoquePedido } from '@/lib/estoque'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { criarClienteSupabaseServidor } from '@/lib/supabase/server'

async function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (serviceRoleKey) {
    return createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  }

  return await criarClienteSupabaseServidor()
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

    if ((topic === 'payment' || topic === 'payment.updated' || topic === 'payment.created') && paymentId) {
      const token = process.env.MERCADO_PAGO_ACCESS_TOKEN

      if (token) {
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
            const supabase = await getSupabaseAdmin()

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
