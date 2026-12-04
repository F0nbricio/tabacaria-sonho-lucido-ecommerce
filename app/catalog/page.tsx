'use client'

import { useSearchParams } from 'next/navigation'
import { useState, useEffect, Suspense } from 'react'
import { criarClienteSupabase } from '@/lib/supabase/client'
import { ProductCard } from '@/components/modules/product/product-card'
import { Produto } from '@/types'
import { Search, SlidersHorizontal, Sparkles, Loader2, PackageX, Tag } from 'lucide-react'

interface CategoriaItem {
  id: string
  nome: string
  slug?: string
}

const ORDEM_SLUGS_CATALOGO = [
  'bags-e-cases',
  'blunts-e-wraps',
  'bongs-e-pipes',
  'dixavadores-e-tesoura',
  'cuias-e-bandejas',
  'isqueiros-e-macaricos',
  'palheiros-e-fumos',
  'sedas-e-piteiras',
  'vidraria-e-fluidos',
  'acessorios-e-artigos',
]

function ordenarCategorias(lista: CategoriaItem[]): CategoriaItem[] {
  return [...lista].sort((a, b) => {
    const idxA = ORDEM_SLUGS_CATALOGO.indexOf(a.slug || '')
    const idxB = ORDEM_SLUGS_CATALOGO.indexOf(b.slug || '')
    return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB)
  })
}

function produtoTemPrecoPromocional(prod: Produto): boolean {
  const vars = prod.variacoes || []
  return vars.some((v) => {
    const raw = v as unknown as {
      preco_promocional?: number | null
      precoPromocional?: number | null
      preco?: number | null
    }
    const promo = Number(raw.preco_promocional ?? raw.precoPromocional ?? 0)
    const normal = Number(raw.preco ?? v.preco ?? 0)
    return promo > 0 && (normal <= 0 || promo < normal)
  })
}

