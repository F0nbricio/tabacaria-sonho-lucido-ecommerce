'use client'

import { Truck, Zap, Store, CheckCircle2 } from 'lucide-react'

interface ShippingThresholdBarProps {
  subtotal: number
  minApp?: number
  minCorreios?: number
}

function formatarMoeda(valor: number): string {
  const seguro = Number.isFinite(valor) && valor > 0 ? valor : 0
  return seguro.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function ShippingThresholdBar({
  subtotal,
  minApp = 10,
  minCorreios = 100,
}: ShippingThresholdBarProps) {
  const subtotalSeguro = Number.isFinite(subtotal) && subtotal > 0 ? subtotal : 0
  const limiteApp = Math.max(1, Number(minApp) || 10)
  const limiteCorreios = Math.max(limiteApp + 1, Number(minCorreios) || 100)

  const faltaApp = Math.max(0, Number((limiteApp - subtotalSeguro).toFixed(2)))
  const faltaCorreios = Math.max(0, Number((limiteCorreios - subtotalSeguro).toFixed(2)))

  const liberouApp = faltaApp === 0
  const liberouCorreios = faltaCorreios === 0

  const progressoCorreiosPct = Math.min(
    100,
    Math.max(0, Number(((subtotalSeguro / limiteCorreios) * 100).toFixed(1)))
  )
  const marcaAppPct = Math.min(
    95,
    Math.max(5, Number(((limiteApp / limiteCorreios) * 100).toFixed(1)))
  )

  return (
    <div className="rounded-2xl border border-[#F2D091]/20 bg-[#1F2120]/90 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-extrabold uppercase tracking-wider text-[#F2A71B]">
          Progresso para Liberação de Envios
        </span>
        <span className="text-[11px] font-semibold text-[#F2D091]/80">
          Subtotal atual: <strong className="text-[#F2F2F2]">R$ {formatarMoeda(subtotalSeguro)}</strong>
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#181A19] border border-[#F2D091]/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#F2911B] via-amber-400 to-emerald-400 transition-all duration-300"
            style={{ width: `${progressoCorreiosPct}%` }}
          />
          <span
            title={`Mínimo App: R$ ${formatarMoeda(limiteApp)}`}
            className="absolute top-0 bottom-0 w-0.5 bg-[#F2F2F2]/60"
            style={{ left: `${marcaAppPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-[#F2D091]/65">
          <span>R$ 0,00</span>
          <span>App: R$ {formatarMoeda(limiteApp)}</span>
          <span>Correios: R$ {formatarMoeda(limiteCorreios)}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
            liberouApp
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              : 'border-[#F2D091]/15 bg-[#23402F]/50 text-[#F2F2F2]/90'
          }`}
        >
          {liberouApp ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          ) : (
            <Zap className="h-3.5 w-3.5 text-[#F2A71B] shrink-0" />
          )}
          <span className="leading-snug">
            {liberouApp ? (
              <strong>App (Uber/99) liberado</strong>
            ) : (
              <>
                Faltam <strong>R$ {formatarMoeda(faltaApp)}</strong> p/ App
              </>
            )}
          </span>
        </div>

        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
            liberouCorreios
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              : 'border-[#F2D091]/15 bg-[#23402F]/50 text-[#F2F2F2]/90'
          }`}
        >
          {liberouCorreios ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          ) : (
            <Truck className="h-3.5 w-3.5 text-[#F2A71B] shrink-0" />
          )}
          <span className="leading-snug">
            {liberouCorreios ? (
              <strong>Correios liberado</strong>
            ) : (
              <>
                Faltam <strong>R$ {formatarMoeda(faltaCorreios)}</strong> p/ Correios
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-emerald-200">
          <Store className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span className="leading-snug">
            <strong>Retirar na Loja</strong> grátis sempre
          </span>
        </div>
      </div>
    </div>
  )
}
