import { Suspense } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { connection } from 'next/server'
import { criarClienteSupabaseServidor } from '@/lib/supabase/server'
import { Store, ArrowRight, ShieldCheck, Truck, Clock, Package } from 'lucide-react'

interface Variacao {
  id: string
  nome_variacao: string
  preco: number
  quantidade_estoque: number
  imagens?: string[]
}

interface Produto {
  id: string
  nome: string
  slug: string
  marca?: string
  descricao?: string
  variacoes: Variacao[]
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-80 rounded-2xl bg-[#23402F] border border-[#F2D091]/15 animate-pulse" />
      ))}
    </div>
  )
}

async function ListaProdutosDestaque() {
  await connection()

  const supabase = await criarClienteSupabaseServidor()

  const camposSelect = `
    id,
    nome,
    slug,
    marca,
    descricao,
    variacoes:variacoes_produto(id, nome_variacao, preco, quantidade_estoque, imagens)
  `

  let { data, error } = await supabase
    .from('produtos')
    .select(camposSelect)
    .eq('ativo', true)
    .order('criado_em', { ascending: false })
    .limit(4)

  // Fallback automático caso a coluna de data seja created_at ou não exista
  if (error && (error.code === '42703' || error.message?.includes('criado_em'))) {
    const resCreatedAt = await supabase
      .from('produtos')
      .select(camposSelect)
      .eq('ativo', true)
      .order('created_at', { ascending: false })
      .limit(4)

    data = resCreatedAt.data
    error = resCreatedAt.error

    if (error && (error.code === '42703' || error.message?.includes('created_at'))) {
      const resSemOrdem = await supabase
        .from('produtos')
        .select(camposSelect)
        .eq('ativo', true)
        .limit(4)

      data = resSemOrdem.data
      error = resSemOrdem.error
    }
  }

  if (error) {
    const mensagemLegivel =
      error.message ||
      (typeof error === 'object'
        ? JSON.stringify(error, Object.getOwnPropertyNames(error))
        : String(error))

    console.error(
      `Erro ao procurar produtos em destaque [${error.code || 'ERRO'}]: ${mensagemLegivel}`,
      error.details || '',
      error.hint || ''
    )

    return (
      <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-6 text-center space-y-1">
        <p className="text-sm font-semibold text-red-400">
          Não foi possível carregar os produtos em destaque.
        </p>
        <p className="text-xs text-red-300/70">
          {error.code ? `Código ${error.code}: ` : ''}
          {error.message || 'Verifique a conexão com o banco de dados.'}
        </p>
      </div>
    )
  }

  const produtos: Produto[] = (data || []).map((p) => ({
    id: p.id,
    nome: p.nome,
    slug: p.slug,
    marca: p.marca,
    descricao: p.descricao,
    variacoes: (p.variacoes || []).map(
      (v: {
        id: string
        nome_variacao: string
        preco: number
        quantidade_estoque: number
        imagens?: string[]
      }) => ({
        id: v.id,
        nome_variacao: v.nome_variacao,
        preco: Number(v.preco),
        quantidade_estoque: v.quantidade_estoque,
        imagens: v.imagens,
      })
    ),
  }))

  if (produtos.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#F2D091]/15 p-5 sm:p-8 lg:p-12 text-center text-[#F2D091]/65">
        <Package className="mx-auto h-12 w-12 text-[#F2D091]/50 stroke-1 mb-3" />
        <h3 className="text-lg font-semibold text-[#F2F2F2]">Nenhum produto cadastrado</h3>
        <p className="text-xs text-[#F2D091]/80 mt-1">
          Cadastre novos produtos no painel administrativo para os exibir na página inicial.
        </p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {produtos.map((produto) => {
        const menorPreco =
          produto.variacoes.length > 0
            ? Math.min(...produto.variacoes.map((v) => v.preco))
            : 0

        const imagemPrincipal = produto.variacoes.find(
          (v) => v.imagens && v.imagens.length > 0
        )?.imagens?.[0]

        return (
          <Link
            key={produto.id}
            href={`/product/${produto.slug}`}
            className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#F2D091]/15 bg-[#23402F] transition-all hover:border-[#F2A71B]/50 hover:shadow-lg hover:shadow-amber-500/5"
          >
            <div>
              <div className="relative aspect-square w-full overflow-hidden bg-[#1F2120] flex items-center justify-center">
                {imagemPrincipal ? (
                  <Image
                    src={imagemPrincipal}
                    alt={produto.nome}
                    fill
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <Package className="h-16 w-16 text-zinc-800" />
                )}
              </div>

              <div className="p-5 space-y-2">
                {produto.marca && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#F2A71B]">
                    {produto.marca}
                  </span>
                )}
                <h3 className="text-base font-bold text-[#F2F2F2] group-hover:text-[#F2A71B] transition-colors line-clamp-1">
                  {produto.nome}
                </h3>
                {produto.descricao && (
                  <p className="text-xs text-[#F2D091]/80 line-clamp-2">
                    {produto.descricao}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#F2D091]/15 p-5 pt-3">
              <div>
                <span className="text-[10px] text-[#F2D091]/65 uppercase block">A partir de</span>
                <span className="text-lg font-extrabold text-[#F2F2F2]">
                  R$ {menorPreco.toFixed(2)}
                </span>
              </div>
              <span className="flex items-center gap-1 text-xs font-bold text-[#F2A71B] group-hover:translate-x-1 transition-transform">
                Ver <ArrowRight className="h-4 w-4" />
              </span>
            </div>
          </Link>
        )
      })}
    </div>
  )
}

export default function HomePage() {
  return (
    <div className="space-y-16 py-8">
      {/* Hero Banner */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-[#F2D091]/15 bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 p-8 sm:p-12 lg:p-16">
          <div className="max-w-2xl space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F2A71B]/35 bg-[#F2A71B]/15 px-4 py-1.5 text-xs font-bold text-[#F2A71B]">
              <Store className="h-4 w-4" /> Entrega Expressa no Mesmo Dia
            </div>
            <h1 className="text-2xl sm:text-4xl lg:text-6xl break-words font-extrabold tracking-tight text-[#F2F2F2]">
              A sua tabacaria completa, <span className="text-[#F2A71B]">na sua porta</span>.
            </h1>
            <p className="text-sm text-[#F2D091]/80 sm:text-base">
              Sedas, dichavadores, pites, acessórios e tabacos das melhores marcas com envio imediato via Uber Entrega e 99Entrega.
            </p>
            <div className="flex flex-wrap gap-4 pt-2">
              <Link
                href="/catalog"
                className="flex items-center gap-2 rounded-xl bg-[#F2911B] px-6 py-3.5 text-sm font-bold text-[#1F2120] transition-all hover:bg-[#F2A71B] shadow-lg shadow-[#F2911B]/25"
              >
                Explorar Catálogo <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Diferenciais */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div className="flex items-center gap-4 rounded-2xl border border-[#F2D091]/15 bg-[#23402F]/60 p-6">
            <Truck className="h-8 w-8 text-[#F2A71B] flex-shrink-0" />
            <div>
              <h3 className="font-bold text-[#F2F2F2] text-sm">Uber & 99Entrega</h3>
              <p className="text-xs text-[#F2D091]/80">Receba em minutos no mesmo dia</p>
            </div>
          </div>
          <div className="flex items-center gap-4 rounded-2xl border border-[#F2D091]/15 bg-[#23402F]/60 p-6">
            <ShieldCheck className="h-8 w-8 text-[#F2A71B] flex-shrink-0" />
            <div>
              <h3 className="font-bold text-[#F2F2F2] text-sm">Pagamento via PIX</h3>
              <p className="text-xs text-[#F2D091]/80">Aprovação instantânea e segura</p>
            </div>
          </div>
          <div className="flex items-center gap-4 rounded-2xl border border-[#F2D091]/15 bg-[#23402F]/60 p-6">
            <Clock className="h-8 w-8 text-[#F2A71B] flex-shrink-0" />
            <div>
              <h3 className="font-bold text-[#F2F2F2] text-sm">Atendimento Rápido</h3>
              <p className="text-xs text-[#F2D091]/80">Suporte e acompanhamento direto</p>
            </div>
          </div>
        </div>
      </section>

      {/* Produtos em Destaque */}
      <section id="catalogo" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-center justify-between border-b border-[#F2D091]/15 pb-4">
          <div>
            <h2 className="text-2xl font-extrabold text-[#F2F2F2]">Produtos em Destaque</h2>
            <p className="text-xs text-[#F2D091]/80 mt-1">Os itens mais procurados da nossa loja</p>
          </div>
          <Link
            href="/catalog"
            className="flex items-center gap-1 text-xs font-bold text-[#F2A71B] hover:text-[#F2A71B]"
          >
            Ver Todos <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <Suspense fallback={<GridSkeleton />}>
          <ListaProdutosDestaque />
        </Suspense>
      </section>
    </div>
  )
}
