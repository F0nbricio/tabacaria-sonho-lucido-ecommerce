'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ShoppingBag } from 'lucide-react'
import { Produto } from '@/types'
import { useCarrinhoStore } from '@/store/cart-store'

interface ProductCardProps {
  produto: Produto
}

function lerEstoqueVariacao(v?: Record<string, unknown>): number {
  if (!v) return 0
  const val = v.quantidade_estoque ?? v.quantidadeEstoque ?? v.estoque ?? 0
  const num = Number(val)
  return Number.isNaN(num) ? 0 : num
}

export function ProductCard({ produto }: ProductCardProps) {
  const adicionarItem = useCarrinhoStore((state) => state.adicionarItem)
  const [erroImagem, setErroImagem] = useState(false)

  const variacoes = produto.variacoes || []
  const variacaoDisponivel = variacoes.find(
    (v) => lerEstoqueVariacao(v as unknown as Record<string, unknown>) > 0
  )
  const primeiraVariacao = variacaoDisponivel || variacoes[0]
  const estoqueTotal = variacoes.reduce(
    (acc, v) => acc + Math.max(0, lerEstoqueVariacao(v as unknown as Record<string, unknown>)),
    0
  )
  const esgotado = variacoes.length === 0 || estoqueTotal <= 0

  const varRaw = primeiraVariacao as unknown as {
    preco_promocional?: number
    precoPromocional?: number
    nome_variacao?: string
    nomeVariacao?: string
  }
  const preco =
    varRaw?.preco_promocional ??
    varRaw?.precoPromocional ??
    primeiraVariacao?.preco ??
    0
  const imagemUrl = primeiraVariacao?.imagens?.[0] ?? ''

  const handleAdicionarAoCarrinho = () => {
    if (!primeiraVariacao || esgotado) return

    adicionarItem({
      variacaoId: primeiraVariacao.id,
      produtoId: produto.id,
      nomeProduto: produto.nome,
      nomeVariacao: varRaw?.nome_variacao || varRaw?.nomeVariacao || 'Unidade',
      precoUnitario: Number(preco),
      quantidade: 1,
      imagemUrl: erroImagem ? '' : imagemUrl,
    })
  }

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-xl bg-[#23402F] border border-[#F2D091]/15 transition-all hover:border-[#F2D091]/30">
      <Link href={`/product/${produto.slug}`} className="relative aspect-square w-full bg-[#1F2120] overflow-hidden">
        {imagemUrl && !erroImagem ? (
          <Image
            src={imagemUrl}
            alt={produto.nome}
            fill
            onError={() => setErroImagem(true)}
            className={`object-cover transition-transform duration-300 ${
              esgotado ? 'opacity-45 grayscale' : 'group-hover:scale-105'
            }`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[#F2D091]/50 text-sm">
            Sem Imagem
          </div>
        )}

        {esgotado && (
          <span className="absolute top-3 left-3 z-10 rounded-full border border-red-400/50 bg-red-950/90 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-red-300 shadow-md">
            Esgotado
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        {produto.marca && (
          <span className="text-xs text-[#F2A71B] font-medium uppercase tracking-wider mb-1">
            {produto.marca}
          </span>
        )}

        <Link href={`/product/${produto.slug}`}>
          <h3 className="text-base font-semibold text-[#F2F2F2] line-clamp-1 group-hover:text-[#F2A71B] transition-colors">
            {produto.nome}
          </h3>
        </Link>

        {produto.descricao && (
          <p className="text-xs text-[#F2D091]/80 line-clamp-2 mt-1 flex-1">
            {produto.descricao}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between pt-2 border-t border-[#F2D091]/15">
          <div>
            <span className="block text-[11px] font-medium leading-tight text-[#F2D091]/75">A partir de</span>
            <span className="block text-base sm:text-lg font-black leading-tight text-[#F2F2F2] whitespace-nowrap mt-0.5">
              R$ {Number(preco).toFixed(2)}
            </span>
          </div>

          <button
            type="button"
            disabled={esgotado}
            onClick={handleAdicionarAoCarrinho}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              esgotado
                ? 'border border-red-500/35 bg-red-950/60 text-red-300 cursor-not-allowed'
                : 'bg-[#F2911B] text-[#1F2120] hover:bg-[#F2A71B] active:bg-amber-700 cursor-pointer'
            }`}
          >
            <ShoppingBag className="h-4 w-4" />
            {esgotado ? 'Esgotado' : 'Adicionar'}
          </button>
        </div>
      </div>
    </div>
  )
}
