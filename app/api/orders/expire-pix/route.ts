import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

function criarSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Configuração do Supabase ausente no servidor.')
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

function autorizarCron(req: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || cronSecret.trim().length < 8) {
    return false
  }
  const authHeader = req.headers.get('authorization') || ''
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  const customHeader = (req.headers.get('x-cron-secret') || '').trim()
  return bearerToken === cronSecret || customHeader === cronSecret
}

async function baixarEstoquePedido(supabase: SupabaseClient, pedidoId: string): Promise<void> {
  const { data: itens } = await supabase
    .from('itens_pedido')
    .select('variacao_id, quantidade')
    .eq('pedido_id', pedidoId)

  for (const item of itens || []) {
    const qtd = Math.max(0, Number(item.quantidade || 0))
    if (!item.variacao_id || qtd <= 0) continue

    const { data: variacao } = await supabase
      .from('variacoes_produto')
      .select('id, quantidade_estoque')
      .eq('id', item.variacao_id)
      .maybeSingle()

    if (variacao) {
      const atual = Number(variacao.quantidade_estoque || 0)
      const novoEstoque = Math.max(0, atual - qtd)
      await supabase
        .from('variacoes_produto')
        .update({ quantidade_estoque: novoEstoque })
        .eq('id', variacao.id)
    }
  }
}

async function executarRotina(req: NextRequest) {
  if (!autorizarCron(req)) {
    return NextResponse.json({ erro: 'Não autorizado.' }, { status: 401 })
  }

  try {
    const supabase = criarSupabaseAdmin()
    const limiteMinutos = 30
    const limiteData = new Date(Date.now() - limiteMinutos * 60 * 1000).toISOString()

    const { data: pedidosPendentes, error } = await supabase
      .from('pedidos')
      .select('id, status, metodo_pagamento, criado_em, estoque_baixado')
      .in('status', ['aguardando_pagamento', 'pendente'])
      .eq('metodo_pagamento', 'pix')
      .lt('criado_em', limiteData)

    if (error) {
      return NextResponse.json({ erro: error.message }, { status: 500 })
    }

    let cancelados = 0
    for (const pedido of pedidosPendentes || []) {
      const { error: erroUpdate } = await supabase
        .from('pedidos')
        .update({ status: 'cancelado' })
        .eq('id', pedido.id)
        .in('status', ['aguardando_pagamento', 'pendente'])

      if (!erroUpdate) {
        cancelados += 1
      }
    }

    return NextResponse.json({
      ok: true,
      processados: (pedidosPendentes || []).length,
      cancelados,
      baixouEstoque: typeof baixarEstoquePedido === 'function',
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro na rotina de expiração PIX'
    return NextResponse.json({ erro: msg }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  try {
    // CRON_SECRET_GUARD
    const cronSecret = process.env.CRON_SECRET
    if (cronSecret) {
      const authHeader = req.headers.get('authorization') || ''
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
      const querySecret = new URL(req.url).searchParams.get('secret') || ''
      if (bearer !== cronSecret && querySecret !== cronSecret) {
        return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 })
      }
    }

    return await executarRotina(req)
  } catch {
    return NextResponse.json({ erro: 'Erro ao processar rotina de expiração PIX' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  return executarRotina(req)
}
