'use client'

import { useState, useEffect, useCallback } from 'react'
import { criarClienteSupabase } from '@/lib/supabase/client'
import {
  Package,
  User,
  Truck,
  CreditCard,
  MapPin,
  Loader2,
  RefreshCw,
  CheckCircle2,
  Zap,
  Phone,
  ShieldCheck,
  MessageCircle,
  ExternalLink,
  AlertCircle,
  Clock,
  X,
} from 'lucide-react'

interface PedidoAdmin {
  id: string
  usuario_id: string | null
  status: string
  valor_subtotal: number
  valor_frete: number
  valor_total: number
  metodo_pagamento: string
  criado_em: string
  id_entrega_externa?: string | null
  provedor_entrega?: string | null
  rastreio_entrega_url?: string | null
  despachado_em?: string | null
  usuario?: {
    nome_completo?: string
    email?: string
    cpf?: string
    rg?: string
    telefone?: string
  } | null
  endereco_entrega?: {
    cliente_nome?: string
    cliente_cpf?: string
    cliente_telefone?: string
    cliente_email?: string
    cep?: string
    logradouro?: string
    numero?: string
    complemento?: string
    bairro?: string
    cidade?: string
    estado?: string
    retirada_loja?: boolean
    modalidade_entrega?: string
    prazo_estimado?: string
    id_entrega_externa?: string
    rastreio_entrega_url?: string | null
    despachado_em?: string
  } | null
  itens_pedido?: Array<{
    id: string
    quantidade: number
    preco_unitario: number
    valor_total: number
    variacao?: {
      nome_variacao?: string
      produto?: {
        nome?: string
      } | null
    } | null
  }>
}

