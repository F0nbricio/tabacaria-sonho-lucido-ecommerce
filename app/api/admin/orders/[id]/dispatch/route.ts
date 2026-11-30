import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const DispatchRequestSchema = z.object({
  provedor: z.enum(['uber', '99']),
  observacoesColeta: z.string().max(240).optional().default(''),
  forcarSemPagamento: z.boolean().optional().default(false),
  forcarNovoChamado: z.boolean().optional().default(false),
})

interface EnderecoPedidoJson {
  cliente_nome?: string
  cliente_cpf?: string
  cliente_telefone?: string
  cliente_email?: string
  cep?: string
  logradouro?: string
  numero?: string
  complemento?: string | null
  bairro?: string
  cidade?: string
  estado?: string
  retirada_loja?: boolean
  modalidade_entrega?: string
  prazo_estimado?: string
}

interface ResultadoDespachoExterno {
  idEntregaExterna: string
  rastreioUrl: string | null
  statusExterno: string
  modoIntegracao: 'api_real' | 'registro_manual'
}

const LOJA_ORIGEM = {
  nome: 'Tabacaria Sonho Lúcido',
  telefone: process.env.LOJA_TELEFONE_CONTATO || '+5531999999999',
  rua: 'R. do Rosário, 581',
  bairro: 'Angola',
  cidade: 'Betim',
  estado: 'MG',
  cep: '32604165',
}

function normalizarTelefoneE164(tel?: string): string {
  const nums = String(tel || '').replace(/\D/g, '')
  if (!nums) return '+5531999999999'
  if (nums.startsWith('55') && nums.length >= 12) return `+${nums}`
  return `+55${nums}`
}

async function obterTokenUberDirect(): Promise<string | null> {
  const clientId = process.env.UBER_CLIENT_ID
  const clientSecret = process.env.UBER_CLIENT_SECRET

  if (!clientId || !clientSecret) return null

  const params = new URLSearchParams()
  params.append('client_id', clientId)
  params.append('client_secret', clientSecret)
  params.append('grant_type', 'client_credentials')
  params.append('scope', 'eats.deliveries')

  const res = await fetch('https://login.uber.com/oauth/v2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  })

  if (!res.ok) return null
  const data: unknown = await res.json()
  if (data && typeof data === 'object' && 'access_token' in data) {
    return String((data as { access_token: unknown }).access_token || '')
  }
  return null
}

async function criarEntregaUberDirect(params: {
  pedidoId: string
  nomeCliente: string
  telefoneCliente: string
  enderecoDestino: string
  cepDestino: string
  observacoesColeta: string
  itensResumo: Array<{ name: string; quantity: number }>
}): Promise<ResultadoDespachoExterno> {
  const customerId = process.env.UBER_CUSTOMER_ID
  const token = await obterTokenUberDirect()

  if (!customerId || !token) {
    return {
      idEntregaExterna: `MANUAL-UBER-${Date.now().toString(36).toUpperCase()}`,
      rastreioUrl: null,
      statusExterno: 'solicitado_manualmente',
      modoIntegracao: 'registro_manual',
    }
  }

  const res = await fetch(`https://api.uber.com/v1/customers/${customerId}/deliveries`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'Idempotency-Key': `dispatch-uber-${params.pedidoId}-${Date.now()}`,
    },
    body: JSON.stringify({
      pickup_name: LOJA_ORIGEM.nome,
      pickup_address: JSON.stringify({
        street_address: [LOJA_ORIGEM.rua, LOJA_ORIGEM.bairro],
        city: LOJA_ORIGEM.cidade,
        state: LOJA_ORIGEM.estado,
        zip_code: LOJA_ORIGEM.cep,
        country: 'BR',
      }),
      pickup_phone_number: normalizarTelefoneE164(LOJA_ORIGEM.telefone),
      pickup_notes:
        params.observacoesColeta ||
        `Pedido #${params.pedidoId.slice(0, 8).toUpperCase()} - Retirar no balcão`,
      dropoff_name: params.nomeCliente,
      dropoff_address: JSON.stringify({
        street_address: [params.enderecoDestino],
        zip_code: params.cepDestino.replace(/\D/g, ''),
        country: 'BR',
      }),
      dropoff_phone_number: normalizarTelefoneE164(params.telefoneCliente),
      dropoff_notes: 'Conferir maioridade (+18) na entrega.',
      manifest_items:
        params.itensResumo.length > 0
          ? params.itensResumo
          : [{ name: `Pedido #${params.pedidoId.slice(0, 8).toUpperCase()}`, quantity: 1 }],
      external_id: params.pedidoId,
    }),
  })

  const data: unknown = await res.json()
  const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}

  if (!res.ok || !obj.id) {
    const msgErro =
      typeof obj.message === 'string'
        ? obj.message
        : 'A Uber Direct recusou o chamado no momento. Tente novamente ou selecione 99 Entrega.'
    throw new Error(msgErro)
  }

  return {
    idEntregaExterna: String(obj.id),
    rastreioUrl: typeof obj.tracking_url === 'string' ? obj.tracking_url : null,
    statusExterno: typeof obj.status === 'string' ? obj.status : 'pending',
    modoIntegracao: 'api_real',
  }
}

