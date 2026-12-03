import { sincronizarEstoquePedido } from '@/lib/estoque'
import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'

async function getSupabaseSessao() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    return null
  }

  const cookieStore = await cookies()

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options)
          }
        } catch {
          // Ignora mutação de cookie fora de contexto mutável
        }
      },
    },
  })
}

function getSupabaseAdminService() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    return null
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

async function autorizarAdmin(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    return { ok: false as const, status: 500, erro: 'Configuração do servidor incompleta.' }
  }

  const authHeader = request.headers.get('Authorization') || ''
  const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim()

  let user: {
    id: string
    email?: string
    user_metadata?: Record<string, unknown>
    app_metadata?: Record<string, unknown>
  } | null = null

  let clientParaPerfil = null

  if (bearerToken) {
    const tokenClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${bearerToken}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data, error } = await tokenClient.auth.getUser(bearerToken)
    if (!error && data?.user) {
      user = data.user
      clientParaPerfil = tokenClient
    }
  }

  if (!user) {
    const cookieClient = await getSupabaseSessao()
    if (cookieClient) {
      const { data, error } = await cookieClient.auth.getUser()
      if (!error && data?.user) {
        user = data.user
        clientParaPerfil = cookieClient
      }
    }
  }

  if (!user) {
    return { ok: false as const, status: 401, erro: 'Autenticação necessária.' }
  }

  const metaRole =
    user.user_metadata?.role === 'admin' ||
    user.app_metadata?.role === 'admin' ||
    user.app_metadata?.is_admin === true

  let isAdmin = Boolean(metaRole)

  const consultaClient = getSupabaseAdminService() || clientParaPerfil
  if (!isAdmin && consultaClient) {
    const { data: perfil } = await consultaClient
      .from('perfis')
      .select('role, is_admin')
      .eq('id', user.id)
      .maybeSingle()

    if (perfil?.role === 'admin' || perfil?.is_admin === true) {
      isAdmin = true
    }
  }

  if (!isAdmin) {
    return { ok: false as const, status: 403, erro: 'Acesso restrito a administradores.' }
  }

  const dbClient = getSupabaseAdminService() || clientParaPerfil
  if (!dbClient) {
    return { ok: false as const, status: 500, erro: 'Cliente de dados indisponível.' }
  }

  return { ok: true as const, db: dbClient }
}

export async function GET(request: Request) {
  try {
    const auth = await autorizarAdmin(request)
    if (!auth.ok) {
      return NextResponse.json({ erro: auth.erro, pedidos: [] }, { status: auth.status })
    }

    const { data: pedidos, error } = await auth.db
      .from('pedidos')
      .select(`
        *,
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
      console.error('Erro ao consultar pedidos no admin:', error)
      return NextResponse.json({ erro: 'Falha ao carregar pedidos.', pedidos: [] }, { status: 400 })
    }

    return NextResponse.json({ pedidos: pedidos || [] })
  } catch (err: unknown) {
    console.error('Erro inesperado em GET /api/admin/orders:', err)
    return NextResponse.json({ erro: 'Erro ao carregar pedidos.', pedidos: [] }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await autorizarAdmin(request)
    if (!auth.ok) {
      return NextResponse.json({ erro: auth.erro }, { status: auth.status })
    }

    const body = await request.json()
    const { pedidoId, status, codigo_rastreio } = body || {}

    if (!pedidoId || typeof pedidoId !== 'string') {
      return NextResponse.json({ erro: 'ID do pedido obrigatório.' }, { status: 400 })
    }

    const { data: pedidoAnterior } = await auth.db
      .from('pedidos')
      .select('status')
      .eq('id', pedidoId)
      .maybeSingle()

    const updatePayload: Record<string, unknown> = {}
    if (typeof status === 'string' && status.trim()) {
      updatePayload.status = status.trim()
    }
    if (codigo_rastreio !== undefined) {
      updatePayload.codigo_rastreio = codigo_rastreio
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({ erro: 'Nenhum campo válido para atualização.' }, { status: 400 })
    }

    const { error } = await auth.db
      .from('pedidos')
      .update(updatePayload)
      .eq('id', pedidoId)

    if (error) {
      console.error('Erro ao atualizar pedido no admin:', error)
      return NextResponse.json({ erro: 'Falha ao atualizar pedido.' }, { status: 400 })
    }

    if (typeof updatePayload.status === 'string') {
      await sincronizarEstoquePedido(auth.db, pedidoId, pedidoAnterior?.status, updatePayload.status)
    }

    return NextResponse.json({ ok: true })
  } catch (err: unknown) {
    console.error('Erro inesperado em PATCH /api/admin/orders:', err)
    return NextResponse.json({ erro: 'Erro ao atualizar pedido.' }, { status: 500 })
  }
}