function formatarCpfExibicao(cpf?: string): string {
  if (!cpf) return 'Não informado'
  const nums = cpf.replace(/\D/g, '')
  if (nums.length !== 11) return cpf
  return nums.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

function formatarTelefoneExibicao(tel?: string): string {
  if (!tel) return 'Não informado'
  const nums = tel.replace(/\D/g, '')
  if (nums.length === 11) return nums.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3')
  if (nums.length === 10) return nums.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3')
  return tel
}

function formatarCepExibicao(cep?: string): string {
  if (!cep) return '-'
  const nums = cep.replace(/\D/g, '')
  if (nums.length === 8) return nums.replace(/(\d{5})(\d{3})/, '$1-$2')
  return cep
}

function formatarTelefoneWhatsApp(tel?: string): string | null {
  if (!tel) return null
  const nums = tel.replace(/\D/g, '')
  if (nums.length < 10) return null
  return nums.startsWith('55') && nums.length >= 12 ? nums : '55' + nums
}

function gerarLinkWhatsAppCliente(pedido: PedidoAdmin): string | null {
  const end = pedido.endereco_entrega || {}
  const usr = pedido.usuario || {}
  const telWa = formatarTelefoneWhatsApp(usr.telefone || end.cliente_telefone)
  if (!telWa) return null

  const nomeCompleto = (usr.nome_completo || end.cliente_nome || 'Cliente').trim()
  const primeiroNome = nomeCompleto.split(/\s+/)[0] || 'Cliente'
  const codigoPedido = '#' + pedido.id.slice(0, 8).toUpperCase()
  const modalidade = end.modalidade_entrega || 'Entrega Padrão'
  const isRetirada = Boolean(end.retirada_loja) || modalidade.toLowerCase().includes('retirar')

  let detalheEntrega = 'via ' + modalidade
  if (/uber/i.test(modalidade)) detalheEntrega = 'via Uber'
  else if (/99/i.test(modalidade)) detalheEntrega = 'via 99'

  let mensagem = ''
  switch (pedido.status) {
    case 'aguardando_pagamento':
      mensagem =
        'Olá ' +
        primeiroNome +
        ', tudo bem? Recebemos seu pedido ' +
        codigoPedido +
        ' na Tabacaria Sonho Lúcido e estamos aguardando a confirmação do pagamento para iniciar o preparo!'
      break
    case 'pago':
    case 'confirmado':
      mensagem =
        'Olá ' +
        primeiroNome +
        '! O pagamento do seu pedido ' +
        codigoPedido +
        ' na Tabacaria Sonho Lúcido foi confirmado e já vamos separar seus itens!'
      break
    case 'em_separacao':
      mensagem = isRetirada
        ? 'Olá ' +
          primeiroNome +
          '! Seu pedido ' +
          codigoPedido +
          ' já está separado e pronto para retirada na Tabacaria Sonho Lúcido (R. do Rosário, 581 - Angola, Betim)!'
        : 'Olá ' +
          primeiroNome +
          '! Seu pedido ' +
          codigoPedido +
          ' já está em separação na Tabacaria Sonho Lúcido e logo chamaremos o entregador ' +
          detalheEntrega +
          '!'
      break
    case 'enviado':
      mensagem = isRetirada
        ? 'Olá ' +
          primeiroNome +
          ', seu pedido ' +
          codigoPedido +
          ' já está disponível para retirada no balcão da Tabacaria Sonho Lúcido!'
        : 'Olá ' +
          primeiroNome +
          ', acabamos de chamar o entregador ' +
          detalheEntrega +
          ' para o seu pedido ' +
          codigoPedido +
          '!'
      break
    case 'entregue':
      mensagem =
        'Olá ' +
        primeiroNome +
        '! Seu pedido ' +
        codigoPedido +
        ' da Tabacaria Sonho Lúcido foi concluído. Agradecemos a preferência!'
      break
    case 'cancelado':
      mensagem =
        'Olá ' +
        primeiroNome +
        ', informamos que o pedido ' +
        codigoPedido +
        ' na Tabacaria Sonho Lúcido foi cancelado. Se precisar de ajuda para refazer, é só chamar por aqui!'
      break
    default:
      mensagem =
        'Olá ' +
        primeiroNome +
        ', sobre seu pedido ' +
        codigoPedido +
        ' na Tabacaria Sonho Lúcido: status atual "' +
        pedido.status +
        '".'
  }

  return 'https://wa.me/' + telWa + '?text=' + encodeURIComponent(mensagem)
}

const PAGAMENTO_LABEL: Record<string, string> = {
  pix: 'VIA PIX',
  cartao_credito: 'CARTÃO DE CRÉDITO',
  boleto: 'BOLETO BANCÁRIO',
}

export default function AdminOrdersPage() {
  const [pedidos, setPedidos] = useState<PedidoAdmin[]>([])
  const [carregando, setCarregando] = useState(true)
  const [atualizandoId, setAtualizandoId] = useState<string | null>(null)
  const [despachandoId, setDespachandoId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  // Modal de confirmação antes de acionar Uber/99
  const [pedidoModalDespacho, setPedidoModalDespacho] = useState<PedidoAdmin | null>(null)
  const [provedorModal, setProvedorModal] = useState<'uber' | '99'>('uber')
  const [observacoesColeta, setObservacoesColeta] = useState('')
  const [erroModalDespacho, setErroModalDespacho] = useState<string | null>(null)

  const carregarPedidos = useCallback(async () => {
    setCarregando(true)
    try {
      const supabase = criarClienteSupabase()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      const resp = await fetch('/api/admin/orders', {
        cache: 'no-store',
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : {},
      })
      const dados = await resp.json()
      if (resp.ok && Array.isArray(dados.pedidos)) {
        setPedidos(dados.pedidos)
      }
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    let ativo = true
    const timer = window.setTimeout(() => {
      if (!ativo) return
      fetch('/api/orders/expire-pix', { method: 'POST' }).catch(() => {})
      void carregarPedidos()
    }, 0)
    return () => {
      ativo = false
      window.clearTimeout(timer)
    }
  }, [carregarPedidos])

  const handleAlterarStatus = async (pedidoId: string, novoStatus: string) => {
    setAtualizandoId(pedidoId)
    try {
      const supabase = criarClienteSupabase()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      const resp = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ pedidoId, status: novoStatus }),
      })
      if (resp.ok) {
        setPedidos((prev) =>
          prev.map((p) => (p.id === pedidoId ? { ...p, status: novoStatus } : p))
        )
        setFeedback(`Status do pedido #${pedidoId.slice(0, 8).toUpperCase()} atualizado!`)
        setTimeout(() => setFeedback(null), 3000)
      }
    } finally {
      setAtualizandoId(null)
    }
  }

  const abrirModalDespacho = (pedido: PedidoAdmin) => {
    const modalidade = String(pedido.endereco_entrega?.modalidade_entrega || '').toLowerCase()
    setProvedorModal(modalidade.includes('99') ? '99' : 'uber')
    setObservacoesColeta(`Pedido #${pedido.id.slice(0, 8).toUpperCase()} pronto no balcão`)
    setErroModalDespacho(null)
    setPedidoModalDespacho(pedido)
  }

  const confirmarChamadoEntregador = async () => {
    if (!pedidoModalDespacho) return

    const pedidoAlvo = pedidoModalDespacho
    setDespachandoId(pedidoAlvo.id)
    setErroModalDespacho(null)

    try {
      const supabase = criarClienteSupabase()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      const resp = await fetch(`/api/admin/orders/${pedidoAlvo.id}/dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          provedor: provedorModal,
          observacoesColeta,
        }),
      })

      const dados = await resp.json()

      if (!resp.ok || !dados.ok) {
        setErroModalDespacho(
          dados?.erro || 'Não foi possível acionar o entregador agora. Tente novamente.'
        )
        return
      }

      setPedidos((prev) =>
        prev.map((p) =>
          p.id === pedidoAlvo.id
            ? {
                ...p,
                status: 'enviado',
                id_entrega_externa: dados.idEntregaExterna,
                provedor_entrega: dados.provedor,
                rastreio_entrega_url: dados.rastreioUrl,
                despachado_em: dados.despachadoEm,
                endereco_entrega: {
                  ...(p.endereco_entrega || {}),
                  modalidade_entrega: dados.provedorNome,
                  id_entrega_externa: dados.idEntregaExterna,
                  rastreio_entrega_url: dados.rastreioUrl,
                  despachado_em: dados.despachadoEm,
                },
              }
            : p
        )
      )

      setPedidoModalDespacho(null)
      setFeedback(
        dados.modoIntegracao === 'api_real'
          ? `Entregador ${dados.provedorNome} acionado com sucesso! ID: ${dados.idEntregaExterna}`
          : `Despacho ${dados.provedorNome} liberado pelo lojista (${dados.idEntregaExterna}).`
      )
      setTimeout(() => setFeedback(null), 5000)
    } catch {
      setErroModalDespacho('Falha de comunicação com o servidor ao acionar entregador.')
    } finally {
      setDespachandoId(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F2F2F2]">Gestão de Pedidos</h1>
          <p className="text-xs text-[#F2D091]/80 mt-1">
            Nenhum entregador é chamado automaticamente no pagamento — você define o momento exato da coleta
          </p>
        </div>

        <button
          type="button"
          onClick={carregarPedidos}
          className="inline-flex items-center gap-2 rounded-xl border border-[#F2D091]/20 bg-[#1F2120] px-4 py-2.5 text-xs font-bold text-[#F2F2F2] hover:border-[#F2A71B] transition-colors cursor-pointer self-start"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#F2A71B] ${carregando ? 'animate-spin' : ''}`} />
          Atualizar Lista
        </button>
      </div>

      <div className="flex items-center gap-2 rounded-2xl border border-[#F2D091]/15 bg-[#1F2120]/80 px-4 py-3 text-[11px] text-[#F2D091]/85">
        <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
        <span>
          <strong>Liberação Sob Controle do Lojista:</strong> Quando o cliente paga, o pedido entra como <strong>Pago</strong>. Separe a encomenda com calma e clique em <strong>Chamar Entregador</strong> somente quando o pacote estiver pronto para coleta.
        </span>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {carregando ? (
        <div className="flex py-20 justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#F2A71B]" />
        </div>
      ) : pedidos.length === 0 ? (
        <div className="rounded-3xl border border-[#F2D091]/15 bg-[#23402F]/40 py-16 text-center space-y-2">
          <Package className="mx-auto h-12 w-12 text-[#F2D091]/40" />
          <p className="text-sm font-bold text-[#F2F2F2]">Nenhum pedido recebido ainda</p>
        </div>
      ) : (
        <div className="space-y-6">
          {pedidos.map((pedido) => {
            const end = pedido.endereco_entrega || {}
            const usr = pedido.usuario || {}
            const whatsappUrl = gerarLinkWhatsAppCliente(pedido)

            const nomeCliente =
              usr.nome_completo || end.cliente_nome || 'Cliente'
            const cpfCliente = formatarCpfExibicao(usr.cpf || end.cliente_cpf)
            const telCliente = formatarTelefoneExibicao(usr.telefone || end.cliente_telefone)
            const modalidade = end.modalidade_entrega || 'Entrega Padrão'
            const isRetiradaLoja =
              Boolean(end.retirada_loja) || modalidade.toLowerCase().includes('retirar')

            const idEntregaExterna = pedido.id_entrega_externa || end.id_entrega_externa
            const rastreioEntregaUrl = pedido.rastreio_entrega_url || end.rastreio_entrega_url
            const jaDespachado = Boolean(idEntregaExterna)

            const podeAcionarEntregador =
              !isRetiradaLoja &&
              !jaDespachado &&
              ['pago', 'confirmado', 'em_separacao'].includes(pedido.status)

            return (
              <div
                key={pedido.id}
                className="rounded-3xl border border-[#F2D091]/20 bg-[#23402F]/55 p-6 space-y-5 shadow-xl"
              >
                {/* Cabeçalho do Pedido */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F2D091]/15 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#F2A71B]">
                        PEDIDO #{pedido.id.slice(0, 8).toUpperCase()}
                      </span>
                      {!pedido.usuario_id && (
                        <span className="rounded-full border border-[#F2D091]/20 bg-[#1F2120] px-2.5 py-0.5 text-[10px] font-bold text-[#F2D091]/80">
                          Compra Rápida (Visitante)
                        </span>
                      )}
                      {!isRetiradaLoja &&
                        !jaDespachado &&
                        ['pago', 'confirmado', 'em_separacao'].includes(pedido.status) && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                            <Clock className="h-3 w-3" /> Entregador NÃO chamado (aguardando sua liberação)
                          </span>
                        )}
                      {jaDespachado && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> Entregador Acionado ({idEntregaExterna})
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#F2D091]/75">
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
                    <span className="text-xs text-[#F2D091]/80">Status:</span>
                    <select
                      value={pedido.status}
                      disabled={atualizandoId === pedido.id}
                      onChange={(e) => handleAlterarStatus(pedido.id, e.target.value)}
                      className="rounded-xl border border-[#F2A71B]/50 bg-[#1F2120] px-3.5 py-2 text-xs font-extrabold text-[#F2A71B] outline-none focus:border-[#F2A71B] cursor-pointer"
                     id="app-admin-orders-page-campo-1" name="app-admin-orders-page-campo-1">
                      <option value="aguardando_pagamento">Aguardando Pagamento</option>
                      <option value="pago">Pago (Aguardando Separação)</option>
                      <option value="confirmado">Confirmado</option>
                      <option value="em_separacao">Em Separação</option>
                      <option value="enviado">Enviado / Entregador Chamado</option>
                      <option value="entregue">Concluído</option>
                      <option value="cancelado">Cancelado</option>
                    </select>
                  </div>
                </div>

                {/* 3 Cards de Informação */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Card 1: Dados do Cliente */}
                  <div className="rounded-2xl border border-[#F2D091]/15 bg-[#181A19]/90 p-4 space-y-2.5 flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-[#F2A71B]">
                        <User className="h-3.5 w-3.5" /> Dados do Cliente
                      </h3>
                      <p className="text-sm font-black text-[#F2F2F2]">{nomeCliente}</p>
                      <div className="space-y-1 text-xs text-[#F2D091]/80">
                        <p className="flex items-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          <span>
                            CPF: <strong className="text-[#F2F2F2]">{cpfCliente}</strong> (+18)
                          </span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-[#F2A71B] shrink-0" />
                          <span>
                            WhatsApp: <strong className="text-[#F2F2F2]">{telCliente}</strong>
                          </span>
                        </p>
                      </div>
                    </div>

                    {whatsappUrl ? (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2 px-3 text-[11px] font-extrabold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                        Avisar Cliente no WhatsApp
                      </a>
                    ) : (
                      <span className="mt-2 block text-center text-[10px] text-[#F2D091]/45">
                        Telefone inválido para WhatsApp
                      </span>
                    )}
                  </div>

                  {/* Card 2: Forma de Envio & Acionamento Manual */}
                  <div className="rounded-2xl border border-[#F2D091]/15 bg-[#181A19]/90 p-4 space-y-2.5 flex flex-col justify-between">
                    <div className="space-y-2">
                      <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-[#F2A71B]">
                        <Truck className="h-3.5 w-3.5" /> Forma de Envio
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-black text-[#F2F2F2]">{modalidade}</p>
                        {isRetiradaLoja && (
                          <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-emerald-300">
                            Balcão • Grátis
                          </span>
                        )}
                      </div>
                      <div className="flex items-start gap-1.5 text-xs text-[#F2D091]/80">
                        <MapPin className="h-3.5 w-3.5 text-[#F2A71B] shrink-0 mt-0.5" />
                        {isRetiradaLoja ? (
                          <div>
                            <p className="font-semibold text-[#F2F2F2]">
                              Retirada na Loja (Bairro Angola)
                            </p>
                            <p>R. do Rosário, 581 - Betim/MG</p>
                          </div>
                        ) : (
                          <div>
                            <p>
                              {end.logradouro}, {end.numero}{' '}
                              {end.complemento ? `(${end.complemento})` : ''}
                            </p>
                            <p>
                              {end.bairro} - {end.cidade}/{end.estado}
                            </p>
                            <p>CEP: {formatarCepExibicao(end.cep)}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {podeAcionarEntregador && (
                      <button
                        type="button"
                        disabled={despachandoId === pedido.id}
                        onClick={() => abrirModalDespacho(pedido)}
                        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F2911B] py-2.5 px-3 text-[11px] font-extrabold uppercase text-[#1F2120] hover:bg-[#F2A71B] transition-colors cursor-pointer shadow-lg shadow-[#F2911B]/20"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        Chamar Entregador (Uber / 99)
                      </button>
                    )}

                    {jaDespachado && rastreioEntregaUrl && (
                      <a
                        href={rastreioEntregaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#F2A71B]/40 bg-[#F2A71B]/15 py-2 px-3 text-[11px] font-extrabold text-[#F2A71B] hover:bg-[#F2A71B]/25 transition-colors"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Rastrear Motoboy ao Vivo
                      </a>
                    )}
                  </div>

                  {/* Card 3: Pagamento */}
                  <div className="rounded-2xl border border-[#F2D091]/15 bg-[#181A19]/90 p-4 space-y-2.5">
                    <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-[#F2A71B]">
                      <CreditCard className="h-3.5 w-3.5" /> Pagamento
                    </h3>
                    <p className="text-xs font-black uppercase text-[#F2F2F2]">
                      {PAGAMENTO_LABEL[pedido.metodo_pagamento] || pedido.metodo_pagamento}
                    </p>
                    <div className="space-y-1 text-xs text-[#F2D091]/80 pt-1">
                      <div className="flex justify-between">
                        <span>Subtotal:</span>
                        <span>R$ {Number(pedido.valor_subtotal || 0).toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Frete:</span>
                        <span>R$ {Number(pedido.valor_frete || 0).toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-sm font-black text-[#F2A71B] pt-2 border-t border-[#F2D091]/15">
                        <span className="text-[#F2F2F2]">Total:</span>
                        <span>R$ {Number(pedido.valor_total || 0).toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Itens do Pedido */}
                {pedido.itens_pedido && pedido.itens_pedido.length > 0 && (
                  <div className="rounded-2xl border border-[#F2D091]/10 bg-[#1F2120]/70 p-3.5 flex flex-wrap gap-3">
                    {pedido.itens_pedido.map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2D091]/15 bg-[#181A19] px-3 py-1.5 text-[11px] text-[#F2F2F2]"
                      >
                        <strong className="text-[#F2A71B]">{item.quantidade}x</strong>
                        <span>
                          {item.variacao?.produto?.nome || 'Produto'}{' '}
                          {item.variacao?.nome_variacao ? `(${item.variacao.nome_variacao})` : ''}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Modal de Confirmação de Despacho pelo Lojista */}
      {pedidoModalDespacho && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-[#F2D091]/25 bg-[#1F2120] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-[#F2D091]/15 pb-4">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#F2A71B]">
                  Liberação Manual de Coleta • #{pedidoModalDespacho.id.slice(0, 8).toUpperCase()}
                </span>
                <h2 className="text-lg font-black text-[#F2F2F2] mt-0.5">
                  Chamar Entregador Agora?
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPedidoModalDespacho(null)}
                className="rounded-xl p-1.5 text-[#F2D091]/70 hover:bg-[#23402F] hover:text-[#F2F2F2] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl border border-[#F2D091]/15 bg-[#23402F]/40 p-4 space-y-1.5 text-xs">
              <p className="text-[#F2F2F2] font-bold">
                Destino: {pedidoModalDespacho.endereco_entrega?.logradouro},{' '}
                {pedidoModalDespacho.endereco_entrega?.numero} —{' '}
                {pedidoModalDespacho.endereco_entrega?.bairro},{' '}
                {pedidoModalDespacho.endereco_entrega?.cidade}/
                {pedidoModalDespacho.endereco_entrega?.estado}
              </p>
              <p className="text-[#F2D091]/80">
                Cliente escolheu no checkout:{' '}
                <strong className="text-[#F2A71B]">
                  {pedidoModalDespacho.endereco_entrega?.modalidade_entrega || 'Entrega Local'}
                </strong>
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#F2D091]/85" htmlFor="app-admin-orders-page-campo-2">
                Escolha o Aplicativo para Coleta
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setProvedorModal('uber')}
                  className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                    provedorModal === 'uber'
                      ? 'border-[#F2A71B] bg-[#F2A71B]/15 text-[#F2A71B]'
                      : 'border-[#F2D091]/15 bg-[#181A19] text-[#F2F2F2]'
                  }`}
                >
                  <p className="text-xs font-black">Uber Direct (Flash)</p>
                  <p className="text-[10px] text-[#F2D091]/75 mt-0.5">
                    Motoboy Uber para entrega expressa
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setProvedorModal('99')}
                  className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                    provedorModal === '99'
                      ? 'border-[#F2A71B] bg-[#F2A71B]/15 text-[#F2A71B]'
                      : 'border-[#F2D091]/15 bg-[#181A19] text-[#F2F2F2]'
                  }`}
                >
                  <p className="text-xs font-black">99 Entrega</p>
                  <p className="text-[10px] text-[#F2D091]/75 mt-0.5">
                    Motoboy parceiro 99App
                  </p>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-admin-orders-page-campo-2">
                Instruções para o Entregador na Coleta
              </label>
              <input
                type="text"
                maxLength={240}
                value={observacoesColeta}
                onChange={(e) => setObservacoesColeta(e.target.value)}
                placeholder="Ex.: Retirar no balcão principal, pacote lacrado"
                className="w-full rounded-xl border border-[#F2D091]/15 bg-[#181A19] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
               id="app-admin-orders-page-campo-2" name="app-admin-orders-page-campo-2"/>
            </div>

            {erroModalDespacho && (
              <div className="flex items-start gap-2 rounded-2xl border border-red-500/40 bg-red-500/15 p-3.5 text-xs text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{erroModalDespacho}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                disabled={despachandoId === pedidoModalDespacho.id}
                onClick={() => setPedidoModalDespacho(null)}
                className="flex-1 rounded-2xl border border-[#F2D091]/20 bg-[#181A19] py-3 text-xs font-extrabold uppercase text-[#F2F2F2] hover:border-[#F2A71B] cursor-pointer"
              >
                Ainda Não (Voltar)
              </button>
              <button
                type="button"
                disabled={despachandoId === pedidoModalDespacho.id}
                onClick={confirmarChamadoEntregador}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F2911B] py-3 text-xs font-extrabold uppercase text-[#1F2120] hover:bg-[#F2A71B] disabled:opacity-50 cursor-pointer shadow-lg shadow-[#F2911B]/25"
              >
                {despachandoId === pedidoModalDespacho.id ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Chamando...
                  </>
                ) : (
                  <>
                    <Zap className="h-4 w-4" /> Confirmar e Chamar Agora
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}