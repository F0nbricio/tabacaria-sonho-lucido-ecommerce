'use client'

import { useState, useEffect, useRef, useCallback, useMemo, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { criarClienteSupabase } from '@/lib/supabase/client'
import {
  tocarCampainhaNovoPedido,
  tocarCampainhaPagamentoConfirmado,
  desbloquearAudioCampainha,
  verificarAudioDesbloqueado,
} from '@/lib/audio/campainha-pedidos'
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  PackageCheck,
  Volume2,
  VolumeX,
  X,
  ArrowRight,
  Loader2,
  Repeat,
} from 'lucide-react'

interface ItemPedidoMonitor {
  id: string
  quantidade: number
  variacao?: {
    nome_variacao?: string
    produto?: {
      nome?: string
    } | null
  } | null
}

interface PedidoMonitor {
  id: string
  status: string
  valor_total: number
  metodo_pagamento: string
  criado_em: string
  usuario?: {
    nome_completo?: string
  } | null
  endereco_entrega?: {
    cliente_nome?: string
    modalidade_entrega?: string
    retirada_loja?: boolean
  } | null
  itens_pedido?: ItemPedidoMonitor[]
}

interface AlertaFlutuante {
  idAlerta: string
  pedido: PedidoMonitor
  tipo: 'pagamento_confirmado' | 'novo_pedido_pendente'
  criadoEm: number
}

type MapaStatusPedidos = Record<string, string>

const INTERVALO_POLLING_MS = 8000
const INTERVALO_LEMBRETE_MS = 45000
const STORAGE_SOM_ATIVO = 'sonho_lucido_admin_som_ativo'
const STORAGE_LEMBRETE_45S = 'sonho_lucido_admin_lembrete_45s'

function obterNomeCliente(pedido: PedidoMonitor): string {
  return (
    pedido.usuario?.nome_completo ||
    pedido.endereco_entrega?.cliente_nome ||
    'Cliente'
  ).trim()
}

function obterResumoItens(pedido: PedidoMonitor): string {
  const itens = pedido.itens_pedido || []
  if (itens.length === 0) return 'Itens do pedido'
  return (
    itens
      .slice(0, 3)
      .map((it) => {
        const nomeProd = it.variacao?.produto?.nome || 'Produto'
        const nomeVar = it.variacao?.nome_variacao ? ' (' + it.variacao.nome_variacao + ')' : ''
        return String(it.quantidade) + 'x ' + nomeProd + nomeVar
      })
      .join(', ') + (itens.length > 3 ? ' +' + String(itens.length - 3) + ' item(ns)' : '')
  )
}

function obterModalidadeEntrega(pedido: PedidoMonitor): string {
  const end = pedido.endereco_entrega
  if (!end) return 'Entrega'
  if (end.retirada_loja || String(end.modalidade_entrega || '').toLowerCase().includes('retirar')) {
    return 'Retirada na Loja'
  }
  return end.modalidade_entrega || 'Entrega Local'
}

