import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { Plus } from 'lucide-react'
import { criarClienteSupabaseServidor } from '@/lib/supabase/server'
import { ProductRowClient } from '@/components/modules/admin/product-row-client'

interface VariacaoAdmin {
  id: string
  nomeVariacao: string
  preco: number
  quantidadeEstoque: number
}

interface ProdutoAdmin {
  id: string
  nome: string
  marca?: string
  ativo: boolean
  variacoes: VariacaoAdmin[]
}

async function TabelaProdutos() {
  await connection()

  const supabase = await criarClienteSupabaseServidor()

  // Consulta resiliente usando (*) para evitar erros de colunas inexistentes na tabela de variações
  const { data, error } = await supabase
    .from('produtos')
    .select(`
      id,
      nome,
      marca,
      ativo,
      variacoes:variacoes_produto(*)
    `)
    .order('criado_em', { ascending: false })

  if (error) {
    console.error('Erro ao carregar produtos no admin:', error.message)
    return <div className="p-4 text-red-400">Erro ao carregar a lista de produtos.</div>
  }

  const produtos: ProdutoAdmin[] = (data || []).map((p) => ({
    id: p.id,
    nome: p.nome,
    marca: p.marca,
    ativo: p.ativo,
    variacoes: (p.variacoes || []).map((v: { id: string; nome_variacao?: string; nome?: string; titulo?: string; preco: number; quantidade_estoque?: number; estoque?: number }) => ({
      id: v.id,
      nomeVariacao: v.nome_variacao || v.nome || v.titulo || 'Padrão',
      preco: Number(v.preco),
      quantidadeEstoque: Number(v.quantidade_estoque ?? v.estoque ?? 0),
    })),
  }))

  return (
    <div className="rounded-2xl bg-[#23402F] border border-[#F2D091]/15 overflow-hidden">
      <table className="w-full text-left text-sm text-[#F2D091]/80">
        <thead className="bg-[#1F2120] text-xs font-semibold uppercase tracking-wider text-[#F2D091]/65 border-b border-[#F2D091]/15">
          <tr>
            <th className="p-4">Produto</th>
            <th className="p-4">Marca</th>
            <th className="p-4">Variações / Preço</th>
            <th className="p-4">Estoque Total</th>
            <th className="p-4">Status</th>
            <th className="p-4 text-right">Ações</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {produtos.map((produto) => (
            <ProductRowClient key={produto.id} produto={produto} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function AdminProductsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F2F2F2]">Produtos & Estoque</h1>
          <p className="text-xs text-[#F2D091]/80 mt-1">Gerencie os itens do catálogo e a disponibilidade em estoque</p>
        </div>

        <Link
          href="/admin/products/new"
          className="flex items-center gap-2 rounded-xl bg-[#F2911B] px-4 py-2.5 text-sm font-bold text-[#1F2120] transition-colors hover:bg-[#F2A71B] shadow-lg shadow-[#F2911B]/25"
        >
          <Plus className="h-5 w-5" /> Cadastrar Produto
        </Link>
      </div>

      <Suspense fallback={<div className="h-64 rounded-2xl bg-[#23402F] border border-[#F2D091]/15 animate-pulse" />}>
        <TabelaProdutos />
      </Suspense>
    </div>
  )
}