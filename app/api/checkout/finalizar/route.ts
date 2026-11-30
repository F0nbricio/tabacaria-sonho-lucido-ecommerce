import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { sincronizarEstoquePedido } from '@/lib/estoque'
import { verificarExpedienteLoja } from '@/lib/horario-loja'

const ERROS_CARTAO_MP: Record<string, string> = {
  cc_rejected_bad_filled_card_number: 'Número do cartão inválido. Confira os dígitos informados.',
  cc_rejected_bad_filled_date: 'Data de validade do cartão inválida.',
  cc_rejected_bad_filled_other: 'Verifique os dados do cartão informados.',
  cc_rejected_bad_filled_security_code: 'Código de segurança (CVV) inválido.',
  cc_rejected_blacklist: 'Não foi possível processar este cartão. Tente outro meio de pagamento.',
  cc_rejected_call_for_authorize: 'Pagamento não autorizado. Ligue para a operadora do cartão para liberar.',
  cc_rejected_card_disabled: 'Cartão inativo ou bloqueado. Entre em contato com o banco emissor.',
  cc_rejected_duplicated_payment: 'Pagamento duplicado detectado. Verifique seus pedidos antes de tentar novamente.',
  cc_rejected_high_risk: 'Pagamento recusado pela análise de segurança. Tente pagar via PIX.',
  cc_rejected_insufficient_amount: 'Saldo ou limite insuficiente no cartão.',
  cc_rejected_invalid_installments: 'Número de parcelas não disponível para este cartão.',
  cc_rejected_max_attempts: 'Limite de tentativas atingido para este cartão. Tente outro cartão ou PIX.',
}

const ItemCheckoutSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  produtoId: z.union([z.string(), z.number()]).transform(String).optional(),
  variacaoId: z.union([z.string(), z.number()]).transform(String).optional(),
  nome: z.string().optional(),
  preco: z.coerce.number().nonnegative(),
  quantidade: z.coerce.number().int().min(1),
})

const EnderecoCheckoutSchema = z.object({
  cep: z.string().optional().default(''),
  logradouro: z.string().optional().default(''),
  numero: z.string().optional().default(''),
  complemento: z.string().nullable().optional().default(null),
  bairro: z.string().optional().default(''),
  cidade: z.string().optional().default(''),
  estado: z.string().optional().default(''),
  retirada_loja: z.boolean().optional().default(false),
  modalidade_entrega: z.string().optional(),
  prazo_estimado: z.string().optional(),
})

const CartaoResumoSchema = z.object({
  bandeira: z.string(),
  ultimos_digitos: z.string(),
  nome_titular: z.string(),
  validade: z.string(),
})

const CheckoutFinalizarSchema = z.object({
  modoCheckout: z.enum(['autenticado', 'visitante']).optional(),
  email: z.string().email('Informe um e-mail válido.'),
  nomeCompleto: z.string().trim().min(3, 'Informe seu nome completo.'),
  cpf: z.string().min(11, 'Informe um CPF válido.'),
  telefone: z.string().min(10, 'Informe um telefone válido com DDD.'),
  dataNascimento: z.string().nullable().optional(),
  maioridadeConfirmada: z.boolean().optional().default(true),
  enderecoId: z.string().nullable().optional(),
  endereco: EnderecoCheckoutSchema,
  itens: z.array(ItemCheckoutSchema).min(1, 'Seu carrinho está vazio.'),
  subtotal: z.coerce.number().positive('Subtotal inválido.'),
  valorFrete: z.coerce.number().min(0),
  valorTotal: z.coerce.number().positive('Valor total inválido.'),
  metodoPagamento: z.enum(['pix', 'cartao_credito', 'boleto']).default('pix'),
  cardToken: z.string().optional().default(''),
  paymentMethodId: z.string().optional().default('visa'),
  installments: z.coerce.number().int().min(1).max(12).optional().default(1),
  salvarPreferencias: z.boolean().optional().default(false),
  cartaoNovoResumo: CartaoResumoSchema.optional(),
})

