'use client'

import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

export interface ItemCarrinhoStore {
  id: string
  produtoId: string
  variacaoId: string
  nome: string
  preco: number
  quantidade: number
  imagemUrl: string
}

export interface PayloadAdicionarItem {
  id?: string
  produtoId: string
  variacaoId: string
  nome?: string
  nomeProduto?: string
  nomeVariacao?: string
  preco?: number
  precoUnitario?: number
  quantidade?: number
  imagemUrl?: string
}

export interface CartStoreState {
  itens: ItemCarrinhoStore[]
  aberto: boolean
  _hasHydrated: boolean
  setHasHydrated: (hydrated: boolean) => void
  abrirCarrinho: () => void
  fecharCarrinho: () => void
  addItem: (item: PayloadAdicionarItem) => void
  adicionarItem: (item: PayloadAdicionarItem) => void
  removerItem: (id: string) => void
  atualizarQuantidade: (id: string, quantidade: number) => void
  limparCarrinho: () => void
}

function normalizarItem(payload: PayloadAdicionarItem): ItemCarrinhoStore {
  const qtd = Math.max(1, Math.floor(Number(payload.quantidade) || 1))
  const precoNum = Math.max(0, Number(payload.preco ?? payload.precoUnitario ?? 0))
  const baseNome = (payload.nome || payload.nomeProduto || 'Produto').trim()
  const variacaoStr = payload.nomeVariacao ? ` (${payload.nomeVariacao.trim()})` : ''
  const nomeFinal = payload.nome ? payload.nome.trim() : `${baseNome}${variacaoStr}`
  const idFinal = payload.id || `${payload.produtoId}-${payload.variacaoId}`

  return {
    id: idFinal,
    produtoId: payload.produtoId,
    variacaoId: payload.variacaoId,
    nome: nomeFinal,
    preco: Number.isFinite(precoNum) ? precoNum : 0,
    quantidade: Number.isFinite(qtd) ? qtd : 1,
    imagemUrl: payload.imagemUrl || '',
  }
}

export const useCartStore = create<CartStoreState>()(
  persist(
    (set, get) => ({
      itens: [],
      aberto: false,
      _hasHydrated: false,
      setHasHydrated: (hydrated) => set({ _hasHydrated: Boolean(hydrated) }),
      abrirCarrinho: () => set({ aberto: true }),
      fecharCarrinho: () => set({ aberto: false }),
      addItem: (payload) => {
        const novo = normalizarItem(payload)
        const atuais = get().itens
        const idx = atuais.findIndex((i) => i.id === novo.id)
        if (idx >= 0) {
          const copia = [...atuais]
          copia[idx] = {
            ...copia[idx],
            quantidade: copia[idx].quantidade + novo.quantidade,
            preco: novo.preco > 0 ? novo.preco : copia[idx].preco,
            imagemUrl: novo.imagemUrl || copia[idx].imagemUrl,
          }
          set({ itens: copia, aberto: true })
          return
        }
        set({ itens: [...atuais, novo], aberto: true })
      },
      adicionarItem: (payload) => {
        get().addItem(payload)
      },
      removerItem: (id) => {
        set({ itens: get().itens.filter((i) => i.id !== id) })
      },
      atualizarQuantidade: (id, quantidade) => {
        const qtdNum = Math.floor(Number(quantidade) || 0)
        if (qtdNum <= 0) {
          set({ itens: get().itens.filter((i) => i.id !== id) })
          return
        }
        set({
          itens: get().itens.map((i) => (i.id === id ? { ...i, quantidade: qtdNum } : i)),
        })
      },
      limparCarrinho: () => set({ itens: [] }),
    }),
    {
      name: 'tabacaria-sonho-lucido-cart-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ itens: state.itens }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    }
  )
)
