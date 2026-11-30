'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, Package, ShoppingBag, Sparkles, ArrowLeft } from 'lucide-react'

export function AdminSidebar() {
  const pathname = usePathname()

  const links = [
    { href: '/admin', label: 'Visão Geral', icon: LayoutDashboard },
    { href: '/admin/products', label: 'Produtos & Estoque', icon: Package },
    { href: '/admin/orders', label: 'Pedidos da Loja', icon: ShoppingBag },
    { href: '/admin/promotions', label: 'Promoções', icon: Sparkles },
  ]

  return (
    <aside className="hidden md:flex w-64 min-h-screen bg-[#1F2120] border-r border-[#F2D091]/15 p-6 flex-col justify-between shrink-0">
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <span className="text-[#F2A71B] font-extrabold text-lg uppercase tracking-wider">
            Painel Admin
          </span>
        </div>

        <nav className="space-y-1">
          {links.map((link) => {
            const Icon = link.icon
            const ativo = pathname === link.href

            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold transition-all ${
                  ativo
                    ? 'bg-[#F2A71B]/15 text-[#F2A71B] border border-[#F2A71B]/25'
                    : 'text-[#F2D091]/80 hover:bg-[#23402F] hover:text-[#F2F2F2]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {link.label}
              </Link>
            )
          })}
        </nav>
      </div>

      <Link
        href="/"
        className="flex items-center gap-2 border-t border-[#F2D091]/15 pt-4 text-xs font-semibold text-[#F2D091]/65 transition-colors hover:text-[#F2F2F2]/90"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar para a Loja
      </Link>
    </aside>
  )
}
