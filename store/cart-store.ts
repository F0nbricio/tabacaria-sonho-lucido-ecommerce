import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

export interface ItemCarrinho {
  produtoId: string
  variacaoId: string
  nomeProduto: string
  nomeVariacao: string
  precoUnitario: number
  precoPromocional?: number
  quantidade: number
  imagemUrl: string
}

interface CarrinhoState {
  itens: ItemCarrinho[]
  adicionarItem: (item: ItemCarrinho) => void
  removerItem: (variacaoId: string) => void
  atualizarQuantidade: (variacaoId: string, quantidade: number) => void
  limparCarrinho: () => void

  // Métodos de cálculo
  obterTotalItens: () => number
  obterTotalSemDesconto: () => number
  obterDescontoPromocionalDireto: () => number
  obterDescontoLeve3Pague2: () => number
  obterTotalFinal: () => number
}

export const useCarrinhoStore = create<CarrinhoState>()(
  persist(
    (set, get) => ({
      itens: [],

      adicionarItem: (novoItem) => {
        set((state) => {
          const itemExistenteIndex = state.itens.findIndex(
            (item) => item.variacaoId === novoItem.variacaoId
          )

          if (itemExistenteIndex > -1) {
            const novosItens = [...state.itens]
            novosItens[itemExistenteIndex].quantidade += novoItem.quantidade
            return { itens: novosItens }
          }

          return { itens: [...state.itens, novoItem] }
        })
      },

      removerItem: (variacaoId) => {
        set((state) => ({
          itens: state.itens.filter((item) => item.variacaoId !== variacaoId),
        }))
      },

      atualizarQuantidade: (variacaoId, quantidade) => {
        set((state) => {
          if (quantidade <= 0) {
            return {
              itens: state.itens.filter((item) => item.variacaoId !== variacaoId),
            }
          }
          return {
            itens: state.itens.map((item) =>
              item.variacaoId === variacaoId ? { ...item, quantidade } : item
            ),
          }
        })
      },

      limparCarrinho: () => set({ itens: [] }),

      obterTotalItens: () => {
        return get().itens.reduce((acc, item) => acc + item.quantidade, 0)
      },

      // Subtotal considerando o preço cheio (de tabela)
      obterTotalSemDesconto: () => {
        return get().itens.reduce(
          (acc, item) => acc + item.precoUnitario * item.quantidade,
          0
        )
      },

      // Economia gerada por produtos que têm 'precoPromocional' individual
      obterDescontoPromocionalDireto: () => {
        return get().itens.reduce((acc, item) => {
          if (item.precoPromocional && item.precoPromocional < item.precoUnitario) {
            const descontoUnitario = item.precoUnitario - item.precoPromocional
            return acc + descontoUnitario * item.quantidade
          }
          return acc
        }, 0)
      },

      // Regra "Leve 3, Pague 2": ordena todas as unidades do carrinho por valor e zera o valor de cada 3º item
      obterDescontoLeve3Pague2: () => {
        const itens = get().itens

        // Expande todas as unidades individuais
        const unidadesPrecos: number[] = []
        itens.forEach((item) => {
          const precoEfetivo =
            item.precoPromocional && item.precoPromocional < item.precoUnitario
              ? item.precoPromocional
              : item.precoUnitario

          for (let i = 0; i < item.quantidade; i++) {
            unidadesPrecos.push(precoEfetivo)
          }
        })

        // Ordena do mais caro para o mais barato
        unidadesPrecos.sort((a, b) => b - a)

        let valorDescontoTotal = 0

        // A cada grupo de 3 itens, o 3º (mais barato do trio) é grátis
        for (let i = 0; i < unidadesPrecos.length; i++) {
          if ((i + 1) % 3 === 0) {
            valorDescontoTotal += unidadesPrecos[i]
          }
        }

        return valorDescontoTotal
      },

      // Total final líquido aplicando todas as regras de desconto
      obterTotalFinal: () => {
        const subtotal = get().obterTotalSemDesconto()
        const descontoDireto = get().obterDescontoPromocionalDireto()
        const descontoLeve3Pague2 = get().obterDescontoLeve3Pague2()

        const totalCalculado = subtotal - descontoDireto - descontoLeve3Pague2
        return Math.max(0, totalCalculado)
      },
    }),
    {
      name: 'tabacaria-carrinho-storage',
      storage: createJSONStorage(() => localStorage),
    }
  )
)