async function criarEntrega99(params: {
  pedidoId: string
  nomeCliente: string
  telefoneCliente: string
  endereco: EnderecoPedidoJson
  observacoesColeta: string
}): Promise<ResultadoDespachoExterno> {
  const appKey = process.env.NOVENOVE_APP_KEY
  const appSecret = process.env.NOVENOVE_APP_SECRET

  if (!appKey || !appSecret) {
    return {
      idEntregaExterna: `MANUAL-99-${Date.now().toString(36).toUpperCase()}`,
      rastreioUrl: null,
      statusExterno: 'solicitado_manualmente',
      modoIntegracao: 'registro_manual',
    }
  }

  const res = await fetch('https://openapi.99app.com/v1/delivery/order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-App-Key': appKey,
      'X-App-Secret': appSecret,
    },
    body: JSON.stringify({
      external_order_id: params.pedidoId,
      origin: {
        contact_name: LOJA_ORIGEM.nome,
        contact_phone: normalizarTelefoneE164(LOJA_ORIGEM.telefone),
        zip_code: LOJA_ORIGEM.cep,
        address: LOJA_ORIGEM.rua,
        district: LOJA_ORIGEM.bairro,
        city: LOJA_ORIGEM.cidade,
        state: LOJA_ORIGEM.estado,
        notes: params.observacoesColeta || `Pedido #${params.pedidoId.slice(0, 8).toUpperCase()}`,
      },
      destination: {
        contact_name: params.nomeCliente,
        contact_phone: normalizarTelefoneE164(params.telefoneCliente),
        zip_code: String(params.endereco.cep || '').replace(/\D/g, ''),
        address: `${params.endereco.logradouro || ''}, ${params.endereco.numero || 'S/N'}`,
        complement: params.endereco.complemento || '',
        district: params.endereco.bairro || '',
        city: params.endereco.cidade || 'Betim',
        state: params.endereco.estado || 'MG',
        notes: 'Entrega para maior de 18 anos.',
      },
    }),
  })

  const data: unknown = await res.json()
  const root = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  const inner =
    root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root

  const orderId = inner.order_id ?? inner.id
  if (!res.ok || !orderId) {
    const msgErro =
      typeof root.message === 'string'
        ? root.message
        : 'A 99 Entrega não conseguiu alocar um entregador agora. Tente novamente ou use Uber Direct.'
    throw new Error(msgErro)
  }

  return {
    idEntregaExterna: String(orderId),
    rastreioUrl: typeof inner.tracking_url === 'string' ? inner.tracking_url : null,
    statusExterno: typeof inner.status === 'string' ? inner.status : 'created',
    modoIntegracao: 'api_real',
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: pedidoId } = await context.params

    if (!pedidoId || !UUID_REGEX.test(pedidoId)) {
      return NextResponse.json({ erro: 'ID do pedido inválido.' }, { status: 400 })
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return NextResponse.json(
        { erro: 'Variáveis de ambiente do Supabase não configuradas.' },
        { status: 500 }
      )
    }

    // 1. Autenticação obrigatória do lojista/admin
    const authHeader = request.headers.get('Authorization') || ''
    const token = authHeader.replace(/^Bearer\s+/i, '').trim()

    if (!token) {
      return NextResponse.json(
        { erro: 'Não autorizado. Faça login como administrador.' },
        { status: 401 }
      )
    }

    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey)
    const {
      data: { user },
      error: authError,
    } = await supabaseAuth.auth.getUser(token)

    if (authError || !user) {
      return NextResponse.json(
        { erro: 'Sessão administrativa inválida ou expirada.' },
        { status: 401 }
      )
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: perfilUsuario } = await supabaseAdmin
      .from('usuarios')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()

    const perfilRecord = (perfilUsuario || {}) as Record<string, unknown>
    const isAdmin =
      perfilRecord.role === 'admin' ||
      perfilRecord.tipo === 'admin' ||
      perfilRecord.perfil === 'admin' ||
      perfilRecord.is_admin === true ||
      user.app_metadata?.role === 'admin' ||
      user.user_metadata?.role === 'admin'

    if (!isAdmin) {
      return NextResponse.json(
        { erro: 'Acesso negado. Apenas administradores podem acionar entregas.' },
        { status: 403 }
      )
    }

    // 2. Valida payload de despacho
    const rawBody: unknown = await request.json()
    const parsed = DispatchRequestSchema.safeParse(rawBody)

    if (!parsed.success) {
      return NextResponse.json(
        { erro: parsed.error.issues[0]?.message || 'Parâmetros de despacho inválidos.' },
        { status: 400 }
      )
    }

    const { provedor, observacoesColeta, forcarSemPagamento, forcarNovoChamado } = parsed.data

    // 3. Carrega o pedido e valida regras operacionais
    const { data: pedido, error: erroPedido } = await supabaseAdmin
      .from('pedidos')
      .select('*, usuario:usuarios(nome_completo, telefone, email)')
      .eq('id', pedidoId)
      .maybeSingle()

    if (erroPedido || !pedido) {
      return NextResponse.json({ erro: 'Pedido não encontrado.' }, { status: 404 })
    }

    const statusAtual = String(pedido.status || '')

    if (statusAtual === 'cancelado' || statusAtual === 'entregue') {
      return NextResponse.json(
        { erro: `Não é possível chamar entregador para um pedido com status "${statusAtual}".` },
        { status: 400 }
      )
    }

    if (statusAtual === 'aguardando_pagamento' && !forcarSemPagamento) {
      return NextResponse.json(
        {
          erro: 'Este pedido ainda está aguardando confirmação de pagamento. Confirme o recebimento antes de chamar o entregador.',
        },
        { status: 400 }
      )
    }

    const endereco = (pedido.endereco_entrega || {}) as EnderecoPedidoJson
    const isRetiradaLoja = Boolean(
      endereco.retirada_loja ||
        String(endereco.modalidade_entrega || '').toLowerCase().includes('retirar')
    )

    if (isRetiradaLoja) {
      return NextResponse.json(
        { erro: 'Este pedido é para Retirada na Loja e não utiliza entregador por aplicativo.' },
        { status: 400 }
      )
    }

    const entregaAnteriorId = (pedido as Record<string, unknown>).id_entrega_externa
    if (entregaAnteriorId && !forcarNovoChamado) {
      return NextResponse.json(
        {
          erro: `Já existe um chamado de entrega ativo (${String(entregaAnteriorId)}) para este pedido.`,
        },
        { status: 409 }
      )
    }

    const usuarioRel = (pedido.usuario || {}) as {
      nome_completo?: string
      telefone?: string
    }

    const nomeCliente = (
      endereco.cliente_nome ||
      usuarioRel.nome_completo ||
      'Cliente Sonho Lúcido'
    ).trim()
    const telefoneCliente = endereco.cliente_telefone || usuarioRel.telefone || ''
    const enderecoDestinoTexto = [
      `${endereco.logradouro || ''}, ${endereco.numero || 'S/N'}`,
      endereco.complemento ? `(${endereco.complemento})` : '',
      endereco.bairro || '',
      `${endereco.cidade || 'Betim'} - ${endereco.estado || 'MG'}`,
      endereco.cep ? `CEP ${endereco.cep}` : '',
    ]
      .filter(Boolean)
      .join(', ')

    const { data: itensPedido } = await supabaseAdmin
      .from('itens_pedido')
      .select('quantidade, variacao:variacoes_produto(nome_variacao, produto:produtos(nome))')
      .eq('pedido_id', pedidoId)

    const itensResumo = (itensPedido || []).map((it) => {
      const variacao = it.variacao as {
        nome_variacao?: string
        produto?: { nome?: string } | null
      } | null
      const nomeProd = variacao?.produto?.nome || 'Produto'
      const nomeVar = variacao?.nome_variacao ? ` (${variacao.nome_variacao})` : ''
      return {
        name: `${nomeProd}${nomeVar}`,
        quantity: Number(it.quantidade) || 1,
      }
    })

    // 4. Aciona o provedor escolhido pelo lojista
    const resultado =
      provedor === 'uber'
        ? await criarEntregaUberDirect({
            pedidoId,
            nomeCliente,
            telefoneCliente,
            enderecoDestino: enderecoDestinoTexto,
            cepDestino: endereco.cep || '',
            observacoesColeta,
            itensResumo,
          })
        : await criarEntrega99({
            pedidoId,
            nomeCliente,
            telefoneCliente,
            endereco,
            observacoesColeta,
          })

    const agoraIso = new Date().toISOString()
    const nomeProvedorFormatado = provedor === 'uber' ? 'Uber Entregas' : '99 Entrega'

    // 5. Atualiza o pedido no banco
    const updatePrincipal: Record<string, unknown> = {
      status: 'enviado',
      id_entrega_externa: resultado.idEntregaExterna,
      provedor_entrega: provedor,
      rastreio_entrega_url: resultado.rastreioUrl,
      status_entrega_externa: resultado.statusExterno,
      despachado_em: agoraIso,
      despachado_por: user.id,
      endereco_entrega: {
        ...endereco,
        modalidade_entrega: nomeProvedorFormatado,
        id_entrega_externa: resultado.idEntregaExterna,
        rastreio_entrega_url: resultado.rastreioUrl,
        despachado_em: agoraIso,
      },
    }

    const { error: erroUpdate } = await supabaseAdmin
      .from('pedidos')
      .update(updatePrincipal)
      .eq('id', pedidoId)

    if (erroUpdate && erroUpdate.message?.includes('column')) {
      const { error: erroFallback } = await supabaseAdmin
        .from('pedidos')
        .update({
          status: 'enviado',
          endereco_entrega: updatePrincipal.endereco_entrega,
        })
        .eq('id', pedidoId)

      if (erroFallback) {
        return NextResponse.json(
          {
            erro: `Entregador acionado, mas houve erro ao atualizar pedido: ${erroFallback.message}`,
          },
          { status: 500 }
        )
      }
    } else if (erroUpdate) {
      return NextResponse.json({ erro: erroUpdate.message }, { status: 500 })
    }

    return NextResponse.json({
      ok: true,
      provedor,
      provedorNome: nomeProvedorFormatado,
      idEntregaExterna: resultado.idEntregaExterna,
      rastreioUrl: resultado.rastreioUrl,
      modoIntegracao: resultado.modoIntegracao,
      despachadoEm: agoraIso,
    })
  } catch (err: unknown) {
    const mensagem =
      err instanceof Error ? err.message : 'Falha ao acionar entregador. Tente novamente.'
    return NextResponse.json({ erro: mensagem }, { status: 502 })
  }
}