function CatalogoConteudo() {
  const searchParams = useSearchParams()
  const buscaInicialUrl = searchParams?.get('busca') || searchParams?.get('q') || ''
  const filtroUrl = searchParams?.get('filtro') || ''

  const [produtos, setProdutos] = useState<Produto[]>([])
  const [categorias, setCategorias] = useState<CategoriaItem[]>([])
  const [carregando, setCarregando] = useState(true)
  const [categoriaSelecionada, setCategoriaSelecionada] = useState('todas')
  const [apenasPromocao, setApenasPromocao] = useState(filtroUrl === 'promocao')
  const [haPromocaoGlobalAtiva, setHaPromocaoGlobalAtiva] = useState(false)
  const [busca, setBusca] = useState(buscaInicialUrl)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setBusca(buscaInicialUrl)
      setApenasPromocao(filtroUrl === 'promocao')
    }, 0)
    return () => window.clearTimeout(timer)
  }, [buscaInicialUrl, filtroUrl])

  const [menuMobileAberto, setMenuMobileAberto] = useState(false)

  useEffect(() => {
    async function carregarCatalogo() {
      const supabase = criarClienteSupabase()

      const [resProdutos, resCategorias, resPromos] = await Promise.all([
        supabase
          .from('produtos')
          .select('id, nome, slug, marca, descricao, categoria_id, categorias_ids, restrito_maioridade, variacoes:variacoes_produto(id, nome_variacao, preco, preco_promocional, quantidade_estoque, imagens)')
          .eq('ativo', true),
        supabase
          .from('categorias')
          .select('id, nome, slug')
          .order('nome', { ascending: true }),
        supabase
          .from('promocoes')
          .select('id')
          .eq('ativa', true)
          .limit(1),
      ])

      setHaPromocaoGlobalAtiva(Boolean(!resPromos.error && resPromos.data && resPromos.data.length > 0))

      if (resCategorias.data && resCategorias.data.length > 0) {
        setCategorias(ordenarCategorias(resCategorias.data.filter((c: CategoriaItem) => c.nome.trim().toLowerCase() !== 'sedas')))
      } else {
        try {
          const respCat = await fetch('/api/categories', { cache: 'no-store' })
          const jsonCat = await respCat.json()
          if (Array.isArray(jsonCat.categorias)) {
            setCategorias(ordenarCategorias(jsonCat.categorias.filter((c: CategoriaItem) => c.nome.trim().toLowerCase() !== 'sedas')))
          }
        } catch {}
      }

      if (resProdutos.error) {
        console.error('Erro ao carregar produtos do Supabase:', resProdutos.error)
      } else if (resProdutos.data) {
        const produtosFormatados: Produto[] = resProdutos.data.map((prod: Record<string, unknown>) => ({
          ...(prod as unknown as Produto),
          categoriaId: (prod.categoria_id as string) || (prod.categoriaId as string) || '',
          restritoMaioridade: Boolean(prod.restrito_maioridade ?? prod.restritoMaioridade ?? false),
        }))
        setProdutos(produtosFormatados)
      }
      setCarregando(false)
    }

    carregarCatalogo()
  }, [])

  const temAlgumDescontoItem = produtos.some(produtoTemPrecoPromocional)

  const produtosFiltrados = produtos.filter((prod) => {
    const raw = prod as unknown as {
      categoria_id?: string
      categorias_ids?: string[]
      categoria?: string
    }
    const listaCats: string[] =
      Array.isArray(raw.categorias_ids) && raw.categorias_ids.length > 0
        ? raw.categorias_ids
        : ([prod.categoriaId, raw.categoria_id, raw.categoria].filter(Boolean) as string[])

    const atendeCategoria =
      categoriaSelecionada === 'todas' || listaCats.includes(categoriaSelecionada)

    const atendePromocao =
      !apenasPromocao ||
      produtoTemPrecoPromocional(prod) ||
      (!temAlgumDescontoItem && haPromocaoGlobalAtiva)

    const termoBusca = busca.toLowerCase().trim()
    const atendeBusca =
      !termoBusca ||
      prod.nome.toLowerCase().includes(termoBusca) ||
      (prod.marca && prod.marca.toLowerCase().includes(termoBusca))

    return atendeCategoria && atendePromocao && atendeBusca
  })

  const listaMenuCategorias: CategoriaItem[] = [
    { id: 'todas', nome: 'Todas as Categorias' },
    ...categorias,
  ]

  return (
    <div className="mx-auto w-full max-w-7xl px-3 sm:px-6 py-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F2F2F2]">Catálogo de Produtos</h1>
          <p className="mt-1 text-xs text-[#F2D091]/80">
            Explore nossa linha completa de produtos e acessórios
          </p>
        </div>

        <button
          type="button"
          onClick={() => setMenuMobileAberto(!menuMobileAberto)}
          className="flex items-center justify-center gap-2 rounded-xl border border-[#F2D091]/15 bg-[#23402F] px-4 py-2.5 text-xs font-bold text-[#F2F2F2] md:hidden cursor-pointer"
        >
          <SlidersHorizontal className="h-4 w-4 text-[#F2A71B]" />
          <span>Filtros & Categorias</span>
        </button>
      </div>

      <div className="flex flex-col gap-8 md:flex-row">
        <aside
          className={`w-full shrink-0 md:w-64 ${
            menuMobileAberto ? 'block' : 'hidden md:block'
          }`}
        >
          <div className="sticky top-24 space-y-6 rounded-2xl border border-[#F2D091]/15 bg-[#23402F]/95 p-5 backdrop-blur-md">
            <div className="space-y-2">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-[#F2D091]/80" htmlFor="app-catalog-page-campo-1">
                Buscar no Catálogo
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Nome ou marca..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] py-2.5 pl-9 pr-4 text-xs text-[#F2F2F2] placeholder-[#F2D091]/45 outline-none transition-colors focus:border-[#F2A71B]"
                 id="app-catalog-page-campo-1" name="app-catalog-page-campo-1"/>
                <Search className="absolute left-3 top-3 h-4 w-4 text-[#F2D091]/65" />
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setApenasPromocao((prev) => !prev)
                  setMenuMobileAberto(false)
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition-all cursor-pointer ${
                  apenasPromocao
                    ? 'border border-[#F2A71B] bg-[#F2A71B]/20 text-[#F2A71B]'
                    : 'border border-[#F2D091]/15 bg-[#1F2120]/70 text-[#F2F2F2] hover:border-[#F2A71B]/50'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Tag className="h-3.5 w-3.5 text-[#F2A71B]" />
                  Apenas em Oferta
                </span>
                {apenasPromocao && <span className="text-[10px] uppercase">Ativo</span>}
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 border-b border-[#F2D091]/15 pb-3">
                <Sparkles className="h-4 w-4 text-[#F2A71B]" />
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#F2F2F2]">
                  Categorias
                </h2>
              </div>

              <nav className="flex flex-col space-y-1 pt-1">
                {listaMenuCategorias.map((cat) => {
                  const ativa = categoriaSelecionada === cat.id

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setCategoriaSelecionada(cat.id)
                        setMenuMobileAberto(false)
                      }}
                      className={`group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition-all cursor-pointer ${
                        ativa
                          ? 'border border-[#F2A71B]/35 bg-[#F2A71B]/15 font-bold text-[#F2A71B]'
                          : 'text-[#F2D091]/80 hover:bg-[#1F2120]/60 hover:text-[#F2F2F2]'
                      }`}
                    >
                      <span>{cat.nome}</span>
                      {ativa && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#F2A71B] shadow-[0_0_8px_rgba(245,158,11,0.8)]" />
                      )}
                    </button>
                  )
                })}
              </nav>
            </div>
          </div>
        </aside>

        <main className="flex-1">
          {carregando ? (
            <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
              <Loader2 className="h-8 w-8 animate-spin text-[#F2A71B]" />
              <span className="text-xs text-[#F2D091]/65">Carregando catálogo...</span>
            </div>
          ) : produtosFiltrados.length === 0 ? (
            <div className="flex min-h-[40vh] flex-col items-center justify-center rounded-2xl border border-dashed border-[#F2D091]/15 bg-[#23402F]/40 p-8 text-center">
              <PackageX className="h-10 w-10 text-[#F2D091]/50 mb-2" />
              <p className="text-sm font-bold text-[#F2F2F2]/90">Nenhum produto encontrado</p>
              <p className="mt-1 text-xs text-[#F2D091]/65">
                Tente alterar a categoria, o filtro de oferta ou o termo de busca.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCategoriaSelecionada('todas')
                  setApenasPromocao(false)
                  setBusca('')
                }}
                className="mt-4 rounded-xl bg-[#1F2120] px-4 py-2 text-xs font-semibold text-[#F2A71B] hover:bg-[#23402F] transition-colors cursor-pointer"
              >
                Limpar Filtros
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {produtosFiltrados.map((produto) => (
                <ProductCard key={produto.id} produto={produto} />
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

export default function CatalogPageWrapper() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-12 text-center text-xs text-[#F2D091]">Carregando catálogo...</div>}>
      <CatalogoConteudo />
    </Suspense>
  )
}
