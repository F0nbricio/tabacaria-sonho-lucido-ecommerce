'use client'

import { useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useCartStore } from '@/store/useCartStore'
import {
  ArrowLeft,
  ShoppingBag,
  Check,
  ShieldCheck,
  Truck,
  ChevronLeft,
  ChevronRight,
  PackageX,
  Palette,
} from 'lucide-react'

export interface Variacao {
  id: string
  nome_variacao?: string
  nomeVariacao?: string
  cor_hex?: string
  preco: number
  preco_promocional?: number
  quantidade_estoque?: number
  quantidadeEstoque?: number
  imagens?: string[]
}

export interface Produto {
  id: string
  nome: string
  slug: string
  marca?: string
  descricao?: string
  variacoes: Variacao[]
}

interface ProductDetailsClientProps {
  produto: Produto
}

const MAPA_CORES: Record<string, string> = {
  preto: '#18181b',
  preta: '#18181b',
  azul: '#2563eb',
  vermelho: '#dc2626',
  vermelha: '#dc2626',
  verde: '#16a34a',
  amarelo: '#eab308',
  amarela: '#eab308',
  roxo: '#9333ea',
  roxa: '#9333ea',
  laranja: '#ea580c',
  branco: '#f8fafc',
  branca: '#f8fafc',
  rosa: '#ec4899',
  prata: '#94a3b8',
  inox: '#94a3b8',
  cinza: '#6b7280',
  dourado: '#d97706',
  dourada: '#d97706',
  ouro: '#d97706',
  marrom: '#78350f',
  bege: '#d6c7b2',
  transparente: '#e2e8f0',
  'arco-iris': 'linear-gradient(135deg, #ec4899, #eab308, #22c55e, #3b82f6)',
  camaleao: 'linear-gradient(135deg, #ec4899, #8b5cf6, #06b6d4)',
}

function obterNomeVariacao(v?: Variacao): string {
  if (!v) return 'Padrão'
  return v.nome_variacao || v.nomeVariacao || 'Padrão'
}

function obterCorVisual(v?: Variacao): string {
  if (!v) return '#f59e0b'

  if (v.cor_hex && v.cor_hex.trim() !== '' && v.cor_hex.toLowerCase() !== '#f59e0b') {
    return v.cor_hex
  }

  const nome = obterNomeVariacao(v)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()

  for (const [chave, valor] of Object.entries(MAPA_CORES)) {
    if (nome.includes(chave)) {
      return valor
    }
  }

  return v.cor_hex || '#f59e0b'
}

