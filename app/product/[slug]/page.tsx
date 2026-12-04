import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { criarClienteSupabaseServidor } from '@/lib/supabase/server'
import { ProductDetailsClient } from '@/components/modules/product/product-details-client'
import { Package, ArrowLeft } from 'lucide-react'

interface PageProps {
  params: Promise<{ slug: string }>
}

interface VariacaoBanco {
  id: string
  nome_variacao?: string
  nome?: string
  titulo?: string
  cor_hex?: string
  sku?: string
  preco: number
  preco_promocional?: number | null
  quantidade_estoque?: number
  estoque?: number
  imagens?: string[]
}

function formatarPrecoBRL(valor: number): string {
  return valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await connection()
  const { slug } = await params
  const supabase = await criarClienteSupabaseServidor()

  const { data: produto } = await supabase
    .from('produtos')
    .select(`
      nome,
      marca,
      descricao,
      variacoes:variacoes_produto(
        preco,
        preco_promocional,
        quantidade_estoque,
        imagens
      )
    `)
    .eq('slug', slug)
    .eq('ativo', true)
    .maybeSingle()

  if (!produto) {
    return {
      title: 'Produto não encontrado | Tabacaria Sonho Lúcido',
      description: 'Confira nosso catálogo completo na Tabacaria Sonho Lúcido.',
    }
  }

  const variacoes = (produto.variacoes as VariacaoBanco[]) || []
  const variacaoComEstoque =
    variacoes.find((v) => Number(v.quantidade_estoque ?? v.estoque ?? 0) > 0) ||
    variacoes[0]

  const precosValidos = variacoes
    .map((v) => Number(v.preco_promocional || v.preco || 0))
    .filter((p) => p > 0)

  const menorPreco =
    precosValidos.length > 0
      ? Math.min(...precosValidos)
      : Number(variacaoComEstoque?.preco_promocional || variacaoComEstoque?.preco || 0)

  const precoFormatado = menorPreco > 0 ? formatarPrecoBRL(menorPreco) : ''
  const imagemPrincipal =
    variacaoComEstoque?.imagens?.[0] ||
    variacoes.flatMap((v) => v.imagens || []).find(Boolean) ||
    undefined

  const tituloCompleto = precoFormatado
    ? `${produto.nome} — ${precoFormatado} | Tabacaria Sonho Lúcido`
    : `${produto.nome} | Tabacaria Sonho Lúcido`

  const descricaoBase = produto.descricao?.trim()
    ? produto.descricao.trim()
    : `${produto.marca ? produto.marca + ' • ' : ''}Compre online na Tabacaria Sonho Lúcido.`

  const descricaoCompleta = precoFormatado
    ? `${precoFormatado} • ${descricaoBase}`
    : descricaoBase

  return {
    title: tituloCompleto,
    description: descricaoCompleta,
    openGraph: {
      type: 'website',
      siteName: 'Tabacaria Sonho Lúcido',
      locale: 'pt_BR',
      title: tituloCompleto,
      description: descricaoCompleta,
      images: imagemPrincipal
        ? [
            {
              url: imagemPrincipal,
              width: 1000,
              height: 1000,
              alt: produto.nome,
            },
          ]
        : [],
    },
    twitter: {
      card: imagemPrincipal ? 'summary_large_image' : 'summary',
      title: tituloCompleto,
      description: descricaoCompleta,
      images: imagemPrincipal ? [imagemPrincipal] : [],
    },
  }
}

async function ConteudoProduto({ params }: { params: Promise<{ slug: string }> }) {
  await connection()

  const { slug } = await params
  const supabase = await criarClienteSupabaseServidor()

  const { data: produto, error } = await supabase
    .from('produtos')
    .select(`
      id,
      nome,
      slug,
      marca,
      descricao,
      ativo,
      variacoes:variacoes_produto(*)
    `)
    .eq('slug', slug)
    .eq('ativo', true)
    .single()

  if (error || !produto) {
    console.error('Erro ao buscar produto por slug:', error?.message)
    return (
      <div className="mx-auto max-w-2xl py-16 text-center space-y-4">
        <Package className="mx-auto h-16 w-16 text-[#F2D091]/50 stroke-1" />
        <h1 className="text-2xl font-extrabold text-[#F2F2F2]">Produto não encontrado</h1>
        <p className="text-xs text-[#F2D091]/80">
          O artigo que procura não existe ou foi removido do catálogo da loja.
        </p>
        <Link
          href="/catalog"
          className="inline-flex items-center gap-2 rounded-xl bg-[#F2911B] px-5 py-3 text-xs font-bold text-[#1F2120] transition-colors hover:bg-[#F2A71B] shadow-lg shadow-[#F2911B]/25"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar ao Catálogo
        </Link>
      </div>
    )
  }

  const variacoesFormatadas = (produto.variacoes || []).map((v: VariacaoBanco) => {
    const nome = v.nome_variacao || v.nome || v.titulo || 'Unidade'
    const estoque = Number(v.quantidade_estoque ?? v.estoque ?? 0)
    return {
      id: v.id,
      nome_variacao: nome,
      nomeVariacao: nome,
      cor_hex: v.cor_hex || undefined,
      sku: v.sku || '',
      preco: Number(v.preco),
      preco_promocional: v.preco_promocional ? Number(v.preco_promocional) : undefined,
      quantidade_estoque: estoque,
      quantidadeEstoque: estoque,
      imagens: v.imagens || [],
    }
  })

  const produtoFormatado = {
    id: produto.id,
    nome: produto.nome,
    slug: produto.slug,
    marca: produto.marca,
    descricao: produto.descricao,
    variacoes: variacoesFormatadas,
  }

  return <ProductDetailsClient produto={produtoFormatado} />
}

export default function ProductPage({ params }: PageProps) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Suspense
        fallback={
          <div className="h-96 w-full animate-pulse rounded-2xl bg-[#23402F] border border-[#F2D091]/15" />
        }
      >
        <ConteudoProduto params={params} />
      </Suspense>
    </div>
  )
}
