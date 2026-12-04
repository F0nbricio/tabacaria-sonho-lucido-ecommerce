import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const ORDEM_SLUGS = [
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

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !anonKey) {
      return NextResponse.json({ erro: 'Configuração pública do Supabase ausente.' }, { status: 500 })
    }

    const supabase = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data, error } = await supabase
      .from('categorias')
      .select('id, nome, slug')

    if (error) {
      return NextResponse.json({ categorias: [], erro: error.message }, { status: 400 })
    }

    const ordenadas = (data || []).sort((a, b) => {
      const idxA = ORDEM_SLUGS.indexOf(a.slug || '')
      const idxB = ORDEM_SLUGS.indexOf(b.slug || '')
      const posA = idxA === -1 ? 999 : idxA
      const posB = idxB === -1 ? 999 : idxB
      return posA - posB
    })

    return NextResponse.json({ categorias: ordenadas })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao buscar categorias'
    return NextResponse.json({ categorias: [], erro: msg }, { status: 500 })
  }
}
