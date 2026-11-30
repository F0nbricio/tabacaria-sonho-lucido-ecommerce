import { sincronizarEstoquePedido } from '@/lib/estoque'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getSupabaseClient(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (serviceRoleKey) {
    return createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  }

  const authHeader = request.headers.get('Authorization') || ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()

  return createClient(supabaseUrl, supabaseAnonKey, {
    ...(token ? { global: { headers: { Authorization: `Bearer ${token}` } } } : {}),
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export async function GET(request: Request) {
  try {
    const supabase = getSupabaseClient(request)

    const { data: pedidos, error } = await supabase
      .from('pedidos')
      .select(`
        *,
        usuario:usuarios (
          id,
          nome_completo,
          email,
          cpf,
          telefone
        ),
        itens_pedido (
          id,
          quantidade,
          preco_unitario,
          valor_total,
          variacao:variacoes_produto (
            nome_variacao,
            imagens,
            produto:produtos (
              nome,
              marca
            )
          )
        )
      `)
      .order('criado_em', { ascending: false })

    if (error) {
      return NextResponse.json({ erro: error.message, pedidos: [] }, { status: 400 })
    }

    return NextResponse.json({ pedidos: pedidos || [] })
  } catch (err: unknown) {
    const eObj = err as { message?: string }
    return NextResponse.json(
      { erro: eObj?.message || 'Erro ao carregar pedidos.', pedidos: [] },
      { status: 500 }
    )
  }
}

export async function PATCH(request: Request) {
  try {
    const supabase = getSupabaseClient(request)
    const body = await request.json()
    const { pedidoId, status, codigo_rastreio } = body

    if (!pedidoId) {
      return NextResponse.json({ erro: 'ID do pedido obrigatório.' }, { status: 400 })
    }

    const { data: pedidoAnterior } = await supabase
      .from('pedidos')
      .select('status')
      .eq('id', pedidoId)
      .maybeSingle()

    const updatePayload: Record<string, unknown> = {}
    if (status) updatePayload.status = status
    if (codigo_rastreio !== undefined) updatePayload.codigo_rastreio = codigo_rastreio

    const { error } = await supabase
      .from('pedidos')
      .update(updatePayload)
      .eq('id', pedidoId)

    if (error) {
      return NextResponse.json({ erro: error.message }, { status: 400 })
    }

    if (status) {
      await sincronizarEstoquePedido(supabase, pedidoId, pedidoAnterior?.status, status)
    }

    return NextResponse.json({ ok: true })
  } catch (err: unknown) {
    const eObj = err as { message?: string }
    return NextResponse.json({ erro: eObj?.message || 'Erro ao atualizar pedido.' }, { status: 500 })
  }
}
