import Link from 'next/link'
import { Package, Plus, ShoppingBag, Sparkles, ArrowRight } from 'lucide-react'

export default function AdminDashboardPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-[#F2F2F2]">Painel Administrativo</h1>
        <p className="text-xs text-[#F2D091]/80 mt-1">
          Gerencie produtos, estoque, promoções e pedidos da loja
        </p>
      </div>

      {/* Grelha de Atalhos Principais */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Produtos & Estoque */}
        <Link
          href="/admin/products"
          className="group rounded-2xl bg-[#23402F] border border-[#F2D091]/15 p-6 hover:border-[#F2A71B]/50 hover:bg-[#1F2120]/80 transition-all shadow-xl"
        >
          <div className="flex items-center justify-between">
            <Package className="h-8 w-8 text-[#F2A71B]" />
            <span className="text-xs font-bold text-[#F2D091]/65 group-hover:text-[#F2A71B] flex items-center gap-1">
              Acessar <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <h3 className="text-base font-extrabold text-[#F2F2F2] mt-4">Produtos & Estoque</h3>
          <p className="text-xs text-[#F2D091]/80 mt-1">
            Cadastre novos produtos e controle a quantidade em estoque.
          </p>
        </Link>

        {/* Novo Produto */}
        <Link
          href="/admin/products/new"
          className="group rounded-2xl bg-[#23402F] border border-[#F2D091]/15 p-6 hover:border-[#F2A71B]/50 hover:bg-[#1F2120]/80 transition-all shadow-xl"
        >
          <div className="flex items-center justify-between">
            <Plus className="h-8 w-8 text-[#F2A71B]" />
            <span className="text-xs font-bold text-[#F2D091]/65 group-hover:text-[#F2A71B] flex items-center gap-1">
              Cadastrar <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <h3 className="text-base font-extrabold text-[#F2F2F2] mt-4">Novo Produto</h3>
          <p className="text-xs text-[#F2D091]/80 mt-1">
            Adicione um novo item diretamente ao catálogo da loja.
          </p>
        </Link>

        {/* Central de Promoções */}
        <Link
          href="/admin/promotions"
          className="group rounded-2xl bg-[#23402F] border border-[#F2D091]/15 p-6 hover:border-[#F2A71B]/50 hover:bg-[#1F2120]/80 transition-all shadow-xl"
        >
          <div className="flex items-center justify-between">
            <Sparkles className="h-8 w-8 text-[#F2A71B]" />
            <span className="text-xs font-bold text-[#F2D091]/65 group-hover:text-[#F2A71B] flex items-center gap-1">
              Gerenciar <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <h3 className="text-base font-extrabold text-[#F2F2F2] mt-4">Promoções & Descontos</h3>
          <p className="text-xs text-[#F2D091]/80 mt-1">
            Crie ofertas `Leve 3 Pague 2` ou cupons com interruptor ON/OFF.
          </p>
        </Link>

        {/* Pedidos Recebidos */}
        <Link
          href="/admin/orders"
          className="group rounded-2xl bg-[#23402F] border border-[#F2D091]/15 p-6 hover:border-[#F2A71B]/50 hover:bg-[#1F2120]/80 transition-all shadow-xl"
        >
          <div className="flex items-center justify-between">
            <ShoppingBag className="h-8 w-8 text-[#F2A71B]" />
            <span className="text-xs font-bold text-[#F2D091]/65 group-hover:text-[#F2A71B] flex items-center gap-1">
              Acessar <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <h3 className="text-base font-extrabold text-[#F2F2F2] mt-4">Pedidos Recebidos</h3>
          <p className="text-xs text-[#F2D091]/80 mt-1">
            Visualize os pedidos efetuados e altere o status de entrega.
          </p>
        </Link>
      </div>
    </div>
  )
}