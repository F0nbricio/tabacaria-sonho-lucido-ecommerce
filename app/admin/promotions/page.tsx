import { Suspense } from 'react'
import { connection } from 'next/server'
import { criarClienteSupabaseServidor } from '@/lib/supabase/server'
import { PromotionsClient, Promocao } from '@/components/modules/admin/promotions-client'

async function ConteudoPromocoes() {
  await connection()

  const supabase = await criarClienteSupabaseServidor()
  const { data, error } = await supabase
    .from('promocoes')
    .select('*')
    .order('criado_em', { ascending: false })

  if (error) {
    return <div className="p-4 text-red-400">Erro ao carregar promoções.</div>
  }

  return <PromotionsClient promocoesIniciais={(data as Promocao[]) || []} />
}

export default function AdminPromotionsPage() {
  return (
    <Suspense fallback={<div className="h-64 rounded-2xl bg-[#23402F] animate-pulse border border-[#F2D091]/15" />}>
      <ConteudoPromocoes />
    </Suspense>
  )
}