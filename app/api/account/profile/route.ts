import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getClients(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  const authHeader = request.headers.get('Authorization') || ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()

  const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey)
  const supabaseDb = serviceRoleKey
    ? createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : createClient(supabaseUrl, supabaseAnonKey, {
        ...(token ? { global: { headers: { Authorization: `Bearer ${token}` } } } : {}),
        auth: { autoRefreshToken: false, persistSession: false },
      })

  return { token, supabaseAuth, supabaseDb }
}

export async function GET(request: Request) {
  try {
    const { token, supabaseAuth, supabaseDb } = getClients(request)
    if (!token) {
      return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 })
    }

    const {
      data: { user },
      error: authError,
    } = await supabaseAuth.auth.getUser(token)

    if (authError || !user) {
      return NextResponse.json({ erro: 'Sessão inválida.' }, { status: 401 })
    }

    let usuario: Record<string, unknown> | null = null
    const resCompleto = await supabaseDb
      .from('usuarios')
      .select('id, email, nome_completo, cpf, telefone, data_nascimento, pagamento_preferido, cartao_salvo')
      .eq('id', user.id)
      .maybeSingle()

    if (resCompleto.error && resCompleto.error.message?.includes('column')) {
      const resBasico = await supabaseDb
        .from('usuarios')
        .select('id, email, nome_completo, cpf, telefone, data_nascimento')
        .eq('id', user.id)
        .maybeSingle()
      usuario = resBasico.data
    } else {
      usuario = resCompleto.data
    }

    const { data: enderecos } = await supabaseDb
      .from('enderecos')
      .select('*')
      .eq('usuario_id', user.id)
      .order('endereco_padrao', { ascending: false })
      .limit(1)

    return NextResponse.json({
      usuario: usuario || {
        id: user.id,
        email: user.email || '',
        nome_completo: user.user_metadata?.full_name || '',
      },
      endereco: enderecos && enderecos.length > 0 ? enderecos[0] : null,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao carregar perfil.'
    return NextResponse.json({ erro: msg }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { token, supabaseAuth, supabaseDb } = getClients(request)
    if (!token) {
      return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 })
    }

    const {
      data: { user },
      error: authError,
    } = await supabaseAuth.auth.getUser(token)

    if (authError || !user) {
      return NextResponse.json({ erro: 'Sessão inválida.' }, { status: 401 })
    }

    const body = await request.json()
    const nomeCompleto = String(body?.nomeCompleto || '').trim()
    const cpfLimpo = String(body?.cpf || '').replace(/\D/g, '')
    const telefoneLimpo = String(body?.telefone || '').replace(/\D/g, '')
    const pagamentoPreferido = String(body?.pagamentoPreferido || 'pix')
    const removerCartao = Boolean(body?.removerCartao)
    const cartaoSalvo = removerCartao ? null : body?.cartaoSalvo ?? undefined
    const endereco = body?.endereco || null

    const { data: existente } = await supabaseDb
      .from('usuarios')
      .select('id, data_nascimento')
      .eq('id', user.id)
      .maybeSingle()

    const payloadUsuario: Record<string, unknown> = {
      email: user.email || '',
      nome_completo: nomeCompleto,
      cpf: cpfLimpo,
      telefone: telefoneLimpo,
      data_nascimento: existente?.data_nascimento || '2000-01-01',
      pagamento_preferido: pagamentoPreferido,
    }

    if (cartaoSalvo !== undefined) {
      payloadUsuario.cartao_salvo = cartaoSalvo
    }

    if (existente) {
      let { error: errUpd } = await supabaseDb
        .from('usuarios')
        .update(payloadUsuario)
        .eq('id', user.id)

      if (errUpd && errUpd.message?.includes('column')) {
        const fallback = { ...payloadUsuario }
        delete fallback.pagamento_preferido
        delete fallback.cartao_salvo
        const resFb = await supabaseDb.from('usuarios').update(fallback).eq('id', user.id)
        errUpd = resFb.error
      }

      if (errUpd) {
        return NextResponse.json({ erro: errUpd.message }, { status: 400 })
      }
    } else {
      let { error: errIns } = await supabaseDb
        .from('usuarios')
        .insert({ id: user.id, ...payloadUsuario })

      if (errIns && errIns.message?.includes('column')) {
        const fallback = { id: user.id, ...payloadUsuario }
        delete (fallback as Record<string, unknown>).pagamento_preferido
        delete (fallback as Record<string, unknown>).cartao_salvo
        const resFb = await supabaseDb.from('usuarios').insert(fallback)
        errIns = resFb.error
      }

      if (errIns) {
        return NextResponse.json({ erro: errIns.message }, { status: 400 })
      }
    }

    // Salva ou atualiza o endereço padrão, se preenchido
    let enderecoIdSalvo: string | null = body?.enderecoId || null
    if (endereco && String(endereco.cep || '').replace(/\D/g, '').length === 8) {
      const payloadEndereco = {
        usuario_id: user.id,
        cep: String(endereco.cep || '').replace(/\D/g, ''),
        logradouro: String(endereco.logradouro || '').trim(),
        numero: String(endereco.numero || '').trim(),
        complemento: endereco.complemento ? String(endereco.complemento).trim() : null,
        bairro: String(endereco.bairro || '').trim(),
        cidade: String(endereco.cidade || '').trim(),
        estado: String(endereco.estado || '').trim().toUpperCase(),
        endereco_padrao: true,
      }

      if (enderecoIdSalvo) {
        await supabaseDb
          .from('enderecos')
          .update(payloadEndereco)
          .eq('id', enderecoIdSalvo)
          .eq('usuario_id', user.id)
      } else {
        const { data: endExistente } = await supabaseDb
          .from('enderecos')
          .select('id')
          .eq('usuario_id', user.id)
          .limit(1)
          .maybeSingle()

        if (endExistente?.id) {
          enderecoIdSalvo = endExistente.id
          await supabaseDb
            .from('enderecos')
            .update(payloadEndereco)
            .eq('id', endExistente.id)
        } else {
          const { data: novoEnd } = await supabaseDb
            .from('enderecos')
            .insert(payloadEndereco)
            .select('id')
            .single()
          if (novoEnd?.id) enderecoIdSalvo = novoEnd.id
        }
      }
    }

    return NextResponse.json({ ok: true, enderecoId: enderecoIdSalvo })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao salvar perfil.'
    return NextResponse.json({ erro: msg }, { status: 500 })
  }
}
