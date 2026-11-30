import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import {
  CheckCircle2,
  Clock,
  Package,
  Truck,
  Store,
  ShoppingBag,
  ArrowLeft,
  ShieldCheck,
  CreditCard,
  QrCode,
  FileText,
  XCircle,
  ExternalLink,
} from 'lucide-react'

export const metadata: Metadata = {
  title: 'Acompanhar Pedido | Tabacaria Sonho Lúcido',
  description: 'Acompanhe o status do seu pedido em tempo real.',
  robots: {
    index: false,
    follow: false,
  },
}

interface PageProps {
  params: Promise<{ token: string }>
}

interface EnderecoEntregaJson {
  cliente_nome?: string
  cliente_cpf?: string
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
  rastreio_entrega_url?: string | null
}

interface ItemPedidoExibicao {
  id: string
  quantidade: number
  precoUnitario: number
  valorTotal: number
  nomeProduto: string
  nomeVariacao: string | null
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const ETAPAS_STATUS: Array<{ chave: string; label: string; descricao: string }> = [
  {
    chave: 'aguardando_pagamento',
    label: 'Pedido Recebido',
    descricao: 'Aguardando confirmação do pagamento.',
  },
  {
    chave: 'pago',
    label: 'Pagamento Confirmado',
    descricao: 'Pagamento aprovado e enviado para separação.',
  },
  {
    chave: 'em_separacao',
    label: 'Em Separação',
    descricao: 'Nossa equipe está preparando os itens do seu pedido.',
  },
  {
    chave: 'saiu_para_entrega',
    label: 'Em Rota / Pronto na Loja',
    descricao: 'Entregador acionado ou disponível para retirada no balcão.',
  },
  {
    chave: 'entregue',
    label: 'Concluído',
    descricao: 'Pedido entregue com sucesso.',
  },
]

function obterIndiceEtapa(status: string): number {
  const s = status.toLowerCase()
  if (s === 'aguardando_pagamento' || s === 'pendente') return 0
  if (s === 'pago' || s === 'confirmado' || s === 'aprovado') return 1
  if (s === 'em_separacao' || s === 'preparando') return 2
  if (s === 'saiu_para_entrega' || s === 'pronto_retirada' || s === 'enviado') return 3
  if (s === 'entregue' || s === 'concluido' || s === 'finalizado') return 4
  return 1
}

function mascararCpf(cpf?: string): string {
  const nums = String(cpf || '').replace(/\D/g, '')
  if (nums.length !== 11) return '***.***.***-**'
  return `***.${nums.slice(3, 6)}.***-${nums.slice(9, 11)}`
}

async function PedidoPublicoPageConteudo({ params }: PageProps) {
  const { token } = await params

  if (!token || !UUID_REGEX.test(token)) {
    notFound()
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    notFound()
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { data: pedido, error: erroPedido } = await supabaseAdmin
    .from('pedidos')
    .select(
      'id, status, valor_subtotal, valor_frete, valor_total, metodo_pagamento, endereco_entrega, criado_em, token_rastreio'
    )
    .eq('token_rastreio', token)
    .maybeSingle()

  if (erroPedido || !pedido) {
    notFound()
  }

  const { data: itensRaw } = await supabaseAdmin
    .from('itens_pedido')
    .select('id, variacao_id, quantidade, preco_unitario, valor_total')
    .eq('pedido_id', pedido.id)

  const variacaoIds = Array.from(
    new Set((itensRaw || []).map((it) => String(it.variacao_id)).filter(Boolean))
  )

  const mapaNomes = new Map<string, { produto: string; variacao: string | null }>()

  if (variacaoIds.length > 0) {
    const { data: variacoes } = await supabaseAdmin
      .from('variacoes_produto')
      .select('id, nome, produto_id')
      .in('id', variacaoIds)

    const produtoIds = Array.from(
      new Set((variacoes || []).map((v) => String(v.produto_id)).filter(Boolean))
    )

    const mapaProdutos = new Map<string, string>()
    if (produtoIds.length > 0) {
      const { data: produtos } = await supabaseAdmin
        .from('produtos')
        .select('id, nome')
        .in('id', produtoIds)

      for (const p of produtos || []) {
        mapaProdutos.set(String(p.id), String(p.nome))
      }
    }

    for (const v of variacoes || []) {
      const nomeProd = mapaProdutos.get(String(v.produto_id)) || 'Produto'
      const nomeVar = v.nome && String(v.nome).toLowerCase() !== 'padrão' ? String(v.nome) : null
      mapaNomes.set(String(v.id), { produto: nomeProd, variacao: nomeVar })
    }
  }

  const itens: ItemPedidoExibicao[] = (itensRaw || []).map((it) => {
    const info = mapaNomes.get(String(it.variacao_id))
    return {
      id: String(it.id),
      quantidade: Number(it.quantidade) || 1,
      precoUnitario: Number(it.preco_unitario) || 0,
      valorTotal: Number(it.valor_total) || 0,
      nomeProduto: info?.produto || 'Item do Pedido',
      nomeVariacao: info?.variacao || null,
    }
  })

  const endereco = (pedido.endereco_entrega || {}) as EnderecoEntregaJson
  const statusAtual = String(pedido.status || 'aguardando_pagamento')
  const isCancelado = statusAtual === 'cancelado' || statusAtual === 'recusado'
  const etapaAtualIndex = obterIndiceEtapa(statusAtual)
  const isRetiradaLoja = Boolean(endereco.retirada_loja)
  const rastreioUrl = endereco.rastreio_entrega_url || null

  const dataFormatada = pedido.criado_em
    ? new Date(pedido.criado_em).toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : ''

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/catalog"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#F2D091]/80 hover:text-[#F2F2F2] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar ao Catálogo
        </Link>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F2D091]/20 bg-[#1F2120] px-3.5 py-1 text-[11px] font-bold text-[#F2D091]/85">
          <ShieldCheck className="h-3.5 w-3.5 text-[#F2A71B]" /> Acompanhamento Seguro
        </span>
      </div>

      <div className="rounded-3xl border border-[#F2D091]/20 bg-[#23402F] p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F2D091]/15 pb-5">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#F2A71B]">
              Pedido #{String(pedido.id).slice(0, 8).toUpperCase()}
            </span>
            <h1 className="text-2xl font-black text-[#F2F2F2]">Status do Seu Pedido</h1>
            {dataFormatada && (
              <p className="text-xs text-[#F2D091]/75">Realizado em {dataFormatada}</p>
            )}
          </div>

          <div className="rounded-2xl border border-[#F2D091]/20 bg-[#1F2120] px-4 py-3 text-left sm:text-right">
            <p className="text-[10px] font-bold uppercase text-[#F2D091]/70">Total do Pedido</p>
            <p className="text-xl font-black text-[#F2A71B]">
              R$ {(Number(pedido.valor_total) || 0).toFixed(2)}
            </p>
          </div>
        </div>

        {isCancelado ? (
          <div className="flex items-center gap-3 rounded-2xl border border-red-500/40 bg-red-500/15 p-4 text-xs text-red-200">
            <XCircle className="h-6 w-6 text-red-400 shrink-0" />
            <div>
              <p className="font-black uppercase text-red-300">Pedido Cancelado</p>
              <p className="text-[11px] mt-0.5">
                Este pedido foi cancelado ou expirou o prazo de pagamento. Caso precise, realize um novo pedido no catálogo.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            {ETAPAS_STATUS.map((etapa, idx) => {
              const concluida = idx <= etapaAtualIndex
              const atual = idx === etapaAtualIndex
              return (
                <div
                  key={etapa.chave}
                  className={`rounded-2xl border p-3.5 transition-all ${
                    atual
                      ? 'border-[#F2A71B] bg-[#F2A71B]/15'
                      : concluida
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : 'border-[#F2D091]/15 bg-[#1F2120]/80 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {concluida ? (
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${atual ? 'text-[#F2A71B]' : 'text-emerald-400'}`}
                      />
                    ) : (
                      <Clock className="h-4 w-4 shrink-0 text-[#F2D091]/50" />
                    )}
                    <span
                      className={`text-xs font-extrabold ${
                        atual ? 'text-[#F2A71B]' : concluida ? 'text-emerald-300' : 'text-[#F2F2F2]'
                      }`}
                    >
                      {etapa.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#F2D091]/80 mt-1.5 leading-snug">
                    {etapa.descricao}
                  </p>
                </div>
              )
            })}
          </div>
        )}

        {rastreioUrl && !isCancelado && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#F2A71B]/40 bg-[#F2A71B]/15 p-4">
            <div className="space-y-0.5">
              <p className="text-xs font-black uppercase text-[#F2A71B]">
                Entregador a Caminho!
              </p>
              <p className="text-[11px] text-[#F2F2F2]/90">
                A loja já despachou sua encomenda. Acompanhe o trajeto em tempo real:
              </p>
            </div>
            <a
              href={rastreioUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F2911B] px-4 py-2.5 text-xs font-extrabold uppercase text-[#1F2120] hover:bg-[#F2A71B] transition-colors shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Acompanhar Entregador ao Vivo
            </a>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[#F2D091]/15 bg-[#1F2120] p-5 space-y-3">
            <h2 className="text-xs font-black uppercase tracking-wider text-[#F2A71B]">
              Resumo do Comprador & Pagamento
            </h2>
            <div className="space-y-1.5 text-xs text-[#F2F2F2]/90">
              <p>
                <span className="text-[#F2D091]/70">Cliente:</span>{' '}
                <strong>{endereco.cliente_nome || 'Cliente'}</strong>
              </p>
              <p>
                <span className="text-[#F2D091]/70">CPF:</span> {mascararCpf(endereco.cliente_cpf)}
              </p>
              <p className="flex items-center gap-1.5 pt-1">
                <span className="text-[#F2D091]/70">Forma de Pagamento:</span>
                <span className="inline-flex items-center gap-1 font-bold text-[#F2A71B]">
                  {pedido.metodo_pagamento === 'pix' && (
                    <>
                      <QrCode className="h-3.5 w-3.5" /> PIX
                    </>
                  )}
                  {pedido.metodo_pagamento === 'cartao_credito' && (
                    <>
                      <CreditCard className="h-3.5 w-3.5" /> Cartão de Crédito
                    </>
                  )}
                  {pedido.metodo_pagamento === 'boleto' && (
                    <>
                      <FileText className="h-3.5 w-3.5" /> Boleto Bancário
                    </>
                  )}
                </span>
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#F2D091]/15 bg-[#1F2120] p-5 space-y-3">
            <h2 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#F2A71B]">
              {isRetiradaLoja ? <Store className="h-4 w-4" /> : <Truck className="h-4 w-4" />}
              {isRetiradaLoja ? 'Retirada na Loja' : 'Endereço de Entrega'}
            </h2>
            <div className="space-y-1 text-xs text-[#F2F2F2]/90">
              {endereco.modalidade_entrega && (
                <p className="font-bold text-emerald-300">
                  {endereco.modalidade_entrega}
                  {endereco.prazo_estimado ? ` • ${endereco.prazo_estimado}` : ''}
                </p>
              )}
              <p>
                {endereco.logradouro}
                {endereco.numero ? `, ${endereco.numero}` : ''}
                {endereco.complemento ? ` - ${endereco.complemento}` : ''}
              </p>
              <p className="text-[#F2D091]/80">
                {endereco.bairro ? `${endereco.bairro} • ` : ''}
                {endereco.cidade}/{endereco.estado}
                {endereco.cep ? ` • CEP ${endereco.cep}` : ''}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#F2D091]/15 bg-[#1F2120] p-5 space-y-4">
          <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#F2A71B]">
            <Package className="h-4 w-4" /> Itens do Pedido
          </h2>

          <div className="divide-y divide-[#F2D091]/10">
            {itens.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#23402F]/50 border border-[#F2D091]/15">
                    <ShoppingBag className="h-4 w-4 text-[#F2A71B]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#F2F2F2] truncate">{item.nomeProduto}</p>
                    <p className="text-[11px] text-[#F2D091]/75">
                      {item.nomeVariacao ? `${item.nomeVariacao} • ` : ''}
                      {item.quantidade}x R$ {item.precoUnitario.toFixed(2)}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-[#F2A71B] shrink-0">
                  R$ {item.valorTotal.toFixed(2)}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-[#F2D091]/15 pt-3 space-y-1.5 text-xs">
            <div className="flex justify-between text-[#F2D091]/80">
              <span>Subtotal</span>
              <span>R$ {(Number(pedido.valor_subtotal) || 0).toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-[#F2D091]/80">
              <span>Frete</span>
              <span>
                {(Number(pedido.valor_frete) || 0) === 0
                  ? 'Grátis'
                  : `R$ ${(Number(pedido.valor_frete) || 0).toFixed(2)}`}
              </span>
            </div>
            <div className="flex justify-between text-sm font-black text-[#F2F2F2] pt-1">
              <span>Total</span>
              <span className="text-[#F2A71B]">R$ {(Number(pedido.valor_total) || 0).toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Page(props: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#181A19] flex items-center justify-center text-[#F2D091]">
          Carregando pedido...
        </div>
      }
    >
      <PedidoPublicoPageConteudo {...props} />
    </Suspense>
  )
}