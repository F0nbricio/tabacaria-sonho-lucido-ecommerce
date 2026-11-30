import { Suspense } from 'react'
import { connection } from 'next/server'
import { criarClienteSupabaseServidor } from '@/lib/supabase/server'
import { ProductForm } from '@/components/modules/admin/product-form'
import { Loader2 } from 'lucide-react'

async function FormularioNovoProduto() {
  await connection()
  const supabase = await criarClienteSupabaseServidor()
  const { data: categorias } = await supabase
    .from('categorias')
    .select('id, nome, slug')
    .order('nome', { ascending: true })

  const listaFiltrada = (categorias || []).filter(
    (c) => c.nome.trim().toLowerCase() !== 'sedas'
  )

  return <ProductForm categoriasIniciais={listaFiltrada} />
}

export default function NewProductPage() {
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#F2F2F2]">Cadastrar Novo Produto</h1>
        <p className="text-xs text-[#F2D091]/80 mt-1">Preencha as informações do produto e suas variações</p>
      </div>
      <Suspense
        fallback={
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#F2A71B]" />
          </div>
        }
      >
        <FormularioNovoProduto />
      </Suspense>
    </div>
  )
}
