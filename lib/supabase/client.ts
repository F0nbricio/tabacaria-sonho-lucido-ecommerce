import { createBrowserClient } from '@supabase/ssr'

let clientesSupabase: ReturnType<typeof createBrowserClient> | null = null

export function criarClienteSupabase() {
  if (clientesSupabase) return clientesSupabase

  clientesSupabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  return clientesSupabase
}