function ConteudoMonitorInterno() {
  const router = useRouter()
  const pathname = usePathname()

  const [pedidos, setPedidos] = useState([] as PedidoMonitor[])
  const [somAtivo, setSomAtivo] = useState(true)
  const [lembrete45sAtivo, setLembrete45sAtivo] = useState(true)
  const [audioDesbloqueado, setAudioDesbloqueado] = useState(false)
  const [permissaoNotificacao, setPermissaoNotificacao] = useState(
    'default' as NotificationPermission | 'unsupported'
  )
  const [alertasFlutuantes, setAlertasFlutuantes] = useState([] as AlertaFlutuante[])
  const [iniciandoSeparacaoId, setIniciandoSeparacaoId] = useState(null as string | null)

  const statusConhecidosRef = useRef({} as MapaStatusPedidos)
  const cargaInicialFeitaRef = useRef(false)
  const tituloOriginalRef = useRef('Painel Admin | Tabacaria Sonho Lúcido')

  useEffect(() => {
    if (typeof window === 'undefined') return

    const somSalvo = window.localStorage.getItem(STORAGE_SOM_ATIVO)
    const lembreteSalvo = window.localStorage.getItem(STORAGE_LEMBRETE_45S)
    const permAtual: NotificationPermission | 'unsupported' =
      'Notification' in window ? window.Notification.permission : 'unsupported'
    const timerPrefs = window.setTimeout(() => {
      if (somSalvo !== null) setSomAtivo(somSalvo === 'true')
      if (lembreteSalvo !== null) setLembrete45sAtivo(lembreteSalvo === 'true')
      setPermissaoNotificacao(permAtual)
    }, 0)

    const tentarDesbloquearNoPrimeiroClique = async () => {
      const ok = await desbloquearAudioCampainha()
      if (ok) {
        setAudioDesbloqueado(true)
        window.removeEventListener('pointerdown', tentarDesbloquearNoPrimeiroClique)
        window.removeEventListener('keydown', tentarDesbloquearNoPrimeiroClique)
      }
    }

    window.addEventListener('pointerdown', tentarDesbloquearNoPrimeiroClique)
    window.addEventListener('keydown', tentarDesbloquearNoPrimeiroClique)

    return () => {
      window.clearTimeout(timerPrefs)
      window.removeEventListener('pointerdown', tentarDesbloquearNoPrimeiroClique)
      window.removeEventListener('keydown', tentarDesbloquearNoPrimeiroClique)
    }
  }, [])

  const dispararNotificacaoDesktop = useCallback(
    (titulo: string, corpo: string) => {
      if (typeof window === 'undefined' || !('Notification' in window)) return
      if (window.Notification.permission !== 'granted') return

      try {
        const notif = new window.Notification(titulo, {
          body: corpo,
          tag: 'sonho-lucido-pedido-' + Date.now(),
        })
        notif.onclick = () => {
          window.focus()
          router.push('/admin/orders')
          notif.close()
        }
      } catch {
        // Ignora restrições ocasionais do SO
      }
    },
    [router]
  )

  const processarMudancasPedidos = useCallback(
    async (listaAtual: PedidoMonitor[]) => {
      const mapaAnterior = statusConhecidosRef.current

      if (!cargaInicialFeitaRef.current) {
        const novoMapa: MapaStatusPedidos = {}
        for (const p of listaAtual) {
          novoMapa[p.id] = p.status
        }
        statusConhecidosRef.current = novoMapa
        cargaInicialFeitaRef.current = true
        return
      }

      let houvePagamentoConfirmado = false
      let houveNovoPedidoPendente = false
      const novosAlertas: AlertaFlutuante[] = []

      for (const pedido of listaAtual) {
        const statusAntigo = mapaAnterior[pedido.id]
        const statusNovo = pedido.status

        const virouPagoAgora =
          (statusNovo === 'pago' || statusNovo === 'confirmado') &&
          statusAntigo !== 'pago' &&
          statusAntigo !== 'confirmado'

        const entrouPendenteAgora =
          statusAntigo === undefined && statusNovo === 'aguardando_pagamento'

        if (virouPagoAgora) {
          houvePagamentoConfirmado = true
          const codigo = '#' + pedido.id.slice(0, 8).toUpperCase()
          const cliente = obterNomeCliente(pedido)
          const total = 'R$ ' + Number(pedido.valor_total || 0).toFixed(2)

          novosAlertas.push({
            idAlerta: pedido.id + '-pago-' + Date.now(),
            pedido,
            tipo: 'pagamento_confirmado',
            criadoEm: Date.now(),
          })

          dispararNotificacaoDesktop(
            '🔔 Pagamento Confirmado — Pedido ' + codigo,
            cliente + ' • ' + total + ' • ' + obterModalidadeEntrega(pedido)
          )
        } else if (entrouPendenteAgora) {
          houveNovoPedidoPendente = true
          novosAlertas.push({
            idAlerta: pedido.id + '-novo-' + Date.now(),
            pedido,
            tipo: 'novo_pedido_pendente',
            criadoEm: Date.now(),
          })
        }
      }

      const proximoMapa: MapaStatusPedidos = {}
      for (const p of listaAtual) {
        proximoMapa[p.id] = p.status
      }
      statusConhecidosRef.current = proximoMapa

      if (novosAlertas.length > 0) {
        setAlertasFlutuantes((prev) => [...novosAlertas, ...prev].slice(0, 4))
      }

      if (somAtivo) {
        if (houvePagamentoConfirmado) {
          const tocou = await tocarCampainhaPagamentoConfirmado()
          if (tocou) setAudioDesbloqueado(true)
        } else if (houveNovoPedidoPendente) {
          const tocou = await tocarCampainhaNovoPedido()
          if (tocou) setAudioDesbloqueado(true)
        }
      }
    },
    [somAtivo, dispararNotificacaoDesktop]
  )

  const sincronizarPedidos = useCallback(async () => {
    try {
      const supabase = criarClienteSupabase()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      const resp = await fetch('/api/admin/orders', {
        cache: 'no-store',
        headers: session?.access_token
          ? { Authorization: 'Bearer ' + session.access_token }
          : {},
      })

      if (!resp.ok) return
      const dados = await resp.json()
      if (Array.isArray(dados.pedidos)) {
        const lista = dados.pedidos as PedidoMonitor[]
        setPedidos(lista)
        await processarMudancasPedidos(lista)
      }
    } catch {
      // Silencioso em oscilações momentâneas de rede
    }
  }, [processarMudancasPedidos])

  useEffect(() => {
    const timerSyncInicial = window.setTimeout(() => {
      void sincronizarPedidos()
    }, 0)

    const intervalId = window.setInterval(() => {
      sincronizarPedidos()
    }, INTERVALO_POLLING_MS)

    const supabase = criarClienteSupabase()
    const channel = supabase
      .channel('admin-global-orders-monitor')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pedidos' },
        () => {
          sincronizarPedidos()
        }
      )
      .subscribe()

    return () => {
      window.clearTimeout(timerSyncInicial)
      window.clearInterval(intervalId)
      supabase.removeChannel(channel)
    }
  }, [sincronizarPedidos])

  const pedidosAguardandoSeparacao = useMemo(
    () => pedidos.filter((p) => p.status === 'pago' || p.status === 'confirmado'),
    [pedidos]
  )

  const pedidosAguardandoPix = useMemo(
    () => pedidos.filter((p) => p.status === 'aguardando_pagamento'),
    [pedidos]
  )

  useEffect(() => {
    if (pedidosAguardandoSeparacao.length === 0 || !somAtivo || !lembrete45sAtivo) {
      return
    }

    const lembreteId = window.setInterval(async () => {
      const tocou = await tocarCampainhaPagamentoConfirmado()
      if (tocou) setAudioDesbloqueado(true)
    }, INTERVALO_LEMBRETE_MS)

    return () => {
      window.clearInterval(lembreteId)
    }
  }, [pedidosAguardandoSeparacao.length, somAtivo, lembrete45sAtivo])

  useEffect(() => {
    if (typeof document === 'undefined') return

    const qtd = pedidosAguardandoSeparacao.length
    if (qtd === 0) {
      document.title = tituloOriginalRef.current
      return
    }

    if (!document.title.includes('SEPARAR PEDIDO!')) {
      tituloOriginalRef.current = document.title || 'Painel Admin | Tabacaria Sonho Lúcido'
    }

    let alternar = true
    const textoAlerta = '(' + String(qtd) + ') 🔔 SEPARAR PEDIDO!'
    document.title = textoAlerta

    const piscaId = window.setInterval(() => {
      document.title = alternar ? tituloOriginalRef.current : textoAlerta
      alternar = !alternar
    }, 1200)

    return () => {
      window.clearInterval(piscaId)
      document.title = tituloOriginalRef.current
    }
  }, [pedidosAguardandoSeparacao.length])

  const handleAlternarSom = async () => {
    const proximo = !somAtivo
    setSomAtivo(proximo)
    window.localStorage.setItem(STORAGE_SOM_ATIVO, String(proximo))

    if (proximo) {
      const ok = await tocarCampainhaPagamentoConfirmado()
      setAudioDesbloqueado(ok || verificarAudioDesbloqueado())
    }
  }

  const handleAlternarLembrete45s = () => {
    const proximo = !lembrete45sAtivo
    setLembrete45sAtivo(proximo)
    window.localStorage.setItem(STORAGE_LEMBRETE_45S, String(proximo))
  }

  const handleSolicitarNotificacaoDesktop = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    const perm = await window.Notification.requestPermission()
    setPermissaoNotificacao(perm)
  }

  const handleIniciarSeparacao = async (pedidoId: string) => {
    setIniciandoSeparacaoId(pedidoId)
    try {
      const supabase = criarClienteSupabase()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      const resp = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: 'Bearer ' + session.access_token } : {}),
        },
        body: JSON.stringify({ pedidoId, status: 'em_separacao' }),
      })

      if (resp.ok) {
        statusConhecidosRef.current[pedidoId] = 'em_separacao'
        setPedidos((prev) =>
          prev.map((p) => (p.id === pedidoId ? { ...p, status: 'em_separacao' } : p))
        )
        setAlertasFlutuantes((prev) => prev.filter((a) => a.pedido.id !== pedidoId))

        if (pathname !== '/admin/orders') {
          router.push('/admin/orders')
        } else {
          router.refresh()
        }
      }
    } finally {
      setIniciandoSeparacaoId(null)
    }
  }

  const removerAlertaFlutuante = (idAlerta: string) => {
    setAlertasFlutuantes((prev) => prev.filter((a) => a.idAlerta !== idAlerta))
  }

  const proximoPedidoParaSeparar = pedidosAguardandoSeparacao[pedidosAguardandoSeparacao.length - 1]

  return (
    <>
      <div
        className={
          'sticky top-0 z-30 border-b px-4 py-2.5 md:px-8 transition-colors ' +
          (pedidosAguardandoSeparacao.length > 0
            ? 'border-[#F2A71B]/50 bg-[#23402F] shadow-lg shadow-black/40'
            : 'border-[#F2D091]/15 bg-[#181A19]/95 backdrop-blur-md')
        }
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {pedidosAguardandoSeparacao.length > 0 ? (
              <div className="inline-flex items-center gap-2 rounded-xl border border-[#F2A71B] bg-[#F2A71B]/20 px-3 py-1.5 text-xs font-black text-[#F2A71B]">
                <BellRing className="h-4 w-4 animate-bounce shrink-0" />
                <span>
                  {pedidosAguardandoSeparacao.length}{' '}
                  {pedidosAguardandoSeparacao.length === 1
                    ? 'pedido PAGO aguardando separação!'
                    : 'pedidos PAGOS aguardando separação!'}
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Nenhum pedido pago pendente de separação</span>
              </div>
            )}

            <Link
              href="/admin/orders"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2D091]/20 bg-[#1F2120] px-3 py-1.5 text-[11px] font-bold text-[#F2D091]/90 hover:border-[#F2A71B] transition-colors"
            >
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              <span>Aguardando PIX: {pedidosAguardandoPix.length}</span>
            </Link>

            {proximoPedidoParaSeparar && (
              <button
                type="button"
                disabled={iniciandoSeparacaoId === proximoPedidoParaSeparar.id}
                onClick={() => handleIniciarSeparacao(proximoPedidoParaSeparar.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2911B] px-3.5 py-1.5 text-[11px] font-extrabold uppercase text-[#1F2120] hover:bg-[#F2A71B] disabled:opacity-50 transition-all cursor-pointer shadow-md shadow-[#F2911B]/25"
              >
                {iniciandoSeparacaoId === proximoPedidoParaSeparar.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PackageCheck className="h-3.5 w-3.5" />
                )}
                <span>
                  Iniciar Separação #{proximoPedidoParaSeparar.id.slice(0, 8).toUpperCase()}
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAlternarSom}
              title={
                somAtivo
                  ? audioDesbloqueado
                    ? 'Campainha ativa (clique para silenciar)'
                    : 'Clique para ativar o áudio da campainha no navegador'
                  : 'Campainha silenciada (clique para ativar)'
              }
              className={
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ' +
                (somAtivo
                  ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'border-red-500/35 bg-red-500/15 text-red-300 hover:bg-red-500/25')
              }
            >
              {somAtivo ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>{audioDesbloqueado ? 'Campainha ON' : 'Ativar Som'}</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  <span>Som OFF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleAlternarLembrete45s}
              title="Repetir campainha a cada 45 segundos enquanto houver pedido pago não iniciado"
              className={
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ' +
                (lembrete45sAtivo
                  ? 'border-[#F2A71B]/40 bg-[#F2A71B]/15 text-[#F2A71B]'
                  : 'border-[#F2D091]/15 bg-[#1F2120] text-[#F2D091]/60')
              }
            >
              <Repeat className="h-3.5 w-3.5" />
              <span>Lembrete 45s: {lembrete45sAtivo ? 'ON' : 'OFF'}</span>
            </button>

            {permissaoNotificacao === 'default' && (
              <button
                type="button"
                onClick={handleSolicitarNotificacaoDesktop}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2D091]/20 bg-[#1F2120] px-3 py-1.5 text-[11px] font-bold text-[#F2F2F2] hover:border-[#F2A71B] cursor-pointer"
              >
                <Bell className="h-3.5 w-3.5 text-[#F2A71B]" />
                <span>Alertas Desktop</span>
              </button>
            )}

            {permissaoNotificacao === 'denied' && (
              <span
                title="Notificações bloqueadas nas permissões do navegador"
                className="inline-flex items-center gap-1 rounded-xl border border-[#F2D091]/10 bg-[#1F2120] px-2.5 py-1.5 text-[10px] text-[#F2D091]/50"
              >
                <BellOff className="h-3 w-3" /> Desktop bloqueado
              </span>
            )}
          </div>
        </div>
      </div>

      {alertasFlutuantes.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-3 px-4 sm:px-0">
          {alertasFlutuantes.map((alerta) => {
            const { pedido, tipo } = alerta
            const isPago = tipo === 'pagamento_confirmado'
            const codigo = '#' + pedido.id.slice(0, 8).toUpperCase()
            const cliente = obterNomeCliente(pedido)
            const resumoItens = obterResumoItens(pedido)
            const modalidade = obterModalidadeEntrega(pedido)

            return (
              <div
                key={alerta.idAlerta}
                className={
                  'rounded-2xl border p-4 shadow-2xl backdrop-blur-md transition-all ' +
                  (isPago
                    ? 'border-[#F2A71B] bg-[#1F2120]/95 shadow-[#F2A71B]/20'
                    : 'border-[#F2D091]/30 bg-[#181A19]/95')
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ' +
                        (isPago
                          ? 'bg-[#F2A71B]/20 text-[#F2A71B]'
                          : 'bg-sky-500/20 text-sky-300')
                      }
                    >
                      <BellRing className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[11px] font-black uppercase tracking-wider text-[#F2A71B]">
                        {isPago ? 'Pagamento Confirmado!' : 'Novo Pedido (Aguardando PIX)'}
                      </p>
                      <p className="text-xs font-extrabold text-[#F2F2F2]">
                        Pedido {codigo} • R$ {Number(pedido.valor_total || 0).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => removerAlertaFlutuante(alerta.idAlerta)}
                    aria-label="Fechar alerta"
                    className="rounded-lg p-1 text-[#F2D091]/60 hover:bg-[#23402F] hover:text-[#F2F2F2] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-2.5 space-y-1 rounded-xl border border-[#F2D091]/10 bg-[#23402F]/45 p-2.5 text-[11px] text-[#F2F2F2]/90">
                  <p>
                    <strong className="text-[#F2D091]">Cliente:</strong> {cliente}
                  </p>
                  <p>
                    <strong className="text-[#F2D091]">Envio:</strong> {modalidade}
                  </p>
                  <p className="line-clamp-2 text-[#F2D091]/85">{resumoItens}</p>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  {isPago && (
                    <button
                      type="button"
                      disabled={iniciandoSeparacaoId === pedido.id}
                      onClick={() => handleIniciarSeparacao(pedido.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F2911B] px-3 py-2 text-[11px] font-extrabold uppercase text-[#1F2120] hover:bg-[#F2A71B] disabled:opacity-50 cursor-pointer"
                    >
                      {iniciandoSeparacaoId === pedido.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <PackageCheck className="h-3.5 w-3.5" />
                      )}
                      <span>Iniciar Separação</span>
                    </button>
                  )}

                  <Link
                    href="/admin/orders"
                    onClick={() => removerAlertaFlutuante(alerta.idAlerta)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#F2D091]/25 bg-[#181A19] px-3 py-2 text-[11px] font-bold text-[#F2F2F2] hover:border-[#F2A71B]"
                  >
                    <span>Ver Pedidos</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

export function AdminOrderMonitor() {
  return (
    <Suspense fallback={<div className="h-10 bg-[#181A19]" />}>
      <ConteudoMonitorInterno />
    </Suspense>
  )
}
