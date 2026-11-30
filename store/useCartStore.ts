import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

export interface CartItem {
  id: string
  produtoId?: string
  variacaoId?: string
  nome: string
  preco: number
  quantidade: number
  imagemUrl?: string
}

interface CartStoreState {
  itens: CartItem[]
  aberto: boolean
  _hasHydrated: boolean
  setHasHydrated: (val: boolean) => void
  addItem: (item: Record<string, unknown>) => void
  adicionarItem: (item: Record<string, unknown>) => void
  removeItem: (id: string) => void
  removerItem: (id: string) => void
  updateQuantity: (id: string, quantidade: number) => void
  atualizarQuantidade: (id: string, quantidade: number) => void
  clearCart: () => void
  limparCarrinho: () => void
  abrirCarrinho: () => void
  openCart: () => void
  fecharCarrinho: () => void
  closeCart: () => void
  toggleCarrinho: () => void
  obterTotalItens: () => number
  obterSubtotal: () => number
}

function normalizarItem(raw: Record<string, unknown>): CartItem {
  const produtoId = (raw.produtoId ?? raw.produto_id) as string | undefined
  const variacaoId = (raw.variacaoId ?? raw.variacao_id) as string | undefined
  const id = String(raw.id ?? variacaoId ?? produtoId ?? Date.now())
  const nome = String(raw.nome ?? raw.name ?? raw.titulo ?? 'Produto')
  const preco = Number(raw.preco ?? raw.price ?? raw.valor ?? 0) || 0
  const quantidade = Math.max(1, Number(raw.quantidade ?? raw.quantity ?? raw.qtd ?? 1) || 1)
  const imagemUrl = (raw.imagemUrl ?? raw.imagem ?? raw.imageUrl ?? raw.image) as string | undefined

  return {
    id,
    produtoId: produtoId ? String(produtoId) : undefined,
    variacaoId: variacaoId ? String(variacaoId) : undefined,
    nome,
    preco,
    quantidade,
    imagemUrl,
  }
}

export const useCartStore = create<CartStoreState>()(
  persist(
    (set, get) => {
      const adicionarLogica = (raw: Record<string, unknown>) => {
        const novoItem = normalizarItem(raw)

        set((state) => {
          const indiceExistente = state.itens.findIndex(
            (i) =>
              i.id === novoItem.id ||
              (Boolean(novoItem.variacaoId) && i.variacaoId === novoItem.variacaoId)
          )

          if (indiceExistente > -1) {
            const atualizados = [...state.itens]
            const atual = atualizados[indiceExistente]
            atualizados[indiceExistente] = {
              ...atual,
              quantidade: atual.quantidade + novoItem.quantidade,
              preco: novoItem.preco > 0 ? novoItem.preco : atual.preco,
              imagemUrl: novoItem.imagemUrl || atual.imagemUrl,
            }
            return { itens: atualizados }
          }

          return {
            itens: [...state.itens, novoItem],
          }
        })
      }

      const removerLogica = (id: string) => {
        set((state) => ({
          itens: state.itens.filter((i) => i.id !== id && i.variacaoId !== id),
        }))
      }

      const atualizarQtdLogica = (id: string, quantidade: number) => {
        const novaQtd = Number(quantidade) || 0
        if (novaQtd <= 0) {
          removerLogica(id)
          return
        }
        set((state) => ({
          itens: state.itens.map((i) =>
            i.id === id || i.variacaoId === id ? { ...i, quantidade: novaQtd } : i
          ),
        }))
      }

      const limparLogica = () => set({ itens: [] })

      return {
        itens: [],
        aberto: false,
        _hasHydrated: false,
        setHasHydrated: (val) => set({ _hasHydrated: val }),
        addItem: adicionarLogica,
        adicionarItem: adicionarLogica,
        removeItem: removerLogica,
        removerItem: removerLogica,
        updateQuantity: atualizarQtdLogica,
        atualizarQuantidade: atualizarQtdLogica,
        clearCart: limparLogica,
        limparCarrinho: limparLogica,
        abrirCarrinho: () => set({ aberto: true }),
        openCart: () => set({ aberto: true }),
        fecharCarrinho: () => set({ aberto: false }),
        closeCart: () => set({ aberto: false }),
        toggleCarrinho: () => set((state) => ({ aberto: !state.aberto })),
        obterTotalItens: () =>
          get().itens.reduce((acc, item) => acc + (Number(item.quantidade) || 1), 0),
        obterSubtotal: () =>
          get().itens.reduce(
            (acc, item) => acc + (Number(item.preco) || 0) * (Number(item.quantidade) || 1),
            0
          ),
      }
    },
    {
      name: 'tabacaria-store-cart-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ itens: state.itens }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    }
  )
)
