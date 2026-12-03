'use client'

import { useState, useEffect, useRef, Suspense } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { User, Session, AuthChangeEvent } from '@supabase/supabase-js'
import { criarClienteSupabase } from '@/lib/supabase/client'
import { CartDrawer } from '@/components/modules/cart/cart-drawer'
import { useCartStore } from '@/store/useCartStore'
import {
  User as UserIcon,
  Store,
  ShieldCheck,
  Package,
  LogOut,
  LogIn,
  ShoppingBag,
  Menu,
  X,
  Search,
} from 'lucide-react'

const MARCAS_DESTAQUE = ['Smoking', 'RAW', 'Clipper', 'Bem Bolado']

function NavbarContent() {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [usuario, setUsuario] = useState<User | null>(null)
  const [ehAdmin, setEhAdmin] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [hidratado, setHidratado] = useState(false)

  const termoUrl = searchParams?.get('busca') || searchParams?.get('q') || ''
  const [termoBusca, setTermoBusca] = useState(termoUrl)
  const [sugestoesAbertas, setSugestoesAbertas] = useState(false)
  const buscaContainerRef = useRef<HTMLDivElement>(null)

  const itens = useCartStore((state) => state.itens)
  const abrirCarrinho = useCartStore((state) => state.abrirCarrinho)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setHidratado(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTermoBusca(termoUrl)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [termoUrl])

  useEffect(() => {
    function handleCliqueFora(e: MouseEvent) {
      if (buscaContainerRef.current && !buscaContainerRef.current.contains(e.target as Node)) {
        setSugestoesAbertas(false)
      }
    }
    document.addEventListener('mousedown', handleCliqueFora)
    return () => document.removeEventListener('mousedown', handleCliqueFora)
  }, [])

  const totalItensCarrinho = hidratado
    ? itens.reduce((acc, item) => acc + (Number(item.quantidade) || 1), 0)
    : 0

  const isAdminRoute = pathname?.startsWith('/admin') || false

  useEffect(() => {
    const supabase = criarClienteSupabase()

    function atualizarEstadoUsuario(user: User | null) {
      if (user) {
        setUsuario(user)
        const userMetaData = user.user_metadata || {}
        const appMetaData = user.app_metadata || {}
        const eAdminRole =
          userMetaData.role === 'admin' ||
          appMetaData.role === 'admin' ||
          Boolean(user.email?.includes('admin')) ||
          isAdminRoute

        setEhAdmin(Boolean(eAdminRole))
      } else {
        setUsuario(null)
        setEhAdmin(false)
      }
    }

    supabase.auth.getSession().then(({ data: { session } }: { data: { session: Session | null } }) => {
      atualizarEstadoUsuario(session?.user ?? null)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      atualizarEstadoUsuario(session?.user ?? null)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [pathname, isAdminRoute])

  const handleLogout = async () => {
    const supabase = criarClienteSupabase()
    await supabase.auth.signOut()
    setUsuario(null)
    setEhAdmin(false)
    router.push('/')
    router.refresh()
  }

  const executarBuscaRapida = (termo: string) => {
    const limpo = termo.trim()
    setTermoBusca(limpo)
    setSugestoesAbertas(false)
    setMenuOpen(false)
    if (limpo) {
      router.push('/catalog?busca=' + encodeURIComponent(limpo))
    } else {
      router.push('/catalog')
    }
  }

  const handleSubmeterBusca = (e: React.FormEvent) => {
    e.preventDefault()
    executarBuscaRapida(termoBusca)
  }

  const ocultarRecursosCliente = isAdminRoute || ehAdmin

  return (
    <>
      <header className="sticky top-0 z-40 w-full max-w-full border-b border-[#F2D091]/15 bg-[#1F2120]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 sm:h-20 lg:h-24 w-full max-w-7xl items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6">
          {/* Logo e Tipografia Oficial */}
          <Link href="/" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 shrink-0 group">
            <div className="relative h-10 w-10 sm:h-12 sm:w-12 lg:h-14 lg:w-14 shrink-0 overflow-hidden rounded-full border-2 border-[#F2A71B] bg-white shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-sonho-lucido.jpg"
                alt="Tabacaria Sonho Lúcido"
                className="h-full w-full object-cover scale-[1.22]"
              />
            </div>

            <div
              style={{ fontFamily: "'BroncoLogo', sans-serif" }}
              className="flex flex-col leading-none select-none min-w-0"
            >
              <span className="text-[9px] sm:text-[10px] lg:text-[11px] uppercase tracking-[0.22em] text-[#F2A71B]">
                TABACARIA
              </span>
              <span className="mt-0.5 flex items-baseline text-base sm:text-xl lg:text-2xl uppercase tracking-[0.06em] text-[#F2F2F2] truncate">
                SONHO&nbsp;
                <span className="inline-flex items-baseline text-[#F2A71B]">
                  L
                  <span className="relative inline-block">
                    U
                    <svg
                      viewBox="0 0 10 8"
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-[3px] sm:-top-[4px] left-1/2 h-[5px] w-[6px] sm:h-[7px] sm:w-[8px] -translate-x-1/2 fill-[#F2A71B]"
                    >
                      <polygon points="6.5,0 9.8,0 4.5,6.8 1.8,6.8" />
                    </svg>
                  </span>
                  CIDO
                </span>
              </span>
            </div>
          </Link>

          {/* Busca Rápida Desktop */}
          {!ocultarRecursosCliente && (
            <div ref={buscaContainerRef} className="relative hidden lg:block flex-1 max-w-md mx-2">
              <form onSubmit={handleSubmeterBusca} className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#F2A71B]" />
                <input
                  type="text"
                  value={termoBusca}
                  onFocus={() => setSugestoesAbertas(true)}
                  onChange={(e) => {
                    setTermoBusca(e.target.value)
                    setSugestoesAbertas(true)
                  }}
                  placeholder="Buscar Smoking, RAW, Clipper, Bem Bolado..."
                  aria-label="Buscar produtos ou marcas"
                  className="w-full rounded-xl border border-[#F2D091]/20 bg-[#181A19] py-2.5 pl-10 pr-16 text-xs text-[#F2F2F2] placeholder-[#F2D091]/50 outline-none focus:border-[#F2A71B] transition-colors"
                 id="components-layout-navbar-campo-1" name="components-layout-navbar-campo-1"/>
                {termoBusca && (
                  <button
                    type="button"
                    onClick={() => executarBuscaRapida('')}
                    aria-label="Limpar busca"
                    className="absolute right-9 text-[#F2D091]/60 hover:text-[#F2F2F2] p-1 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="submit"
                  aria-label="Pesquisar"
                  className="absolute right-1.5 rounded-lg bg-[#F2911B] px-2.5 py-1.5 text-[10px] font-extrabold uppercase text-[#1F2120] hover:bg-[#F2A71B] transition-colors cursor-pointer"
                >
                  Ir
                </button>
              </form>

              {sugestoesAbertas && (
                <div className="absolute left-0 right-0 top-full mt-2 rounded-2xl border border-[#F2D091]/20 bg-[#181A19] p-3 shadow-2xl z-50 space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#F2D091]/65">
                    Marcas em Destaque
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {MARCAS_DESTAQUE.map((marca) => (
                      <button
                        key={marca}
                        type="button"
                        onClick={() => executarBuscaRapida(marca)}
                        className="rounded-lg border border-[#F2D091]/20 bg-[#23402F]/80 px-2.5 py-1 text-[11px] font-bold text-[#F2F2F2] hover:border-[#F2A71B] hover:text-[#F2A71B] transition-colors cursor-pointer"
                      >
                        {marca}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Navegação Desktop */}
          <nav className="hidden md:flex items-center gap-5 shrink-0">
            <Link
              href="/"
              className={`text-xs font-bold transition-colors ${
                pathname === '/' ? 'text-[#F2A71B]' : 'text-[#F2F2F2]/85 hover:text-[#F2A71B]'
              }`}
            >
              Início
            </Link>

            <Link
              href="/catalog"
              className={`inline-flex items-center gap-1.5 text-xs font-bold transition-colors ${
                pathname?.startsWith('/catalog')
                  ? 'text-[#F2A71B]'
                  : 'text-[#F2F2F2]/85 hover:text-[#F2A71B]'
              }`}
            >
              <Store className="h-4 w-4 text-[#F2A71B]" />
              Catálogo
            </Link>

            {usuario && !ocultarRecursosCliente && (
              <>
                <Link
                  href="/account"
                  className={`inline-flex items-center gap-1.5 text-xs font-bold transition-colors ${
                    pathname === '/account'
                      ? 'text-[#F2A71B]'
                      : 'text-[#F2F2F2]/85 hover:text-[#F2A71B]'
                  }`}
                >
                  <UserIcon className="h-4 w-4 text-[#F2A71B]" />
                  Minha Conta
                </Link>

                <Link
                  href="/account/orders"
                  className={`inline-flex items-center gap-1.5 text-xs font-bold transition-colors ${
                    pathname?.startsWith('/account/orders')
                      ? 'text-[#F2A71B]'
                      : 'text-[#F2F2F2]/85 hover:text-[#F2A71B]'
                  }`}
                >
                  <Package className="h-4 w-4 text-[#F2A71B]" />
                  Meus Pedidos
                </Link>
              </>
            )}

            {(ehAdmin || isAdminRoute) && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2A71B]/30 bg-[#F2A71B]/10 px-3 py-1.5 text-xs font-extrabold text-[#F2A71B] hover:bg-[#F2A71B]/20 transition-colors"
              >
                <ShieldCheck className="h-4 w-4" />
                Painel Admin
              </Link>
            )}
          </nav>

          {/* Ações à Direita */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {!ocultarRecursosCliente && (
              <button
                type="button"
                onClick={abrirCarrinho}
                aria-label="Abrir carrinho"
                className="relative inline-flex items-center gap-2 rounded-xl border border-[#F2D091]/20 bg-[#23402F]/80 px-3 py-2 text-xs font-extrabold text-[#F2F2F2] hover:border-[#F2A71B] transition-colors cursor-pointer"
              >
                <ShoppingBag className="h-4 w-4 text-[#F2A71B]" />
                <span className="hidden sm:inline">Carrinho</span>
                {totalItensCarrinho > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F2911B] px-1.5 text-[10px] font-black text-[#1F2120]">
                    {totalItensCarrinho}
                  </span>
                )}
              </button>
            )}

            {usuario ? (
              <button
                type="button"
                onClick={handleLogout}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-[#F2D091]/15 bg-[#181A19] px-3 py-2 text-xs font-bold text-[#F2D091]/80 hover:border-red-500/40 hover:text-red-400 transition-colors cursor-pointer"
                title="Sair da Conta"
              >
                <LogOut className="h-4 w-4" />
                <span>Sair</span>
              </button>
            ) : (
              <Link
                href="/auth/login"
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-[#F2911B] px-3.5 py-2 text-xs font-extrabold text-[#1F2120] hover:bg-[#F2A71B] transition-colors"
              >
                <LogIn className="h-4 w-4" />
                <span>Entrar</span>
              </Link>
            )}

            {/* Botão Menu Mobile */}
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Alternar menu"
              className="inline-flex md:hidden items-center justify-center rounded-xl border border-[#F2D091]/20 bg-[#181A19] p-2 text-[#F2F2F2] hover:border-[#F2A71B] cursor-pointer"
            >
              {menuOpen ? <X className="h-5 w-5 text-[#F2A71B]" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Barra de Busca Rápida Mobile / Tablet (< lg) */}
        {!ocultarRecursosCliente && (
          <div className="lg:hidden border-t border-[#F2D091]/10 bg-[#181A19]/90 px-3 py-2 space-y-2">
            <form onSubmit={handleSubmeterBusca} className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#F2A71B]" />
              <input
                type="text"
                value={termoBusca}
                onChange={(e) => setTermoBusca(e.target.value)}
                placeholder="Buscar Smoking, RAW, Clipper, Bem Bolado..."
                aria-label="Buscar produtos ou marcas"
                className="w-full rounded-xl border border-[#F2D091]/20 bg-[#1F2120] py-2 pl-9 pr-14 text-xs text-[#F2F2F2] placeholder-[#F2D091]/50 outline-none focus:border-[#F2A71B]"
               id="components-layout-navbar-campo-2" name="components-layout-navbar-campo-2"/>
              <button
                type="submit"
                className="absolute right-1.5 rounded-lg bg-[#F2911B] px-2.5 py-1 text-[10px] font-extrabold uppercase text-[#1F2120]"
              >
                Buscar
              </button>
            </form>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {MARCAS_DESTAQUE.map((marca) => (
                <button
                  key={marca}
                  type="button"
                  onClick={() => executarBuscaRapida(marca)}
                  className="shrink-0 rounded-full border border-[#F2D091]/20 bg-[#23402F]/75 px-2.5 py-0.5 text-[10px] font-bold text-[#F2D091] hover:border-[#F2A71B] hover:text-[#F2A71B]"
                >
                  {marca}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Menu Dropdown Mobile */}
        {menuOpen && (
          <div className="md:hidden border-t border-[#F2D091]/15 bg-[#181A19] px-4 py-4 space-y-2 text-xs font-bold">
            <Link
              href="/"
              onClick={() => setMenuOpen(false)}
              className="block py-2 text-[#F2F2F2] hover:text-[#F2A71B]"
            >
              Início
            </Link>

            <Link
              href="/catalog"
              onClick={() => setMenuOpen(false)}
              className="block py-2 text-[#F2F2F2] hover:text-[#F2A71B]"
            >
              Catálogo
            </Link>

            {usuario && !ocultarRecursosCliente && (
              <>
                <Link
                  href="/account"
                  onClick={() => setMenuOpen(false)}
                  className="block py-2 text-[#F2A71B]"
                >
                  Minha Conta
                </Link>
                <Link
                  href="/account/orders"
                  onClick={() => setMenuOpen(false)}
                  className="block py-2 text-[#F2A71B]"
                >
                  Meus Pedidos
                </Link>
              </>
            )}

            {(ehAdmin || isAdminRoute) && (
              <Link
                href="/admin"
                onClick={() => setMenuOpen(false)}
                className="block py-2 text-[#F2A71B]"
              >
                Painel Admin
              </Link>
            )}

            {!usuario && (
              <Link
                href="/auth/login"
                onClick={() => setMenuOpen(false)}
                className="block py-2 text-[#F2A71B]"
              >
                Entrar / Criar Conta
              </Link>
            )}

            {usuario && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  handleLogout()
                }}
                className="block w-full text-left py-2 text-red-400"
              >
                Sair da Conta
              </button>
            )}
          </div>
        )}
      </header>

      {!ocultarRecursosCliente && <CartDrawer />}
    </>
  )
}

export function Navbar() {
  return (
    <Suspense fallback={<header className="h-16 w-full border-b border-[#F2D091]/15 bg-[#1F2120]" />}>
      <NavbarContent />
    </Suspense>
  )
}
