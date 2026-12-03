/* eslint-disable @next/next/no-img-element */
'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useCartStore } from '@/store/useCartStore'
import {
  ShoppingBag,
  X,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  PackageOpen,
} from 'lucide-react'

export function CartDrawer() {
  const router = useRouter()
  const [montado, setMontado] = useState(false)

  const itens = useCartStore((state) => state.itens)
  const aberto = useCartStore((state) => state.aberto)
  const fecharCarrinho = useCartStore((state) => state.fecharCarrinho)
  const removerItem = useCartStore((state) => state.removerItem)
  const atualizarQuantidade = useCartStore((state) => state.atualizarQuantidade)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMontado(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!aberto) return
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fecharCarrinho()
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = originalOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [aberto, fecharCarrinho])

  if (!montado || !aberto) return null

  const subtotal = itens.reduce(
    (acc, item) => acc + (Number(item.preco) || 0) * (Number(item.quantidade) || 1),
    0
  )

  const totalUnidades = itens.reduce(
    (acc, item) => acc + (Number(item.quantidade) || 1),
    0
  )

  const handleIrParaCheckout = () => {
    fecharCarrinho()
    router.push('/checkout')
  }

  const drawerContent = (
    <div className="fixed inset-0 z-[9999] flex justify-end" data-cart-open="true">
      <div
        onClick={fecharCarrinho}
        className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Seu Carrinho"
        className="relative z-10 flex h-[100dvh] w-full max-w-md flex-col bg-[#181A19] border-l border-[#F2D091]/20 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#F2D091]/15 bg-[#1F2120] px-6 py-5 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#F2A71B]" />
            <h2 className="text-sm font-black uppercase tracking-wider text-[#F2F2F2]">
              Seu Carrinho
            </h2>
            {totalUnidades > 0 && (
              <span className="rounded-full bg-[#F2A71B]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#F2A71B]">
                {totalUnidades} {totalUnidades === 1 ? 'item' : 'itens'}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={fecharCarrinho}
            className="rounded-xl p-2 text-[#F2D091]/75 hover:bg-[#23402F] hover:text-[#F2F2F2] transition-colors cursor-pointer"
            title="Fechar Carrinho"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-3.5">
          {itens.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12 space-y-3">
              <PackageOpen className="h-14 w-14 text-[#F2D091]/40 stroke-[1.5]" />
              <p className="text-sm font-bold text-[#F2F2F2]">Seu carrinho está vazio</p>
              <p className="text-xs text-[#F2D091]/70 max-w-xs">
                Explore o catálogo e adicione seus produtos favoritos para continuar.
              </p>
            </div>
          ) : (
            itens.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3.5 rounded-2xl border border-[#F2D091]/15 bg-[#23402F]/60 p-3.5"
              >
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#F2D091]/15 bg-[#1F2120] flex items-center justify-center">
                  {item.imagemUrl ? (
                    <img
                      src={item.imagemUrl}
                      alt={item.nome}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ShoppingBag className="h-6 w-6 text-[#F2D091]/40" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-[#F2F2F2] leading-snug line-clamp-2">
                      {item.nome}
                    </p>
                    <button
                      type="button"
                      onClick={() => removerItem(item.id)}
                      className="rounded-lg p-1 text-[#F2D091]/60 hover:bg-red-500/15 hover:text-red-400 transition-colors shrink-0 cursor-pointer"
                      title="Remover item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[#F2A71B]">
                      R$ {((Number(item.preco) || 0) * (Number(item.quantidade) || 1)).toFixed(2)}
                    </span>

                    <div className="flex items-center rounded-xl border border-[#F2D091]/15 bg-[#1F2120] p-0.5">
                      <button
                        type="button"
                        onClick={() => atualizarQuantidade(item.id, item.quantidade - 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#F2D091]/80 hover:bg-[#23402F] hover:text-[#F2F2F2] transition-colors cursor-pointer"
                        title="Diminuir quantidade"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center text-xs font-extrabold text-[#F2F2F2]">
                        {item.quantidade}
                      </span>
                      <button
                        type="button"
                        onClick={() => atualizarQuantidade(item.id, item.quantidade + 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#F2D091]/80 hover:bg-[#23402F] hover:text-[#F2F2F2] transition-colors cursor-pointer"
                        title="Aumentar quantidade"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {itens.length > 0 && (
          <div className="border-t border-[#F2D091]/15 bg-[#1F2120] px-6 py-5 space-y-4 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F2D091]/80">Subtotal</span>
              <span className="text-xl font-black text-[#F2A71B]">
                R$ {subtotal.toFixed(2)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleIrParaCheckout}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F2911B] py-4 text-xs font-extrabold uppercase tracking-wider text-[#1F2120] hover:bg-[#F2A71B] transition-all shadow-lg shadow-[#F2911B]/25 cursor-pointer"
            >
              Finalizar Compra <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </aside>
    </div>
  )

  return createPortal(drawerContent, document.body)
}
