import Link from 'next/link'
import { Suspense } from 'react'
import { ArrowLeft } from 'lucide-react'
import { AdminSidebar } from '@/components/modules/admin/admin-sidebar'
import { AdminOrderMonitor } from '@/components/modules/admin/admin-order-monitor'

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen bg-[#1F2120] text-[#F2F2F2]">
      <Suspense fallback={<aside className="hidden md:flex w-64 min-h-screen bg-[#1F2120] border-r border-[#F2D091]/15 p-6" />}>
        <AdminSidebar />
      </Suspense>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden flex items-center justify-between gap-2 p-4 border-b border-[#F2D091]/15 bg-[#23402F]">
          <Link
            href="/"
            className="flex items-center gap-2 text-xs font-semibold text-[#F2D091]/80 hover:text-[#F2F2F2]"
          >
            <ArrowLeft className="h-4 w-4" /> Loja
          </Link>

          <nav className="flex items-center gap-3 text-xs font-bold">
            <Link href="/admin" className="text-[#F2F2F2] hover:text-[#F2A71B]">
              Início
            </Link>
            <Link href="/admin/products" className="text-[#F2F2F2] hover:text-[#F2A71B]">
              Produtos
            </Link>
            <Link href="/admin/orders" className="text-[#F2A71B]">
              Pedidos
            </Link>
          </nav>
        </header>

        <AdminOrderMonitor />

        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          {children}
        </main>
      </div>
    </div>
  )
}
