import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const MINIMO_ENTREGA_APP = 10.0
const MINIMO_ENTREGA_CORREIOS = 100.0

interface ItemFrete {
  id?: string | number
  produtoId?: string | number
  variacaoId?: string | number
  quantidade: number
  precoUnitario?: number
  preco?: number
}

interface OpcaoFreteCalculada {
  id: string
  nome: string
  valor: number
  tempo: string
  tipo: 'Local' | 'Nacional'
  empresa: string
}

const CEP_ORIGEM_LOJA = '32600000'
const ENDERECO_ORIGEM_LOJA = 'Av. Juscelino Kubitschek, Betim - MG, 32600-000, Brasil'

// 1. Autenticação OAuth 2.0 na Uber Direct API
async function obterTokenUberDirect(): Promise<string | null> {
  const clientId = process.env.UBER_CLIENT_ID
  const clientSecret = process.env.UBER_CLIENT_SECRET

  if (!clientId || !clientSecret) return null

  try {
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

    const data = await res.json()
    return data.access_token || null
  } catch (error) {
    console.error('Erro ao autenticar na Uber Direct API:', error)
    return null
  }
}

// 2. Cotação em Tempo Real via Uber Direct API (Delivery Quotes)
async function cotarUberDirect(
  enderecoDestino: string,
  cepDestino: string
): Promise<{ valor: number; tempo: string } | null> {
  const customerId = process.env.UBER_CUSTOMER_ID
  const token = await obterTokenUberDirect()

  if (!customerId || !token) return null

  try {
    const res = await fetch(
      `https://api.uber.com/v1/customers/${customerId}/delivery_quotes`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          pickup_address: JSON.stringify({
            street_address: [ENDERECO_ORIGEM_LOJA],
            zip_code: CEP_ORIGEM_LOJA,
            country: 'BR',
          }),
          dropoff_address: JSON.stringify({
            street_address: [enderecoDestino],
            zip_code: cepDestino,
            country: 'BR',
          }),
        }),
      }
    )

    const data = await res.json()

    if (data.fee) {
      // O valor retornado pela API da Uber vem em centavos (ex: 1850 = R$ 18.50)
      const valorReais = data.fee / 100
      const duracaoMinutos = data.estimated_eta || 40
      return {
        valor: valorReais,
        tempo: `Entrega em até ${duracaoMinutos} min`,
      }
    }
  } catch (error) {
    console.error('Erro ao consultar cotação Uber Direct:', error)
  }

  return null
}

