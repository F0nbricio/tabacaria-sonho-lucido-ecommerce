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
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
if (!key) {
  return NextResponse.json({ erro: 'Configuração do Supabase ausente.' }, { status: 500 })
}

    const supabase = createClient(supabaseUrl, key, {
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
