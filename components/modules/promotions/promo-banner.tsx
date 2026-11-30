'use client'

import { Sparkles, Tag, ArrowRight } from 'lucide-react'
import Link from 'next/link'

export function PromoBanner() {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-amber-950/80 via-zinc-900 to-amber-950/40 border border-[#F2A71B]/35 p-6 shadow-2xl">
      {/* Brilho decorativo de fundo */}
      <div className="absolute -top-12 -right-12 h-40 w-40 rounded-full bg-[#F2A71B]/15 blur-3xl pointer-events-none" />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#F2A71B]/15 border border-[#F2A71B]/35 px-3 py-1 text-xs font-bold text-[#F2A71B]">
            <Sparkles className="h-3.5 w-3.5" /> Ofertão da Semana
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#F2F2F2] uppercase tracking-tight">
            LEVE <span className="text-[#F2A71B]">3</span> E PAGUE APENAS{' '}
            <span className="text-[#F2A71B]">2</span>
          </h2>
          <p className="text-xs text-[#F2F2F2]/90 max-w-xl">
            Adicione 3 produtos quaisquer ao seu carrinho e o item de menor valor sai{' '}
            <strong className="text-[#F2F2F2] font-bold">totalmente de graça</strong>! Desconto aplicado automaticamente no checkout.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl bg-[#1F2120]/80 border border-[#F2D091]/15 px-4 py-2.5 text-xs text-[#F2F2F2]/90">
            <Tag className="h-4 w-4 text-[#F2A71B]" />
            <span>Desconto no Carrinho</span>
          </div>

          <Link
            href="/catalog?filtro=promocao"
            className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#F2911B] px-5 py-2.5 text-xs font-extrabold text-[#1F2120] transition-all hover:bg-[#F2A71B] active:scale-95 shadow-lg shadow-[#F2911B]/25"
          >
            Aproveitar Agora <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  )
}