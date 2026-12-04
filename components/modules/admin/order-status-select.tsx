'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { criarClienteSupabase } from '@/lib/supabase/client'
import { Loader2 } from 'lucide-react'

interface OrderStatusSelectProps {
  pedidoId: string
  statusAtual: string
}

const OPCOES_STATUS = [
  {
    value: 'aguardando_pagamento',
    label: 'Aguardando Pagamento',
    color: 'bg-[#F2A71B]/15 text-[#F2A71B] border-[#F2A71B]/25',
  },
  {
    value: 'pago',
    label: 'Pago / Confirmado',
    color: 'bg-green-500/10 text-green-400 border-green-500/20',
  },
  {
    value: 'em_separacao',
    label: 'Em Separação',
    color: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
  },
  {
    value: 'enviado',
    label: 'Enviado / Em Rota',
    color: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  },
  {
    value: 'entregue',
    label: 'Entregue',
    color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  },
  {
    value: 'cancelado',
    label: 'Cancelado',
    color: 'bg-red-500/10 text-red-400 border-red-500/20',
  },
]

function normalizarStatusLegado(status: string): string {
  if (status === 'pendente') return 'aguardando_pagamento'
  if (status === 'concluido' || status === 'confirmado') return 'pago'
  return status
}

export function OrderStatusSelect({ pedidoId, statusAtual }: OrderStatusSelectProps) {
  const router = useRouter()
  const [status, setStatus] = useState(normalizarStatusLegado(statusAtual))
  const [atualizando, setAtualizando] = useState(false)

  const handleAlterarStatus = async (novoStatus: string) => {
    if (novoStatus === status) return
    setAtualizando(true)

    const supabase = criarClienteSupabase()

    try {
      const { error } = await supabase
        .from('pedidos')
        .update({ status: novoStatus })
        .eq('id', pedidoId)

      if (error) throw error

      setStatus(novoStatus)
      router.refresh()
    } catch (err) {
      console.error('Erro ao atualizar status do pedido:', err)
      alert('Não foi possível atualizar o status do pedido.')
    } finally {
      setAtualizando(false)
    }
  }

  const statusInfo =
    OPCOES_STATUS.find((s) => s.value === status) || OPCOES_STATUS[0]

  return (
    <div className="flex items-center gap-2">
      {atualizando && <Loader2 className="h-4 w-4 animate-spin text-[#F2A71B]" />}
      <select
        value={status}
        onChange={(e) => handleAlterarStatus(e.target.value)}
        disabled={atualizando}
        className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold focus:outline-none transition-all ${statusInfo.color}`}
        id="components-modules-admin-order-status-select-campo-1"
        name="components-modules-admin-order-status-select-campo-1"
      >
        {OPCOES_STATUS.map((opcao) => (
          <option
            key={opcao.value}
            value={opcao.value}
            className="bg-[#23402F] text-[#F2F2F2] font-normal"
          >
            {opcao.label}
          </option>
        ))}
      </select>
    </div>
  )
}
