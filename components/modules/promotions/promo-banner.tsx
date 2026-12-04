'use client'

import { useEffect, useState } from 'react'
import { Sparkles, Tag, ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { criarClienteSupabase } from '@/lib/supabase/client'

interface PromocaoAtiva {
  id: string
  titulo: string
  descricao?: string | null
  tipo: 'leve_x_pague_y' | 'desconto_porcentagem' | 'desconto_fixo'
  ativa: boolean
  compre_qtd?: number | null
  pague_qtd?: number | null
  desconto_valor?: number | null
}

function formatarRegraPromocao(promo: PromocaoAtiva): string {
  if (promo.tipo === 'leve_x_pague_y') {
    const compre = Number(promo.compre_qtd || 3)
    const pague = Number(promo.pague_qtd || 2)
    return `Leve ${compre}, Pague ${pague} — item de menor valor sai grátis no checkout.`
  }
  if (promo.tipo === 'desconto_porcentagem') {
    const pct = Number(promo.desconto_valor || 0)
    return `${pct}% de desconto aplicado no carrinho/checkout.`
  }
  const fixo = Number(promo.desconto_valor || 0)
  return `R$ ${fixo.toFixed(2)} de desconto aplicado no carrinho/checkout.`
}

export function PromoBanner() {
  const [promocao, setPromocao] = useState<PromocaoAtiva | null>(null)
  const [carregou, setCarregou] = useState(false)

  useEffect(() => {
    let ativo = true

    async function buscarPromocaoAtiva() {
      try {
        const supabase = criarClienteSupabase()
        const { data, error } = await supabase
          .from('promocoes')
          .select('id, titulo, descricao, tipo, ativa, compre_qtd, pague_qtd, desconto_valor')
          .eq('ativa', true)
          .order('criado_em', { ascending: false })
          .limit(1)

        if (!ativo) return
        if (!error && Array.isArray(data) && data.length > 0) {
          setPromocao(data[0] as PromocaoAtiva)
        } else {
          setPromocao(null)
        }
      } catch {
        if (ativo) setPromocao(null)
      } finally {
        if (ativo) setCarregou(true)
      }
    }

    buscarPromocaoAtiva()
    return () => {
      ativo = false
    }
  }, [])

  if (!carregou || !promocao) {
    return null
  }

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-amber-950/80 via-zinc-900 to-amber-950/40 border border-[#F2A71B]/35 p-6 shadow-2xl">
      <div className="absolute -top-12 -right-12 h-40 w-40 rounded-full bg-[#F2A71B]/15 blur-3xl pointer-events-none" />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#F2A71B]/15 border border-[#F2A71B]/35 px-3 py-1 text-xs font-bold text-[#F2A71B]">
            <Sparkles className="h-3.5 w-3.5" /> Promoção Ativa
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#F2F2F2] uppercase tracking-tight">
            {promocao.titulo}
          </h2>
          <p className="text-xs text-[#F2F2F2]/90 max-w-xl">
            {promocao.descricao?.trim() || formatarRegraPromocao(promocao)}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl bg-[#1F2120]/80 border border-[#F2D091]/15 px-4 py-2.5 text-xs text-[#F2F2F2]/90">
            <Tag className="h-4 w-4 text-[#F2A71B]" />
            <span>{formatarRegraPromocao(promocao)}</span>
          </div>

          <Link
            href="/catalog?filtro=promocao"
            className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#F2911B] px-5 py-2.5 text-xs font-extrabold text-[#1F2120] transition-all hover:bg-[#F2A71B] active:scale-95 shadow-lg shadow-[#F2911B]/25"
          >
            Ver Ofertas <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  )
}