// 3. Cotação em Tempo Real via 99Entrega API (99App)
async function cotar99Entrega(
  cidade: string,
  bairro: string
): Promise<{ valor: number; tempo: string } | null> {
  const appKey = process.env.NOVENOVE_APP_KEY
  const appSecret = process.env.NOVENOVE_APP_SECRET

  if (!appKey || !appSecret) return null

  try {
    const res = await fetch('https://openapi.99app.com/v1/delivery/quote', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Key': appKey,
        'X-App-Secret': appSecret,
      },
      body: JSON.stringify({
        origin: { zip_code: CEP_ORIGEM_LOJA, city: 'Betim', state: 'MG' },
        destination: { city: cidade, district: bairro },
      }),
    })

    const data = await res.json()

    if (data.data?.price) {
      return {
        valor: data.data.price / 100,
        tempo: `Entrega em até ${data.data.duration || 45} min`,
      }
    }
  } catch (error) {
    console.error('Erro ao consultar cotação 99Entrega API:', error)
  }

  return null
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { cepDestino, itens = [] }: { cepDestino: string; itens?: ItemFrete[] } = body

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    const supabaseClient =
      supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null

    let subtotalProdutos = 0
    let todosPermitemApp = true
    let todosPermitemCorreios = true
    const itensBloqueadosApp: string[] = []
    const itensBloqueadosCorreios: string[] = []

    if (Array.isArray(itens) && itens.length > 0) {
      for (const item of itens) {
        const qtd = Math.max(1, Number(item.quantidade) || 1)
        let precoUnit = Number(item.precoUnitario ?? item.preco ?? 0) || 0
        let permiteApp = true
        let permiteCorreios = true
        let nomeItem = String(item.id || 'Item')

        if (supabaseClient) {
          let produtoIdBusca = item.produtoId ? String(item.produtoId) : ''
          const varIdBusca = item.variacaoId ? String(item.variacaoId) : ''

          if (varIdBusca) {
            const { data: varData } = await supabaseClient
              .from('variacoes_produto')
              .select('produto_id, preco, preco_promocional, nome_variacao')
              .eq('id', varIdBusca)
              .maybeSingle()

            if (varData) {
              if (!produtoIdBusca && varData.produto_id) {
                produtoIdBusca = String(varData.produto_id)
              }
              const precoBanco = Number(varData.preco_promocional ?? varData.preco)
              if (!Number.isNaN(precoBanco) && precoBanco > 0) {
                precoUnit = precoBanco
              }
              if (varData.nome_variacao) {
                nomeItem = String(varData.nome_variacao)
              }
            }
          }

          if (produtoIdBusca) {
            const { data: prodData } = await supabaseClient
              .from('produtos')
              .select('nome, permite_entrega_app, permite_correios')
              .eq('id', produtoIdBusca)
              .maybeSingle()

            if (prodData) {
              if (prodData.nome) nomeItem = String(prodData.nome)
              if (prodData.permite_entrega_app === false) permiteApp = false
              if (prodData.permite_correios === false) permiteCorreios = false
            }
          }
        }

        subtotalProdutos += precoUnit * qtd
        if (!permiteApp) {
          todosPermitemApp = false
          itensBloqueadosApp.push(nomeItem)
        }
        if (!permiteCorreios) {
          todosPermitemCorreios = false
          itensBloqueadosCorreios.push(nomeItem)
        }
      }
    }

    const subtotalArredondado = Number(subtotalProdutos.toFixed(2))
    const liberaAppPorValor = subtotalArredondado >= MINIMO_ENTREGA_APP
    const liberaCorreiosPorValor = subtotalArredondado >= MINIMO_ENTREGA_CORREIOS
    const podeEntregaApp = todosPermitemApp && liberaAppPorValor
    const podeCorreios = todosPermitemCorreios && liberaCorreiosPorValor

    const restricoesFrete: Array<{
      canal: 'app' | 'correios'
      disponivel: boolean
      valorMinimo: number
      subtotalAtual: number
      motivo?: string
    }> = [
      {
        canal: 'app',
        disponivel: podeEntregaApp,
        valorMinimo: MINIMO_ENTREGA_APP,
        subtotalAtual: subtotalArredondado,
        ...(!podeEntregaApp
          ? {
              motivo: !todosPermitemApp
                ? `Entrega por app indisponível para: ${itensBloqueadosApp.join(', ')}.`
                : `Entrega por app exige mínimo de R$ ${MINIMO_ENTREGA_APP.toFixed(2)} em produtos (atual: R$ ${subtotalArredondado.toFixed(2)}).`,
            }
          : {}),
      },
      {
        canal: 'correios',
        disponivel: podeCorreios,
        valorMinimo: MINIMO_ENTREGA_CORREIOS,
        subtotalAtual: subtotalArredondado,
        ...(!podeCorreios
          ? {
              motivo: !todosPermitemCorreios
                ? `Envio pelos Correios indisponível para: ${itensBloqueadosCorreios.join(', ')}.`
                : `Envio pelos Correios exige mínimo de R$ ${MINIMO_ENTREGA_CORREIOS.toFixed(2)} em produtos (atual: R$ ${subtotalArredondado.toFixed(2)}).`,
            }
          : {}),
      },
    ]

    const cepLimpo = cepDestino ? cepDestino.replace(/\D/g, '') : ''

    if (cepLimpo.length !== 8) {
      return NextResponse.json(
        { sucesso: false, erro: 'CEP inválido. Informe 8 dígitos.' },
        { status: 400 }
      )
    }

    // Consulta endereço completo pelo CEP via ViaCEP
    const resViaCep = await fetch(`https://viacep.com.br/ws/${cepLimpo}/json/`)
    const dadosCep = await resViaCep.json()

    if (dadosCep.erro) {
      return NextResponse.json(
        { sucesso: false, erro: 'CEP não encontrado.' },
        { status: 404 }
      )
    }

    const cidadeCliente = dadosCep.localidade || ''
    const ufCliente = dadosCep.uf || ''
    const logradouroCliente = dadosCep.logradouro || ''
    const bairroCliente = dadosCep.bairro || ''

    const enderecoCompletoDestino = `${logradouroCliente}, ${bairroCliente}, ${cidadeCliente} - ${ufCliente}, ${cepLimpo}, Brasil`

    const eLocal =
      ufCliente === 'MG' &&
      ['Betim', 'Contagem', 'Belo Horizonte', 'Ibirité', 'Sarzedo'].includes(cidadeCliente)

    const opcoesFrete: OpcaoFreteCalculada[] = []

    // -------------------------------------------------------------
    // COTAÇÃO LOCAL (Uber Direct / 99Entrega / Retirada)
    // -------------------------------------------------------------
    if (eLocal) {
      if (podeEntregaApp) {
      // Tenta cotação direta na Uber Direct API
      const cotacaoUberReal = await cotarUberDirect(enderecoCompletoDestino, cepLimpo)

      if (cotacaoUberReal) {
        opcoesFrete.push({
          id: 'uber',
          nome: 'Uber Entrega (Flash Direct API)',
          valor: cotacaoUberReal.valor,
          tempo: cotacaoUberReal.tempo,
          tipo: 'Local',
          empresa: 'Uber',
        })
      } else {
        // Cotação Dinâmica com base na distância de Betim
        const valorUberEstimado = cidadeCliente === 'Betim' ? 18.5 : 27.0
        opcoesFrete.push({
          id: 'uber',
          nome: 'Uber Entrega (Flash)',
          valor: valorUberEstimado,
          tempo: 'Até 2 horas',
          tipo: 'Local',
          empresa: 'Uber',
        })
      }

      // Tenta cotação direta na 99Entrega API
      const cotacao99Real = await cotar99Entrega(cidadeCliente, bairroCliente)

      if (cotacao99Real) {
        opcoesFrete.push({
          id: '99',
          nome: '99Entrega Express (API)',
          valor: cotacao99Real.valor,
          tempo: cotacao99Real.tempo,
          tipo: 'Local',
          empresa: '99',
        })
      } else {
        // Cotação Dinâmica com base na distância de Betim
        const valor99Estimado = cidadeCliente === 'Betim' ? 15.0 : 22.5
        opcoesFrete.push({
          id: '99',
          nome: '99Entrega Express',
          valor: valor99Estimado,
          tempo: 'Até 2 horas',
          tipo: 'Local',
          empresa: '99',
        })
      }

      }

      // Retirada na loja física (sem valor mínimo)
      if (cidadeCliente === 'Betim') {
        opcoesFrete.push({
          id: 'retirada',
          nome: 'Retirada na Loja',
          valor: 0.0,
          tempo: 'Pronto em 30 min (Betim)',
          tipo: 'Local',
          empresa: 'Tabacaria Store',
        })
      }
    }

    // -------------------------------------------------------------
    // COTAÇÃO NACIONAL (Correios PAC & SEDEX via Melhor Envio / Tabela)
    // -------------------------------------------------------------
    const tokenMelhorEnvio = process.env.MELHOR_ENVIO_TOKEN

    if (podeCorreios && tokenMelhorEnvio) {
      try {
        const resMelhorEnvio = await fetch(
          'https://melhorenvio.com.br/api/v2/me/shipment/calculate',
          {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
              Authorization: `Bearer ${tokenMelhorEnvio}`,
              'User-Agent': 'TabacariaStore (contato@tabacariastore.com)',
            },
            body: JSON.stringify({
              from: { postal_code: CEP_ORIGEM_LOJA },
              to: { postal_code: cepLimpo },
              products: [
                {
                  id: 'carrinho',
                  width: 15,
                  height: 10,
                  length: 20,
                  weight: 0.5,
                  insurance_value: 50.0,
                  quantity: 1,
                },
              ],
            }),
          }
        )
        const cotacoes = await resMelhorEnvio.json()

        if (Array.isArray(cotacoes)) {
          cotacoes.forEach((c) => {
            if (!c.error && (c.name.includes('PAC') || c.name.includes('SEDEX'))) {
              opcoesFrete.push({
                id: c.name.toLowerCase().includes('sedex') ? 'sedex' : 'pac',
                nome: `Correios ${c.name}`,
                valor: parseFloat(c.price),
                tempo: `${c.delivery_time} dias úteis`,
                tipo: 'Nacional',
                empresa: 'Correios',
              })
            }
          })
        }
      } catch (error) {
        console.error('Erro na API do Melhor Envio:', error)
      }
    }

    // Tabela dinamicamente calculada por regiões do Brasil
    if (podeCorreios && !opcoesFrete.some((f) => f.id === 'pac' || f.id === 'sedex')) {
      const eSudeste = ['MG', 'SP', 'RJ', 'ES'].includes(ufCliente)
      const eSulCentro = ['PR', 'SC', 'RS', 'DF', 'GO', 'MS'].includes(ufCliente)

      const valorPac = eSudeste ? 21.9 : eSulCentro ? 29.9 : 39.9
      const valorSedex = eSudeste ? 34.9 : eSulCentro ? 48.9 : 69.9

      const prazoPac = eSudeste ? '3 a 6 dias úteis' : '7 a 12 dias úteis'
      const prazoSedex = eSudeste ? '1 a 2 dias úteis' : '3 a 5 dias úteis'

      opcoesFrete.push(
        {
          id: 'pac',
          nome: 'Correios PAC',
          valor: valorPac,
          tempo: prazoPac,
          tipo: 'Nacional',
          empresa: 'Correios',
        },
        {
          id: 'sedex',
          nome: 'Correios SEDEX',
          valor: valorSedex,
          tempo: prazoSedex,
          tipo: 'Nacional',
          empresa: 'Correios',
        }
      )
    }

    return NextResponse.json({
      sucesso: true,
      endereco: {
        logradouro: dadosCep.logradouro,
        bairro: dadosCep.bairro,
        cidade: dadosCep.localidade,
        estado: dadosCep.uf,
      },
      opcoesFrete,
      restricoesFrete,
      limitesCanais: {
        minimoApp: MINIMO_ENTREGA_APP,
        minimoCorreios: MINIMO_ENTREGA_CORREIOS,
        subtotalProdutos: subtotalArredondado,
      },
    })
  } catch (error: unknown) {
    const err = error as { message?: string }
    console.error('Erro ao processar cotação de frete:', error)
    return NextResponse.json(
      { sucesso: false, erro: err?.message || 'Falha ao calcular frete' },
      { status: 500 }
    )
  }
}