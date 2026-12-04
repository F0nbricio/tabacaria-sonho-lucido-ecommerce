import { Suspense } from 'react'
import { connection } from 'next/server'
import { criarClienteSupabaseServidor } from '@/lib/supabase/server'
import { ProductForm, VariacaoForm } from '@/components/modules/admin/product-form'
import { Loader2 } from 'lucide-react'

interface VariacaoBanco {
  id: string
  nome_variacao?: string
  nome?: string
  cor_hex?: string
  sku?: string
  preco?: number | string
  preco_promocional?: number | string
  quantidade_estoque?: number | string
  estoque?: number | string
  permite_entrega_app?: boolean
  permite_correios?: boolean
  imagens?: string[]
}

const CORES_MAPA: Record<string, string> = {
  preto: '#18181b',
  azul: '#2563eb',
  vermelho: '#dc2626',
  verde: '#16a34a',
  amarelo: '#eab308',
  roxo: '#9333ea',
  laranja: '#ea580c',
  branco: '#f8fafc',
  rosa: '#ec4899',
  prata: '#94a3b8',
  inox: '#94a3b8',
  'arco-iris': '#f43f5e',
  camaleao: '#f43f5e',
}

function inferirCorHex(nomeVariacao?: string, corHex?: string): string {
  if (corHex) return corHex
  if (nomeVariacao) {
    const norm = nomeVariacao
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
    for (const [k, hex] of Object.entries(CORES_MAPA)) {
      if (norm.includes(k)) return hex
    }
  }
  return '#f59e0b'
}

async function FormularioEdicao({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  const { id: produtoId } = await params
  const supabase = await criarClienteSupabaseServidor()

  const [{ data, error }, { data: categoriasData }] = await Promise.all([
    supabase
      .from('produtos')
      .select(`
        id,
        nome,
        slug,
        marca,
        categoria_id,
        categorias_ids,
        descricao,
        ativo,
        permite_entrega_app,
        permite_correios,
        variacoes:variacoes_produto(
          id,
          nome_variacao,
          cor_hex,
          sku,
          preco,
          preco_promocional,
          quantidade_estoque,
          permite_entrega_app,
          permite_correios,
          imagens
        )
      `)
      .eq('id', produtoId)
      .single(),
    supabase
      .from('categorias')
      .select('id, nome, slug')
      .order('nome', { ascending: true }),
  ])

  if (error || !data) {
    return <div className="p-4 text-red-400">Produto não encontrado.</div>
  }

  const variacoesFormatadas: VariacaoForm[] = (
    (data.variacoes as VariacaoBanco[]) || []
  ).map((v) => {
    const nomeVar = v.nome_variacao || v.nome || 'Unidade'
    return {
      id: v.id,
      nome_variacao: nomeVar,
      cor_hex: inferirCorHex(nomeVar, v.cor_hex),
      sku: v.sku || '',
      preco: Number(v.preco || 0),
      preco_promocional: v.preco_promocional ? Number(v.preco_promocional) : undefined,
      quantidade_estoque: Number(v.quantidade_estoque ?? v.estoque ?? 0),
      permite_entrega_app: v.permite_entrega_app ?? true,
      permite_correios: v.permite_correios ?? true,
      imagensUrl: v.imagens || [],
    }
  })

  const produtoInicial = {
    id: data.id,
    nome: data.nome,
    slug: data.slug,
    marca: data.marca,
    categoria_id: data.categoria_id,
    categorias_ids: Array.isArray(data.categorias_ids)
      ? data.categorias_ids
      : data.categoria_id
      ? [data.categoria_id]
      : [],
    descricao: data.descricao,
    ativo: data.ativo,
    permite_entrega_app: data.permite_entrega_app ?? true,
    permite_correios: data.permite_correios ?? true,
    variacoes: variacoesFormatadas,
  }

  const categoriasFiltradas = (categoriasData || []).filter(
    (c) => c.nome.trim().toLowerCase() !== 'sedas'
  )
  return <ProductForm produtoInicial={produtoInicial} categoriasIniciais={categoriasFiltradas} />
}

export default function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#F2F2F2]">Editar Produto</h1>
        <p className="text-xs text-[#F2D091]/80 mt-1">Atualize as informações, preços ou estoque do produto</p>
      </div>
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#F2A71B]" />
          </div>
        }
      >
        <FormularioEdicao params={params} />
      </Suspense>
    </div>
  )
}
