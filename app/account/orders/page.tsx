/* eslint-disable @next/next/no-img-element */
'use client'

import { useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { criarClienteSupabase } from '@/lib/supabase/client'
import {
  Package,
  Clock,
  Loader2,
  ShoppingBag,
  MapPin,
  CreditCard,
  ExternalLink,
} from 'lucide-react'

interface ItemPedidoDetalhe {
  id: string
  quantidade: number
  preco_unitario: number
  valor_total: number
  variacao?: {
    nome_variacao?: string
    imagens?: string[]
    produto?: {
      nome?: string
      marca?: string
    } | null
  } | null
}

interface PedidoCliente {
  id: string
  token_rastreio?: string | null
  status: string
  valor_subtotal?: number | null
  valor_desconto?: number | null
  valor_frete?: number | null
  valor_total: number
  metodo_pagamento: string
  criado_em: string
  endereco_entrega?: {
    logradouro?: string
    numero?: string
    bairro?: string
    cidade?: string
    estado?: string
    cep?: string
    modalidade_entrega?: string
  } | null
  itens_pedido?: ItemPedidoDetalhe[]
}

const STATUS_BADGE: Record<string, { label: string; cor: string }> = {
  aguardando_pagamento: {
    label: 'Aguardando Pagamento',
    cor: 'border-amber-500/30 bg-amber-500/15 text-amber-400',
  },
  pendente: {
    label: 'Aguardando Pagamento',
    cor: 'border-amber-500/30 bg-amber-500/15 text-amber-400',
  },
  confirmado: {
    label: 'Confirmado',
    cor: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400',
  },
  pago: {
    label: 'Pago',
    cor: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400',
  },
  concluido: {
    label: 'Concluído',
    cor: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400',
  },
  em_separacao: {
    label: 'Em Separação',
    cor: 'border-sky-500/30 bg-sky-500/15 text-sky-400',
  },
  enviado: {
    label: 'Enviado',
    cor: 'border-indigo-500/30 bg-indigo-500/15 text-indigo-400',
  },
  entregue: {
    label: 'Entregue',
    cor: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400',
  },
  cancelado: {
    label: 'Cancelado',
    cor: 'border-red-500/30 bg-red-500/15 text-red-400',
  },
}

const PAGAMENTO_LABEL: Record<string, string> = {
  pix: 'PIX Instantâneo',
  cartao_credito: 'Cartão de Crédito',
  boleto: 'Boleto Bancário',
}

export default function OrdersPage() {
  const router = useRouter()
  const [pedidos, setPedidos] = useState<PedidoCliente[]>([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    const supabase = criarClienteSupabase()

    async function buscarPedidos() {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/auth/login?redirectTo=/account/orders')
        return
      }

      const selectCompleto = `
        id,
        token_rastreio,
        status,
        valor_subtotal,
        valor_desconto,
        valor_frete,
        valor_total,
        metodo_pagamento,
        criado_em,
        endereco_entrega,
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
      `

      const selectFallback = `
        id,
        status,
        valor_subtotal,
        valor_frete,
        valor_total,
        metodo_pagamento,
        criado_em,
        endereco_entrega,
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
      `

      let resposta = await supabase
        .from('pedidos')
        .select(selectCompleto)
        .eq('usuario_id', user.id)
        .order('criado_em', { ascending: false })

      if (resposta.error) {
        resposta = await supabase
          .from('pedidos')
          .select(selectFallback)
          .eq('usuario_id', user.id)
          .order('criado_em', { ascending: false })
      }

      if (!resposta.error && resposta.data) {
        setPedidos(resposta.data as unknown as PedidoCliente[])
      }
      setCarregando(false)
    }

    buscarPedidos()
  }, [router])

  if (carregando) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#F2A71B]" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F2F2F2]">Meus Pedidos</h1>
          <p className="text-xs text-[#F2D091]/80 mt-1">
            Acompanhe o status e os detalhes de todas as suas compras
          </p>
        </div>

        <Link
          href="/catalog"
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F2911B] px-5 py-3 text-xs font-extrabold uppercase text-[#1F2120] hover:bg-[#F2A71B] transition-all"
        >
          <ShoppingBag className="h-4 w-4" /> Explorar Catálogo
        </Link>
      </div>

      {pedidos.length === 0 ? (
        <div className="rounded-3xl border border-[#F2D091]/15 bg-[#23402F]/40 py-16 px-6 text-center space-y-4">
          <Package className="mx-auto h-14 w-14 text-[#F2D091]/40 stroke-[1.5]" />
          <h2 className="text-lg font-extrabold text-[#F2F2F2]">Você ainda não possui pedidos</h2>
          <p className="text-xs text-[#F2D091]/75 max-w-md mx-auto">
            Assim que você concluir uma compra, o histórico e o acompanhamento aparecerão aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {pedidos.map((pedido) => {
            const badge = STATUS_BADGE[pedido.status] || {
              label: pedido.status,
              cor: 'border-[#F2D091]/25 bg-[#1F2120] text-[#F2D091]',
            }
            const desconto = Number(pedido.valor_desconto || 0)
            const frete = Number(pedido.valor_frete || 0)
            const linkRastreio = pedido.token_rastreio
              ? `/pedido/${encodeURIComponent(pedido.token_rastreio)}`
              : null

            return (
              <div
                key={pedido.id}
                className="rounded-3xl border border-[#F2D091]/15 bg-[#23402F]/50 p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2D091]/15 pb-4">
                  <div className="space-y-0.5">
                    <p className="text-xs font-black uppercase tracking-wider text-[#F2A71B]">
                      Pedido #{pedido.id.slice(0, 8).toUpperCase()}
                    </p>
                    <p className="text-[11px] text-[#F2D091]/70 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      {new Date(pedido.criado_em).toLocaleDateString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className={`rounded-full border px-3 py-1 text-[11px] font-extrabold ${badge.cor}`}>
                      {badge.label}
                    </span>
                    <span className="text-base font-black text-[#F2F2F2]">
                      R$ {Number(pedido.valor_total || 0).toFixed(2)}
                    </span>
                    {linkRastreio && (
                      <Link
                        href={linkRastreio}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#F2A71B]/35 bg-[#F2A71B]/10 px-3 py-1.5 text-[11px] font-extrabold text-[#F2A71B] hover:bg-[#F2A71B]/20 transition-colors"
                      >
                        <span>Acompanhar</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5">
                  {(pedido.itens_pedido || []).map((item) => {
                    const nomeProd = item.variacao?.produto?.nome || 'Produto'
                    const nomeVar = item.variacao?.nome_variacao
                    const img = item.variacao?.imagens?.[0]

                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-[#F2D091]/10 bg-[#1F2120]/80 p-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {img ? (
                            <img
                              src={img}
                              alt={nomeProd}
                              className="h-11 w-11 rounded-xl object-cover border border-[#F2D091]/15 shrink-0"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#181A19] border border-[#F2D091]/15">
                              <Package className="h-4 w-4 text-[#F2D091]/40" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#F2F2F2] truncate">
                              {nomeProd} {nomeVar ? `(${nomeVar})` : ''}
                            </p>
                            <p className="text-[11px] text-[#F2D091]/70">
                              {item.quantidade}x R$ {Number(item.preco_unitario || 0).toFixed(2)}
                            </p>
                          </div>
                        </div>

                        <span className="text-xs font-extrabold text-[#F2A71B] shrink-0">
                          R$ {Number(item.valor_total || 0).toFixed(2)}
                        </span>
                      </div>
                    )
                  })}
                </div>

                {(desconto > 0 || frete > 0) && (
                  <div className="flex flex-wrap items-center justify-end gap-4 text-[11px] text-[#F2D091]/80 border-t border-[#F2D091]/10 pt-3">
                    {desconto > 0 && (
                      <span className="text-emerald-400 font-bold">
                        Desconto: -R$ {desconto.toFixed(2)}
                      </span>
                    )}
                    {frete > 0 && (
                      <span>
                        Frete: <strong>R$ {frete.toFixed(2)}</strong>
                      </span>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-[11px] text-[#F2D091]/80">
                  <div className="flex items-center gap-2 rounded-xl bg-[#1F2120]/60 px-3.5 py-2.5">
                    <CreditCard className="h-4 w-4 text-[#F2A71B] shrink-0" />
                    <span>
                      Pagamento: <strong>{PAGAMENTO_LABEL[pedido.metodo_pagamento] || pedido.metodo_pagamento}</strong>
                    </span>
                  </div>

                  {pedido.endereco_entrega && (
                    <div className="flex items-center gap-2 rounded-xl bg-[#1F2120]/60 px-3.5 py-2.5">
                      <MapPin className="h-4 w-4 text-[#F2A71B] shrink-0" />
                      <span className="truncate">
                        {pedido.endereco_entrega.modalidade_entrega?.toLowerCase().includes('retirar')
                          ? 'Retirada na Loja — R. do Rosário, 581 - Angola, Betim/MG'
                          : `${pedido.endereco_entrega.logradouro}, ${pedido.endereco_entrega.numero} - ${pedido.endereco_entrega.cidade}/${pedido.endereco_entrega.estado}`}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