function validarDigitosCpf(cpfLimpo: string): boolean {
  if (cpfLimpo.length !== 11 || /^(\d)\1{10}$/.test(cpfLimpo)) return false
  let soma = 0
  for (let i = 0; i < 9; i++) soma += parseInt(cpfLimpo.charAt(i), 10) * (10 - i)
  let resto = (soma * 10) % 11
  if (resto === 10 || resto === 11) resto = 0
  if (resto !== parseInt(cpfLimpo.charAt(9), 10)) return false

  soma = 0
  for (let i = 0; i < 10; i++) soma += parseInt(cpfLimpo.charAt(i), 10) * (11 - i)
  resto = (soma * 10) % 11
  if (resto === 10 || resto === 11) resto = 0
  return resto === parseInt(cpfLimpo.charAt(10), 10)
}

export async function POST(request: Request) {
  try {
    const statusExpediente = verificarExpedienteLoja()
    if (!statusExpediente.aberto) {
      return NextResponse.json(
        { erro: statusExpediente.mensagem || 'Loja fechada no momento. Tente novamente dentro do horário de expediente.' },
        { status: 403 }
      )
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    const mpAccessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json(
        { erro: 'Variáveis de ambiente do Supabase não configuradas.' },
        { status: 500 }
      )
    }

    const rawBody: unknown = await request.json()
    const parsed = CheckoutFinalizarSchema.safeParse(rawBody)

    if (!parsed.success) {
      const primeiroErro = parsed.error.issues[0]?.message || 'Dados do pedido inválidos.'
      return NextResponse.json({ erro: primeiroErro }, { status: 400 })
    }

    const body = parsed.data
    const cpfLimpo = body.cpf.replace(/\D/g, '')
    const telefoneLimpo = body.telefone.replace(/\D/g, '')

    if (!validarDigitosCpf(cpfLimpo)) {
      return NextResponse.json(
        { erro: 'CPF inválido. Confira os dígitos informados.' },
        { status: 400 }
      )
    }

    if (telefoneLimpo.length < 10) {
      return NextResponse.json(
        { erro: 'Informe um telefone ou WhatsApp válido com DDD.' },
        { status: 400 }
      )
    }

    if (!body.maioridadeConfirmada) {
      return NextResponse.json(
        { erro: 'É obrigatório confirmar ter 18 anos ou mais para finalizar a compra.' },
        { status: 400 }
      )
    }

    // Autenticação opcional: se houver Bearer token válido, vincula ao utilizador; caso contrário, segue como visitante
    const authHeader = request.headers.get('Authorization') || ''
    const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim()

    let user: { id: string; email?: string } | null = null
    if (bearerToken) {
      const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey)
      const { data, error: authError } = await supabaseAuth.auth.getUser(bearerToken)
      if (!authError && data?.user) {
        user = { id: data.user.id, email: data.user.email }
      }
    }

    if (!user && !serviceRoleKey) {
      return NextResponse.json(
        { erro: 'Configuração de servidor incompleta para pedidos sem cadastro (SUPABASE_SERVICE_ROLE_KEY).' },
        { status: 500 }
      )
    }

    const supabaseDb = serviceRoleKey
      ? createClient(supabaseUrl, serviceRoleKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
      : createClient(supabaseUrl, supabaseAnonKey, {
          global: { headers: { Authorization: `Bearer ${bearerToken}` } },
          auth: { autoRefreshToken: false, persistSession: false },
        })

    const emailCliente = (user?.email || body.email).trim().toLowerCase()
    const cepLimpo = body.endereco.cep.replace(/\D/g, '')
    const isRetiradaLoja = Boolean(
      body.endereco.retirada_loja ||
        String(body.endereco.modalidade_entrega || '').toLowerCase().includes('retirar na loja')
    )

    if (!isRetiradaLoja && (cepLimpo.length !== 8 || !body.endereco.logradouro.trim())) {
      return NextResponse.json(
        { erro: 'Informe o CEP e o endereço completo para entrega.' },
        { status: 400 }
      )
    }

    // 1. Se autenticado, atualiza perfil e endereço padrão em public.usuarios / public.enderecos
    if (user) {
      const { data: usuarioExistente } = await supabaseDb
        .from('usuarios')
        .select('id, data_nascimento')
        .eq('id', user.id)
        .maybeSingle()

      const dadosUsuario: Record<string, unknown> = {
        email: emailCliente,
        nome_completo: body.nomeCompleto,
        cpf: cpfLimpo,
        telefone: telefoneLimpo,
        data_nascimento: body.dataNascimento || usuarioExistente?.data_nascimento || '2000-01-01',
        ...(body.salvarPreferencias
          ? {
              pagamento_preferido: body.metodoPagamento,
              ...(body.cartaoNovoResumo ? { cartao_salvo: body.cartaoNovoResumo } : {}),
            }
          : {}),
      }

      if (usuarioExistente) {
        let { error: erroUpdateUser } = await supabaseDb
          .from('usuarios')
          .update(dadosUsuario)
          .eq('id', user.id)

        if (erroUpdateUser && erroUpdateUser.message?.includes('column')) {
          const fallback = { ...dadosUsuario }
          delete fallback.pagamento_preferido
          delete fallback.cartao_salvo
          const resFb = await supabaseDb.from('usuarios').update(fallback).eq('id', user.id)
          erroUpdateUser = resFb.error
        }

        if (erroUpdateUser) {
          return NextResponse.json(
            { erro: `Erro ao atualizar dados do comprador: ${erroUpdateUser.message}` },
            { status: 400 }
          )
        }
      } else {
        let { error: erroInsertUser } = await supabaseDb.from('usuarios').insert({
          id: user.id,
          ...dadosUsuario,
        })

        if (erroInsertUser && erroInsertUser.message?.includes('column')) {
          const fallback: Record<string, unknown> = { id: user.id, ...dadosUsuario }
          delete fallback.pagamento_preferido
          delete fallback.cartao_salvo
          const resFb = await supabaseDb.from('usuarios').insert(fallback)
          erroInsertUser = resFb.error
        }

        if (erroInsertUser) {
          return NextResponse.json(
            { erro: `Erro ao cadastrar comprador: ${erroInsertUser.message}` },
            { status: 400 }
          )
        }
      }

      if (body.salvarPreferencias && !isRetiradaLoja && cepLimpo.length === 8 && body.endereco.logradouro.trim()) {
        const payloadEndereco = {
          usuario_id: user.id,
          cep: cepLimpo,
          logradouro: body.endereco.logradouro.trim(),
          numero: body.endereco.numero.trim(),
          complemento: body.endereco.complemento ? body.endereco.complemento.trim() : null,
          bairro: body.endereco.bairro.trim(),
          cidade: body.endereco.cidade.trim(),
          estado: body.endereco.estado.trim().toUpperCase(),
          endereco_padrao: true,
        }

        if (body.enderecoId) {
          await supabaseDb
            .from('enderecos')
            .update(payloadEndereco)
            .eq('id', body.enderecoId)
            .eq('usuario_id', user.id)
        } else {
          await supabaseDb.from('enderecos').insert(payloadEndereco)
        }
      }
    }

    // 2. Resolve UUIDs de variacoes_produto
    const itensResolvidos: Array<{
      variacao_id: string
      quantidade: number
      preco_unitario: number
      valor_total: number
    }> = []

    for (const item of body.itens) {
      let varId = String(item.variacaoId || '')
      if (!varId) {
        const idStr = String(item.id || '')
        if (idStr.length === 73 && idStr[36] === '-') {
          varId = idStr.slice(37)
        } else {
          varId = idStr
        }
      }

      const { data: varExistente } = await supabaseDb
        .from('variacoes_produto')
        .select('id')
        .eq('id', varId)
        .maybeSingle()

      if (!varExistente) {
        const prodIdBusca = String(item.produtoId || varId)
        const { data: varPorProduto } = await supabaseDb
          .from('variacoes_produto')
          .select('id')
          .eq('produto_id', prodIdBusca)
          .limit(1)
          .maybeSingle()

        if (varPorProduto?.id) {
          varId = varPorProduto.id
        }
      }

      const precoUnit = Number(item.preco.toFixed(2))
      const qtd = Math.max(1, item.quantidade)

      itensResolvidos.push({
        variacao_id: varId,
        quantidade: qtd,
        preco_unitario: precoUnit,
        valor_total: Number((precoUnit * qtd).toFixed(2)),
      })
    }

    // 3. Cria o pedido (com usuario_id = user?.id ?? null e token_rastreio único)
    const agoraIso = new Date().toISOString()
    const tokenRastreio = crypto.randomUUID()
    const gatewayFallbackId = `GW-${Date.now()}-${Math.floor(Math.random() * 1000)}`
    const ipCliente = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'client-web'

    const payloadPedidoBase = {
      usuario_id: user ? user.id : null,
      token_rastreio: tokenRastreio,
      endereco_entrega: {
        tipo_checkout: user ? 'autenticado' : 'visitante',
        cliente_nome: body.nomeCompleto,
        cliente_cpf: cpfLimpo,
        cliente_telefone: telefoneLimpo,
        cliente_email: emailCliente,
        cep: cepLimpo || (isRetiradaLoja ? '32604165' : ''),
        logradouro: body.endereco.logradouro.trim() || (isRetiradaLoja ? 'R. do Rosário (Retirada na Loja)' : ''),
        numero: body.endereco.numero.trim() || (isRetiradaLoja ? '581' : ''),
        complemento: body.endereco.complemento ? body.endereco.complemento.trim() : null,
        bairro: body.endereco.bairro.trim() || (isRetiradaLoja ? 'Angola' : ''),
        cidade: body.endereco.cidade.trim() || (isRetiradaLoja ? 'Betim' : ''),
        estado: body.endereco.estado.trim().toUpperCase() || (isRetiradaLoja ? 'MG' : ''),
        retirada_loja: isRetiradaLoja,
        ...(body.endereco.modalidade_entrega
          ? {
              modalidade_entrega: body.endereco.modalidade_entrega,
              prazo_estimado: body.endereco.prazo_estimado,
            }
          : {}),
      },
      status: 'aguardando_pagamento',
      valor_subtotal: Number(body.subtotal.toFixed(2)),
      valor_frete: Number(body.valorFrete.toFixed(2)),
      valor_total: Number(body.valorTotal.toFixed(2)),
      metodo_pagamento: body.metodoPagamento,
      id_transacao_gateway: gatewayFallbackId,
      aceite_termo_maioridade: true,
      ip_cliente: ipCliente,
      termo_aceito_em: agoraIso,
    }

    let { data: novoPedido, error: erroPedido } = await supabaseDb
      .from('pedidos')
      .insert(payloadPedidoBase)
      .select('id, token_rastreio')
      .single()

    // Fallback caso a coluna token_rastreio ainda não tenha sido aplicada via migration
    if (erroPedido && erroPedido.message?.includes('token_rastreio')) {
      const semToken = { ...payloadPedidoBase }
      delete (semToken as Record<string, unknown>).token_rastreio
      const resFb = await supabaseDb
        .from('pedidos')
        .insert(semToken)
        .select('id')
        .single()
      novoPedido = resFb.data ? { id: resFb.data.id, token_rastreio: '' } : null
      erroPedido = resFb.error
    }

    if (erroPedido || !novoPedido) {
      return NextResponse.json(
        { erro: erroPedido?.message || 'Não foi possível registrar o pedido.' },
        { status: 400 }
      )
    }

    const tokenRastreioFinal = novoPedido.token_rastreio || undefined

    const payloadItensPedido = itensResolvidos.map((ir) => ({
      pedido_id: novoPedido.id,
      variacao_id: ir.variacao_id,
      quantidade: ir.quantidade,
      preco_unitario: ir.preco_unitario,
      valor_total: ir.valor_total,
    }))

    const { error: erroItens } = await supabaseDb.from('itens_pedido').insert(payloadItensPedido)
    if (erroItens) {
      await supabaseDb.from('pedidos').delete().eq('id', novoPedido.id)
      return NextResponse.json(
        { erro: `Erro ao registrar itens do pedido: ${erroItens.message}` },
        { status: 400 }
      )
    }

    // 4. Processa cobrança no Mercado Pago
    const partesNome = body.nomeCompleto.split(/\s+/).filter(Boolean)
    const firstName = partesNome[0] || 'Cliente'
    const lastName = partesNome.slice(1).join(' ') || 'Sonho Lucido'

    const payerMp = {
      email: emailCliente,
      first_name: firstName,
      last_name: lastName,
      identification: {
        type: 'CPF',
        number: cpfLimpo,
      },
      address: {
        zip_code: (cepLimpo || '32604165').padStart(8, '0'),
        street_name: body.endereco.logradouro.trim() || 'R. do Rosário',
        street_number: body.endereco.numero.trim() || '581',
        neighborhood: body.endereco.bairro.trim() || 'Angola',
        city: body.endereco.cidade.trim() || 'Betim',
        federal_unit: body.endereco.estado.trim().toUpperCase() || 'MG',
      },
    }

    const descricaoPedido = `Pedido #${novoPedido.id.slice(0, 8).toUpperCase()} - Tabacaria Sonho Lúcido`

    if (mpAccessToken) {
      // A) PIX Mercado Pago
      if (body.metodoPagamento === 'pix') {
        const resMP = await fetch('https://api.mercadopago.com/v1/payments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${mpAccessToken}`,
            'X-Idempotency-Key': `pix-${novoPedido.id}`,
          },
          body: JSON.stringify({
            transaction_amount: Number(body.valorTotal.toFixed(2)),
            description: descricaoPedido,
            payment_method_id: 'pix',
            external_reference: novoPedido.id,
            payer: payerMp,
          }),
        })

        const dataMP = await resMP.json()

        if (!resMP.ok || !dataMP.point_of_interaction?.transaction_data?.qr_code) {
          await supabaseDb.from('itens_pedido').delete().eq('pedido_id', novoPedido.id)
          await supabaseDb.from('pedidos').delete().eq('id', novoPedido.id)
          return NextResponse.json(
            {
              erro:
                dataMP?.message ||
                'Não foi possível gerar o PIX no Mercado Pago. Verifique os dados e tente novamente.',
            },
            { status: 400 }
          )
        }

        await supabaseDb
          .from('pedidos')
          .update({ id_transacao_gateway: String(dataMP.id) })
          .eq('id', novoPedido.id)

        return NextResponse.json({
          pedidoId: novoPedido.id,
          tokenRastreio: tokenRastreioFinal,
          statusPedido: 'aguardando_pagamento',
          codigoPix: dataMP.point_of_interaction.transaction_data.qr_code,
          qrCodePixBase64: dataMP.point_of_interaction.transaction_data.qr_code_base64 || '',
        })
      }

      // B) Boleto Bancário Registrado Mercado Pago
      if (body.metodoPagamento === 'boleto') {
        const resMP = await fetch('https://api.mercadopago.com/v1/payments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${mpAccessToken}`,
            'X-Idempotency-Key': `boleto-${novoPedido.id}`,
          },
          body: JSON.stringify({
            transaction_amount: Number(body.valorTotal.toFixed(2)),
            description: descricaoPedido,
            payment_method_id: 'bolbradesco',
            external_reference: novoPedido.id,
            payer: payerMp,
          }),
        })

        const dataMP = await resMP.json()

        if (!resMP.ok || !dataMP.id) {
          await supabaseDb.from('itens_pedido').delete().eq('pedido_id', novoPedido.id)
          await supabaseDb.from('pedidos').delete().eq('id', novoPedido.id)
          return NextResponse.json(
            {
              erro:
                dataMP?.message ||
                'Não foi possível emitir o boleto no Mercado Pago. Confira CPF e endereço e tente novamente.',
            },
            { status: 400 }
          )
        }

        const boletoUrl = dataMP.transaction_details?.external_resource_url || ''
        const linhaDigitavelBoleto =
          dataMP.barcode?.content ||
          dataMP.transaction_details?.digitable_line ||
          dataMP.transaction_details?.verification_code ||
          ''
        const boletoVencimento = dataMP.date_of_expiration || null

        await supabaseDb
          .from('pedidos')
          .update({ id_transacao_gateway: String(dataMP.id) })
          .eq('id', novoPedido.id)

        return NextResponse.json({
          pedidoId: novoPedido.id,
          tokenRastreio: tokenRastreioFinal,
          statusPedido: 'aguardando_pagamento',
          linhaDigitavelBoleto,
          boletoUrl,
          boletoVencimento,
        })
      }

      // C) Cartão de Crédito Mercado Pago
      if (body.metodoPagamento === 'cartao_credito') {
        if (!body.cardToken) {
          await supabaseDb.from('itens_pedido').delete().eq('pedido_id', novoPedido.id)
          await supabaseDb.from('pedidos').delete().eq('id', novoPedido.id)
          return NextResponse.json(
            { erro: 'Token de segurança do cartão não gerado. Verifique os dados do cartão.' },
            { status: 400 }
          )
        }

        const resMP = await fetch('https://api.mercadopago.com/v1/payments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${mpAccessToken}`,
            'X-Idempotency-Key': `card-${novoPedido.id}`,
          },
          body: JSON.stringify({
            transaction_amount: Number(body.valorTotal.toFixed(2)),
            token: body.cardToken,
            description: descricaoPedido,
            installments: body.installments,
            payment_method_id: body.paymentMethodId,
            external_reference: novoPedido.id,
            payer: {
              email: emailCliente,
              identification: {
                type: 'CPF',
                number: cpfLimpo,
              },
            },
          }),
        })

        const dataMP = await resMP.json()

        if (!resMP.ok || dataMP.status === 'rejected') {
          await supabaseDb.from('itens_pedido').delete().eq('pedido_id', novoPedido.id)
          await supabaseDb.from('pedidos').delete().eq('id', novoPedido.id)

          const detalhe = String(dataMP?.status_detail || '')
          const msgAmigavel =
            ERROS_CARTAO_MP[detalhe] ||
            dataMP?.message ||
            'Pagamento recusado pela operadora do cartão. Tente outro cartão ou PIX.'

          return NextResponse.json({ erro: msgAmigavel }, { status: 400 })
        }

        const statusFinal = dataMP.status === 'approved' ? 'pago' : 'aguardando_pagamento'

        await supabaseDb
          .from('pedidos')
          .update({
            status: statusFinal,
            id_transacao_gateway: String(dataMP.id),
          })
          .eq('id', novoPedido.id)

        if (statusFinal === 'pago') {
          await sincronizarEstoquePedido(supabaseDb, novoPedido.id, 'aguardando_pagamento', 'pago')
        }

        return NextResponse.json({
          pedidoId: novoPedido.id,
          tokenRastreio: tokenRastreioFinal,
          statusPedido: statusFinal,
        })
      }
    }

    return NextResponse.json({
      pedidoId: novoPedido.id,
      tokenRastreio: tokenRastreioFinal,
      statusPedido: body.metodoPagamento === 'cartao_credito' ? 'confirmado' : 'aguardando_pagamento',
      codigoPix: '',
      qrCodePixBase64: '',
      linhaDigitavelBoleto: '',
      boletoUrl: '',
    })
  } catch (err: unknown) {
    const mensagemErro =
      err instanceof Error ? err.message : 'Erro interno ao finalizar pedido.'
    return NextResponse.json({ erro: mensagemErro }, { status: 500 })
  }
}