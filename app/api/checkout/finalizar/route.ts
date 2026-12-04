import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

interface ItemCheckoutInput {
  produtoId?: string
  produto_id?: string
  variacaoId?: string
  variacao_id?: string
  quantidade?: number
}

interface PromocaoAtiva {
  id: string
  tipo: 'leve_x_pague_y' | 'desconto_porcentagem' | 'desconto_fixo'
  ativa: boolean
  compre_qtd?: number | null
  pague_qtd?: number | null
  desconto_valor?: number | null
}

function criarSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    throw new Error('Configuração do Supabase no servidor incompleta.')
  }
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

function calcularDescontoPromocao(
  promocoes: PromocaoAtiva[],
  itensExpandidosPrecos: number[],
  subtotal: number
): number {
  if (subtotal <= 0 || itensExpandidosPrecos.length === 0) return 0
  let maiorDesconto = 0

  for (const promo of promocoes) {
    if (!promo.ativa) continue

    if (promo.tipo === 'leve_x_pague_y') {
      const compre = Math.max(2, Number(promo.compre_qtd || 0))
      const pague = Math.max(1, Math.min(compre - 1, Number(promo.pague_qtd || 0)))
      const gratisPorGrupo = compre - pague
      const totalUnidades = itensExpandidosPrecos.length
      if (gratisPorGrupo > 0 && totalUnidades >= compre) {
        const grupos = Math.floor(totalUnidades / compre)
        const qtdGratis = grupos * gratisPorGrupo
        const ordenados = [...itensExpandidosPrecos].sort((a, b) => a - b)
        const descontoGrupo = ordenados
          .slice(0, qtdGratis)
          .reduce((acc, p) => acc + p, 0)
        if (descontoGrupo > maiorDesconto) maiorDesconto = descontoGrupo
      }
    } else if (promo.tipo === 'desconto_porcentagem') {
      const pct = Math.max(0, Math.min(100, Number(promo.desconto_valor || 0)))
      const descPct = (subtotal * pct) / 100
      if (descPct > maiorDesconto) maiorDesconto = descPct
    } else if (promo.tipo === 'desconto_fixo') {
      const descFixo = Math.max(0, Number(promo.desconto_valor || 0))
      if (descFixo > maiorDesconto) maiorDesconto = descFixo
    }
  }

  return Number(Math.min(subtotal, maiorDesconto).toFixed(2))
}