export function ProductDetailsClient({ produto }: ProductDetailsClientProps) {
  const router = useRouter()
  const addItem = useCartStore((state) => state.addItem)

  const [variacaoSelecionada, setVariacaoSelecionada] = useState<Variacao>(
    produto.variacoes?.[0] || {
      id: 'default',
      nome_variacao: 'Padrão',
      preco: 0,
      quantidade_estoque: 0,
      imagens: [],
    }
  )

  const obterEstoqueNum = (v?: Record<string, unknown>): number => {
    if (!v) return 0
    const val = v.quantidade_estoque ?? v.estoque ?? v.quantidadeEstoque ?? 0
    const num = Number(val)
    return Number.isNaN(num) ? 0 : num
  }

  const estoqueAtual = obterEstoqueNum(variacaoSelecionada as unknown as Record<string, unknown>)
  const [quantidade, setQuantidade] = useState(1)
  const [adicionado, setAdicionado] = useState(false)
  const [imagemAtivaIndex, setImagemAtivaIndex] = useState(0)
  const [imagensComErro, setImagensComErro] = useState<Record<string, boolean>>({})

  const imagensGaleria =
    variacaoSelecionada.imagens && variacaoSelecionada.imagens.length > 0
      ? variacaoSelecionada.imagens
      : produto.variacoes.flatMap((v) => v.imagens || []).filter(Boolean)

  const imagemAtual = imagensGaleria[imagemAtivaIndex] || ''
  const imagemAtualFalhou = Boolean(imagemAtual && imagensComErro[imagemAtual])

  const precoAtual = variacaoSelecionada.preco_promocional || variacaoSelecionada.preco
  const temPromocao = Boolean(variacaoSelecionada.preco_promocional)
  const nomeCorSelecionada = obterNomeVariacao(variacaoSelecionada)

  const handleTrocarVariacao = (novaVar: Variacao) => {
    setVariacaoSelecionada(novaVar)
    setImagemAtivaIndex(0)
    const novoEstoque = obterEstoqueNum(novaVar as unknown as Record<string, unknown>)
    if (novoEstoque < quantidade) {
      setQuantidade(Math.max(1, novoEstoque))
    }
  }

  const handleProximaImagem = () => {
    if (imagensGaleria.length <= 1) return
    setImagemAtivaIndex((prev) => (prev + 1) % imagensGaleria.length)
  }

  const handleImagemAnterior = () => {
    if (imagensGaleria.length <= 1) return
    setImagemAtivaIndex((prev) => (prev - 1 + imagensGaleria.length) % imagensGaleria.length)
  }

  const handleAdicionarAoCarrinho = () => {
    if (estoqueAtual <= 0) return

    addItem({
      id: `${produto.id}-${variacaoSelecionada.id}`,
      produtoId: produto.id,
      variacaoId: variacaoSelecionada.id,
      nome: `${produto.nome} (${nomeCorSelecionada})`,
      preco: precoAtual,
      quantidade,
      imagemUrl: imagemAtualFalhou ? '' : imagemAtual,
    })

    setAdicionado(true)
    setTimeout(() => setAdicionado(false), 2000)
  }

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <button
        type="button"
        onClick={() => router.back()}
        className="inline-flex items-center gap-2 text-xs font-semibold text-[#F2D091]/80 hover:text-[#F2F2F2] transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar ao Catálogo
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-6 space-y-4">
          <div className="relative aspect-square w-full overflow-hidden rounded-3xl border border-[#F2D091]/15 bg-[#1F2120] flex items-center justify-center group">
            {imagemAtual && !imagemAtualFalhou ? (
              <Image
                src={imagemAtual}
                alt={produto.nome}
                fill
                priority
                onError={() =>
                  setImagensComErro((prev) => ({ ...prev, [imagemAtual]: true }))
                }
                className="object-cover transition-all duration-300"
              />
            ) : (
              <div className="flex flex-col items-center text-[#F2D091]/50 gap-2">
                <PackageX className="h-16 w-16 stroke-[1.5]" />
                <span className="text-xs">Sem Imagem</span>
              </div>
            )}

            {estoqueAtual <= 0 && (
              <span className="absolute top-4 left-4 z-10 rounded-full border border-red-400/50 bg-red-950/90 px-3.5 py-1.5 text-xs font-black uppercase tracking-wider text-red-300 shadow-lg">
                Esgotado
              </span>
            )}

            {imagensGaleria.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={handleImagemAnterior}
                  aria-label="Imagem anterior"
                  className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-[#F2D091]/30 bg-[#23402F]/80 p-2.5 text-[#F2F2F2] opacity-0 group-hover:opacity-100 hover:bg-[#1F2120] transition-all cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={handleProximaImagem}
                  aria-label="Próxima imagem"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-[#F2D091]/30 bg-[#23402F]/80 p-2.5 text-[#F2F2F2] opacity-0 group-hover:opacity-100 hover:bg-[#1F2120] transition-all cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>

          {imagensGaleria.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-2">
              {imagensGaleria.map((url, idx) => {
                const ativa = idx === imagemAtivaIndex
                const falhou = Boolean(imagensComErro[url])
                return (
                  <button
                    key={url + idx}
                    type="button"
                    onClick={() => setImagemAtivaIndex(idx)}
                    aria-label={`Selecionar imagem ${idx + 1}`}
                    className={`relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border transition-all cursor-pointer ${
                      ativa
                        ? 'border-[#F2A71B] shadow-[0_0_12px_rgba(245,158,11,0.4)]'
                        : 'border-[#F2D091]/15 opacity-60 hover:opacity-100'
                    }`}
                  >
                    {!falhou ? (
                      <Image
                        src={url}
                        alt={`Miniatura ${idx + 1}`}
                        fill
                        onError={() =>
                          setImagensComErro((prev) => ({ ...prev, [url]: true }))
                        }
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[#181A19] text-[10px] text-[#F2D091]/50">
                        N/A
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 space-y-6">
          <div>
            {produto.marca && (
              <span className="text-xs font-extrabold uppercase tracking-widest text-[#F2A71B]">
                {produto.marca}
              </span>
            )}
            <h1 className="text-3xl font-extrabold text-[#F2F2F2] mt-1">{produto.nome}</h1>
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-black text-[#F2A71B]">
              R$ {precoAtual.toFixed(2)}
            </span>
            {temPromocao && (
              <span className="text-base text-[#F2D091]/65 line-through">
                R$ {variacaoSelecionada.preco.toFixed(2)}
              </span>
            )}
          </div>

          {produto.descricao && (
            <p className="text-xs text-[#F2D091]/80 leading-relaxed border-t border-b border-[#F2D091]/15 py-4">
              {produto.descricao}
            </p>
          )}

          <div className="space-y-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#F2F2F2]/90 flex items-center gap-2">
              <Palette className="h-4 w-4 text-[#F2A71B]" />
              Selecione a Cor: <span className="text-[#F2A71B]">{nomeCorSelecionada}</span>
            </span>
            <div className="flex flex-wrap gap-3">
              {produto.variacoes.map((varItem) => {
                const selecionada = varItem.id === variacaoSelecionada.id
                const nomeCor = obterNomeVariacao(varItem)
                const corVisual = obterCorVisual(varItem)
                const estq = obterEstoqueNum(varItem as unknown as Record<string, unknown>)

                return (
                  <button
                    key={varItem.id}
                    type="button"
                    onClick={() => handleTrocarVariacao(varItem)}
                    className={`rounded-2xl border px-4 py-2.5 text-xs font-bold transition-all flex items-center gap-2.5 cursor-pointer ${
                      selecionada
                        ? 'border-[#F2A71B] bg-[#F2A71B]/15 text-[#F2A71B] shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                        : 'border-[#F2D091]/20 bg-[#23402F] text-[#F2F2F2]/90 hover:border-[#F2D091]/40 hover:text-[#F2F2F2]'
                    } ${estq <= 0 ? 'opacity-55' : ''}`}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-white/30 ring-1 ring-black/40 shadow-sm shrink-0"
                      style={{ background: corVisual }}
                    />
                    <span>{nomeCor}</span>
                    {estq <= 0 && (
                      <span className="rounded-md bg-red-500/20 px-1.5 py-0.5 text-[9px] font-black uppercase text-red-300">
                        Esgotado
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-4">
              <div className="flex items-center rounded-2xl border border-[#F2D091]/15 bg-[#1F2120] p-1">
                <button
                  type="button"
                  aria-label="Diminuir quantidade"
                  onClick={() => setQuantidade((q) => Math.max(1, (Number(q) || 1) - 1))}
                  className="h-9 w-9 rounded-xl text-[#F2D091]/80 hover:bg-[#1F2120] hover:text-[#F2F2F2] transition-colors cursor-pointer"
                >
                  -
                </button>
                <span className="w-10 text-center text-xs font-bold text-[#F2F2F2]">
                  {Number.isNaN(Number(quantidade)) || !quantidade ? 1 : quantidade}
                </span>
                <button
                  type="button"
                  aria-label="Aumentar quantidade"
                  onClick={() =>
                    setQuantidade((q) => Math.min(estoqueAtual || 99, (Number(q) || 1) + 1))
                  }
                  className="h-9 w-9 rounded-xl text-[#F2D091]/80 hover:bg-[#1F2120] hover:text-[#F2F2F2] transition-colors cursor-pointer"
                >
                  +
                </button>
              </div>

              <span className="text-xs text-[#F2D091]/80">
                {estoqueAtual > 0 ? (
                  `${estoqueAtual} disponíveis em estoque`
                ) : (
                  <span className="text-red-400 font-bold">Produto Esgotado</span>
                )}
              </span>
            </div>

            <button
              type="button"
              disabled={estoqueAtual <= 0}
              onClick={handleAdicionarAoCarrinho}
              className={`w-full flex items-center justify-center gap-2 rounded-2xl py-4 text-xs font-extrabold uppercase tracking-wider transition-all shadow-lg ${
                adicionado
                  ? 'bg-emerald-600 text-[#F2F2F2]'
                  : 'bg-[#F2911B] text-[#1F2120] hover:bg-[#F2A71B] shadow-[#F2911B]/25'
              } disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer`}
            >
              {estoqueAtual <= 0 ? (
                <>
                  <PackageX className="h-4 w-4" /> Esgotado
                </>
              ) : adicionado ? (
                <>
                  <Check className="h-4 w-4" /> Adicionado ao Carrinho!
                </>
              ) : (
                <>
                  <ShoppingBag className="h-4 w-4" /> Adicionar ao Carrinho
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-[#F2D091]/15 pt-6">
            <div className="flex items-center gap-3 rounded-2xl border border-[#F2D091]/15 bg-[#23402F]/50 p-4">
              <Truck className="h-5 w-5 text-[#F2A71B]" />
              <div>
                <p className="text-xs font-bold text-[#F2F2F2]">Entrega Rápida</p>
                <p className="text-[10px] text-[#F2D091]/80">Enviamos para todo o Brasil</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-[#F2D091]/15 bg-[#23402F]/50 p-4">
              <ShieldCheck className="h-5 w-5 text-[#F2A71B]" />
              <div>
                <p className="text-xs font-bold text-[#F2F2F2]">Compra Segura</p>
                <p className="text-[10px] text-[#F2D091]/80">Pagamento garantido</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
