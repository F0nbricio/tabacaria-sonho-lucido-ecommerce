'use client'

import { useState, useEffect, Suspense, useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import { criarClienteSupabase } from '@/lib/supabase/client'
import { Mail, Lock, User as UserIcon, ArrowRight, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react'

function AuthFormContent() {
  const searchParams = useSearchParams()
  const redirectTo = searchParams.get('redirectTo')

  const [modo, setModo] = useState<'login' | 'cadastro'>('login')
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')

  const [carregando, setCarregando] = useState(false)
  const [verificandoSessao, setVerificandoSessao] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [sucesso, setSucesso] = useState<string | null>(null)

  const resolverDestino = useCallback(async (
    supabase: ReturnType<typeof criarClienteSupabase>,
    user: User | null | undefined
  ) => {
    if (redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('/auth')) {
      return redirectTo
    }

    let ehAdmin =
      user?.user_metadata?.role === 'admin' ||
      user?.app_metadata?.role === 'admin' ||
      Boolean(user?.email?.includes('admin'))

    if (!ehAdmin && user?.id) {
      const { data: perfil } = await supabase
        .from('perfis')
        .select('role, is_admin')
        .eq('id', user.id)
        .maybeSingle()

      if (perfil?.role === 'admin' || perfil?.is_admin === true) {
        ehAdmin = true
      }
    }

    return ehAdmin ? '/admin' : '/'
  }, [redirectTo])

  // Se o usuário já estiver autenticado ao abrir /auth/login, redireciona imediatamente
  useEffect(() => {
    const supabase = criarClienteSupabase()

    supabase.auth.getUser().then(async ({ data: { user } }: { data: { user: User | null } }) => {
      if (user) {
        const destino = await resolverDestino(supabase, user)
        window.location.href = destino ?? '/'
      } else {
        setVerificandoSessao(false)
      }
    })
  }, [resolverDestino])

  const alternarModo = (novoModo: 'login' | 'cadastro') => {
    setModo(novoModo)
    setNome('')
    setEmail('')
    setSenha('')
    setErro(null)
    setSucesso(null)
  }

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setCarregando(true)
    setErro(null)
    setSucesso(null)

    const supabase = criarClienteSupabase()

    try {
      if (modo === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password: senha,
        })

        if (error) {
          if (error.message.includes('Invalid login credentials')) {
            throw new Error('E-mail ou senha incorretos.')
          }
          throw error
        }

        const destino = await resolverDestino(supabase, data.user)
        window.location.href = (destino ?? "/")
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password: senha,
          options: {
            data: {
              full_name: nome,
            },
          },
        })

        if (error) throw error

        setSucesso('Conta criada com sucesso! Redirecionando...')

        const { data: loginData, error: erroLogin } = await supabase.auth.signInWithPassword({
          email,
          password: senha,
        })

        if (!erroLogin) {
          const destino = await resolverDestino(supabase, loginData.user)
          window.location.href = (destino ?? "/")
        }
      }
    } catch (err: unknown) {
      const erroObj = err as { message?: string }
      setErro(erroObj?.message || 'Ocorreu um erro ao processar a solicitação.')
      setCarregando(false)
    }
  }

  if (verificandoSessao) {
    return (
      <div className="flex min-h-[80vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#F2A71B]" />
      </div>
    )
  }

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-3xl bg-[#23402F] border border-[#F2D091]/15 p-8 shadow-2xl space-y-6">
        {/* Toggle Entrar / Criar Conta */}
        <div className="grid grid-cols-2 rounded-2xl bg-[#1F2120] p-1.5 border border-[#F2D091]/15">
          <button
            type="button"
            onClick={() => alternarModo('login')}
            className={`rounded-xl py-2.5 text-xs font-extrabold transition-all ${
              modo === 'login'
                ? 'bg-[#F2911B] text-[#1F2120] shadow-lg shadow-[#F2911B]/25'
                : 'text-[#F2D091]/80 hover:text-[#F2F2F2]'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => alternarModo('cadastro')}
            className={`rounded-xl py-2.5 text-xs font-extrabold transition-all ${
              modo === 'cadastro'
                ? 'bg-[#F2911B] text-[#1F2120] shadow-lg shadow-[#F2911B]/25'
                : 'text-[#F2D091]/80 hover:text-[#F2F2F2]'
            }`}
          >
            Criar Conta
          </button>
        </div>

        {/* Título Dinâmico */}
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-extrabold text-[#F2F2F2]">
            {modo === 'login' ? 'Acessar sua conta' : 'Criar nova conta'}
          </h1>
          <p className="text-xs text-[#F2D091]/80">
            {modo === 'login'
              ? 'Gerencie os seus pedidos e acompanhe as entregas'
              : 'Cadastre-se para realizar compras de forma rápida e segura'}
          </p>
        </div>

        {/* Alertas de Erro / Sucesso */}
        {erro && (
          <div className="flex items-center gap-2 rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{erro}</span>
          </div>
        )}

        {sucesso && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3 text-xs text-emerald-400">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{sucesso}</span>
          </div>
        )}

        {/* Formulário */}
        <form onSubmit={handleAuth} className="space-y-4">
          {modo === 'cadastro' && (
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-[#F2D091]/80 uppercase" htmlFor="app-auth-login-page-campo-1">
                Nome Completo
              </label>
              <div className="relative">
                <UserIcon className="absolute left-3.5 top-3 h-4 w-4 text-[#F2D091]/65" />
                <input
                  type="text"
                  required
                  placeholder="Seu nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 pl-10 pr-4 py-2.5 text-xs text-[#F2F2F2] placeholder-[#F2D091]/40 outline-none focus:border-[#F2A71B]"
                 id="app-auth-login-page-campo-1" name="app-auth-login-page-campo-1"/>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-[#F2D091]/80 uppercase" htmlFor="app-auth-login-page-campo-2">E-mail</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#F2D091]/65" />
              <input
                type="email"
                required
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 pl-10 pr-4 py-2.5 text-xs text-[#F2F2F2] placeholder-[#F2D091]/40 outline-none focus:border-[#F2A71B]"
               id="app-auth-login-page-campo-2" name="app-auth-login-page-campo-2"/>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-[#F2D091]/80 uppercase" htmlFor="app-auth-login-page-campo-3">Senha</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#F2D091]/65" />
              <input
                type="password"
                required
                minLength={6}
                placeholder="••••••••"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 pl-10 pr-4 py-2.5 text-xs text-[#F2F2F2] placeholder-[#F2D091]/40 outline-none focus:border-[#F2A71B]"
               id="app-auth-login-page-campo-3" name="app-auth-login-page-campo-3"/>
            </div>
          </div>

          <button
            type="submit"
            disabled={carregando}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F2911B] py-3.5 text-sm font-extrabold text-[#1F2120] transition-all hover:bg-[#F2A71B] active:bg-amber-700 disabled:opacity-50 shadow-lg shadow-[#F2911B]/25"
          >
            {carregando ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Entrando...
              </>
            ) : (
              <>
                {modo === 'login' ? 'Entrar na Conta' : 'Concluir Cadastro'} <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        {/* Rodapé de Segurança */}
        <div className="rounded-xl bg-[#1F2120]/70 border border-[#F2D091]/15 p-3 text-center">
          <p className="text-[11px] text-[#F2D091]/80 flex items-center justify-center gap-1.5 font-medium">
            <ShieldCheck className="h-4 w-4 text-[#F2A71B]" /> Ambiente seguro. Acesso restrito a maiores de 18 anos.
          </p>
        </div>
      </div>
    </div>
  )
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[80vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#F2A71B]" />
        </div>
      }
    >
      <AuthFormContent />
    </Suspense>
  )
}