export async function POST(req: NextRequest) {
  try {
    const supabase = criarSupabaseAdmin()
    const body = await req.json().catch(() => null)

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ erro: 'Payload inválido no checkout.' }, { status: 400 })
    }

    const itensRaw: ItemCheckoutInput[] = Array.isArray(body.itens) ? body.itens : []
    if (itensRaw.length === 0) {
      return NextResponse.json({ erro: 'O carrinho está vazio.' }, { status: 400 })
    }

    const metodoPagamento = String(body.metodoPagamento || body.metodo_pagamento || 'pix')
    const enderecoEntrega = body.enderecoEntrega || body.endereco_entrega || {}
    const clienteInfo = body.cliente || body.clienteInfo || {}
    const freteInformado = Math.max(0, Number(body.valorFrete ?? body.valor_frete ?? 0) || 0)
    const tokenRastreio = randomUUID()

    // Consolida quantidades por variacaoId
    const qtdPorVariacao = new Map<string, number>()
    for (const item of itensRaw) {
      const varId = String(item.variacaoId || item.variacao_id || '').trim()
      const qtd = Math.floor(Number(item.quantidade || 0))
      if (!varId || !Number.isFinite(qtd) || qtd <= 0) {
        return NextResponse.json({ erro: 'Item ou quantidade inválida no pedido.' }, { status: 400 })
      }
      qtdPorVariacao.set(varId, (qtdPorVariacao.get(varId) || 0) + qtd)
    }

    const variacaoIds = Array.from(qtdPorVariacao.keys())
    const { data: variacoesBanco, error: erroVar } = await supabase
      .from('variacoes_produto')
      .select('id, produto_id, preco, preco_promocional, quantidade_estoque, estoque, nome_variacao')
      .in('id', variacaoIds)

    if (erroVar || !variacoesBanco || variacoesBanco.length !== variacaoIds.length) {
      return NextResponse.json(
        { erro: 'Uma ou mais variações do pedido não foram encontradas.' },
        { status: 400 }
      )
    }

    const mapaVariacoes = new Map(variacoesBanco.map((v) => [String(v.id), v]))

    let subtotalCalculado = 0
    const precosUnitariosExpandidos: number[] = []
    const itensParaInserir: Array<{
      variacao_id: string
      produto_id: string
      quantidade: number
      preco_unitario: number
      valor_total: number
    }> = []

    for (const [varId, qtdSolicitada] of qtdPorVariacao.entries()) {
      const v = mapaVariacoes.get(varId)
      if (!v) {
        return NextResponse.json({ erro: 'Variação inválida.' }, { status: 400 })
      }

      const estoqueDisponivel = Number(v.quantidade_estoque ?? v.estoque ?? 0)
      if (!Number.isFinite(estoqueDisponivel) || estoqueDisponivel < qtdSolicitada) {
        return NextResponse.json(
          {
            erro: `Estoque insuficiente para "${v.nome_variacao || 'item'}" (disponível: ${Math.max(0, estoqueDisponivel)}).`,
          },
          { status: 409 }
        )
      }

      const precoPromo = Number(v.preco_promocional || 0)
      const precoBase = Number(v.preco || 0)
      const precoUnit = precoPromo > 0 && precoPromo < precoBase ? precoPromo : precoBase

      if (!Number.isFinite(precoUnit) || precoUnit <= 0) {
        return NextResponse.json({ erro: 'Preço inválido para variação do produto.' }, { status: 400 })
      }

      const itemTotal = Number((precoUnit * qtdSolicitada).toFixed(2))
      subtotalCalculado = Number((subtotalCalculado + itemTotal).toFixed(2))

      for (let i = 0; i < qtdSolicitada; i += 1) {
        precosUnitariosExpandidos.push(precoUnit)
      }

      itensParaInserir.push({
        variacao_id: String(v.id),
        produto_id: String(v.produto_id),
        quantidade: qtdSolicitada,
        preco_unitario: precoUnit,
        valor_total: itemTotal,
      })
    }

    const { data: promosAtivas } = await supabase
      .from('promocoes')
      .select('id, tipo, ativa, compre_qtd, pague_qtd, desconto_valor')
      .eq('ativa', true)

    const descontoCalculado = calcularDescontoPromocao(
      (promosAtivas as PromocaoAtiva[]) || [],
      precosUnitariosExpandidos,
      subtotalCalculado
    )

    const totalCalculado = Number(
      Math.max(0, subtotalCalculado - descontoCalculado + freteInformado).toFixed(2)
    )

    const { data: pedidoCriado, error: erroPedido } = await supabase
      .from('pedidos')
      .insert({
        usuario_id: body.usuarioId || body.usuario_id || null,
        status: 'aguardando_pagamento',
        metodo_pagamento: metodoPagamento,
        valor_subtotal: subtotalCalculado,
        valor_desconto: descontoCalculado,
        valor_frete: freteInformado,
        valor_total: totalCalculado,
        endereco_entrega: enderecoEntrega,
        dados_cliente: clienteInfo,
        token_rastreio: tokenRastreio,
      })
      .select('id, token_rastreio, valor_total, status')
      .single()

    if (erroPedido || !pedidoCriado) {
      console.error('Erro ao criar pedido:', erroPedido?.message)
      return NextResponse.json({ erro: 'Falha ao registrar pedido.' }, { status: 500 })
    }

    const linhasItens = itensParaInserir.map((item) => ({
      ...item,
      pedido_id: pedidoCriado.id,
    }))

    const { error: erroItens } = await supabase.from('itens_pedido').insert(linhasItens)
    if (erroItens) {
      await supabase.from('pedidos').delete().eq('id', pedidoCriado.id)
      console.error('Erro ao inserir itens do pedido:', erroItens.message)
      return NextResponse.json({ erro: 'Falha ao vincular itens do pedido.' }, { status: 500 })
    }

    return NextResponse.json({
      pedidoId: pedidoCriado.id,
      tokenRastreio: pedidoCriado.token_rastreio || tokenRastreio,
      valorSubtotal: subtotalCalculado,
      valorDesconto: descontoCalculado,
      valorFrete: freteInformado,
      valorTotal: totalCalculado,
      status: pedidoCriado.status,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno no checkout'
    console.error('Erro POST /api/checkout/finalizar:', msg)
    return NextResponse.json({ erro: 'Erro interno ao processar pedido.' }, { status: 500 })
  }
}
