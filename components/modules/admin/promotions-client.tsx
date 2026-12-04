'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { criarClienteSupabase } from '@/lib/supabase/client'
import {
  Plus,
  Trash2,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Gift,
  Percent,
  DollarSign,
} from 'lucide-react'

export interface Promocao {
  id: string
  titulo: string
  descricao?: string
  tipo: 'leve_x_pague_y' | 'desconto_porcentagem' | 'desconto_fixo'
  ativa: boolean
  compre_qtd?: number
  pague_qtd?: number
  desconto_valor?: number
  criado_em: string
}

export function PromotionsClient({
  promocoesIniciais,
}: {
  promocoesIniciais: Promocao[]
}) {
  const router = useRouter()
  const [promocoes, setPromocoes] = useState<Promocao[]>(promocoesIniciais)
  const [modalCriarAberta, setModalCriarAberta] = useState(false)
  const [carregando, setCarregando] = useState(false)

  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [tipo, setTipo] = useState<Promocao['tipo']>('leve_x_pague_y')
  const [compreQtd, setCompreQtd] = useState(3)
  const [pagueQtd, setPagueQtd] = useState(2)
  const [descontoValor, setDescontoValor] = useState(10)

  useEffect(() => {
    if (!modalCriarAberta) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !carregando) {
        setModalCriarAberta(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [modalCriarAberta, carregando])

  const handleToggleAtiva = async (promo: Promocao) => {
    const novoStatus = !promo.ativa

    setPromocoes((prev) =>
      prev.map((p) => (p.id === promo.id ? { ...p, ativa: novoStatus } : p))
    )

    try {
      const supabase = criarClienteSupabase()
      const { error } = await supabase
        .from('promocoes')
        .update({ ativa: novoStatus })
        .eq('id', promo.id)

      if (error) throw error
      router.refresh()
    } catch (err: unknown) {
      const erroObj = err as { message?: string }
      alert(`Erro ao alterar status: ${erroObj?.message || 'Falha ao salvar'}`)
      setPromocoes((prev) =>
        prev.map((p) => (p.id === promo.id ? { ...p, ativa: promo.ativa } : p))
      )
    }
  }

  const handleExcluir = async (id: string) => {
    if (!confirm('Deseja realmente remover esta promoção?')) return

    try {
      const supabase = criarClienteSupabase()
      const { error } = await supabase.from('promocoes').delete().eq('id', id)

      if (error) throw error

      setPromocoes((prev) => prev.filter((p) => p.id !== id))
      router.refresh()
    } catch (err: unknown) {
      const erroObj = err as { message?: string }
      alert(`Erro ao excluir: ${erroObj?.message || 'Falha ao deletar'}`)
    }
  }

  const handleCriarPromocao = async (e: React.FormEvent) => {
    e.preventDefault()
    setCarregando(true)

    try {
      const supabase = criarClienteSupabase()
      const payload = {
        titulo,
        descricao: descricao || null,
        tipo,
        ativa: true,
        compre_qtd: tipo === 'leve_x_pague_y' ? Number(compreQtd) : null,
        pague_qtd: tipo === 'leve_x_pague_y' ? Number(pagueQtd) : null,
        desconto_valor: tipo !== 'leve_x_pague_y' ? Number(descontoValor) : 0,
      }

      const { data, error } = await supabase
        .from('promocoes')
        .insert(payload)
        .select('*')
        .single()

      if (error) throw error

      setPromocoes((prev) => [data, ...prev])
      setModalCriarAberta(false)
      setTitulo('')
      setDescricao('')
      router.refresh()
    } catch (err: unknown) {
      const erroObj = err as { message?: string }
      alert(`Erro ao criar promoção: ${erroObj?.message || 'Falha no cadastro'}`)
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F2F2F2]">Central de Promoções</h1>
          <p className="text-xs text-[#F2D091]/80 mt-1">
            Crie regras de oferta e ative ou desative o desconto no carrinho com um clique
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalCriarAberta(true)}
          className="flex items-center gap-2 rounded-xl bg-[#F2911B] px-4 py-2.5 text-sm font-bold text-[#1F2120] transition-colors hover:bg-[#F2A71B] shadow-lg shadow-[#F2911B]/25 cursor-pointer"
        >
          <Plus className="h-5 w-5" /> Criar Promoção
        </button>
      </div>

      {promocoes.length === 0 ? (
        <div className="rounded-2xl bg-[#23402F] border border-[#F2D091]/15 p-12 text-center space-y-3">
          <Sparkles className="mx-auto h-10 w-10 text-[#F2D091]/50" />
          <h3 className="text-base font-bold text-[#F2F2F2]">Nenhuma promoção cadastrada</h3>
          <p className="text-xs text-[#F2D091]/80">
            Clique no botão acima para criar a sua primeira oferta para os clientes.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {promocoes.map((promo) => (
            <div
              key={promo.id}
              className={`rounded-2xl border p-6 space-y-4 transition-all ${
                promo.ativa
                  ? 'bg-[#23402F] border-[#F2A71B]/40 shadow-xl shadow-amber-500/5'
                  : 'bg-[#23402F]/50 border-[#F2D091]/15 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {promo.tipo === 'leve_x_pague_y' && (
                      <Gift className="h-4 w-4 text-[#F2A71B]" />
                    )}
                    {promo.tipo === 'desconto_porcentagem' && (
                      <Percent className="h-4 w-4 text-[#F2A71B]" />
                    )}
                    {promo.tipo === 'desconto_fixo' && (
                      <DollarSign className="h-4 w-4 text-[#F2A71B]" />
                    )}
                    <h3 className="text-base font-extrabold text-[#F2F2F2]">
                      {promo.titulo}
                    </h3>
                  </div>
                  {promo.descricao && (
                    <p className="text-xs text-[#F2D091]/80 leading-relaxed">
                      {promo.descricao}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleAtiva(promo)}
                  className="flex items-center gap-1.5 focus:outline-none cursor-pointer"
                  aria-label={promo.ativa ? 'Desativar Promoção' : 'Ativar Promoção'}
                  title={promo.ativa ? 'Desativar Promoção' : 'Ativar Promoção'}
                >
                  {promo.ativa ? (
                    <ToggleRight className="h-8 w-8 text-[#F2A71B]" />
                  ) : (
                    <ToggleLeft className="h-8 w-8 text-[#F2D091]/50" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-[#F2D091]/15 pt-4 text-xs">
                <span className="font-semibold text-[#F2D091]/80">
                  Regra:{' '}
                  <strong className="text-[#F2F2F2]">
                    {promo.tipo === 'leve_x_pague_y' &&
                      `Leve ${promo.compre_qtd}, Pague ${promo.pague_qtd}`}
                    {promo.tipo === 'desconto_porcentagem' &&
                      `${promo.desconto_valor}% de desconto no carrinho`}
                    {promo.tipo === 'desconto_fixo' &&
                      `R$ ${Number(promo.desconto_valor).toFixed(2)} de desconto no carrinho`}
                  </strong>
                </span>

                <div className="flex items-center gap-2">
                  <span
                    className={`font-bold px-2.5 py-1 rounded-full text-[10px] ${
                      promo.ativa
                        ? 'bg-[#F2A71B]/15 text-[#F2A71B] border border-[#F2A71B]/25'
                        : 'bg-[#1F2120] text-[#F2D091]/65'
                    }`}
                  >
                    {promo.ativa ? 'ATIVA NA LOJA' : 'INATIVA'}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleExcluir(promo.id)}
                    aria-label="Excluir Promoção"
                    className="p-1.5 text-[#F2D091]/65 hover:text-red-400 transition-colors cursor-pointer"
                    title="Excluir Promoção"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalCriarAberta && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !carregando) {
              setModalCriarAberta(false)
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Criar Nova Promoção"
            onSubmit={handleCriarPromocao}
            className="w-full max-w-md rounded-2xl bg-[#23402F] border border-[#F2D091]/15 p-6 space-y-4 shadow-2xl text-left"
          >
            <h3 className="text-base font-extrabold text-[#F2F2F2]">Criar Nova Promoção</h3>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#F2D091]/80 uppercase" htmlFor="components-modules-admin-promotions-client-campo-1">
                Título da Promoção
              </label>
              <input
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex: Leve 3 Pague 2"
                className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 px-4 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                id="components-modules-admin-promotions-client-campo-1"
                name="components-modules-admin-promotions-client-campo-1"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#F2D091]/80 uppercase" htmlFor="components-modules-admin-promotions-client-campo-2">
                Descrição do Banner
              </label>
              <textarea
                rows={2}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex: Adicione 3 produtos e o menor valor sai grátis!"
                className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 p-3 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                id="components-modules-admin-promotions-client-campo-2"
                name="components-modules-admin-promotions-client-campo-2"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#F2D091]/80 uppercase" htmlFor="components-modules-admin-promotions-client-campo-3">
                Tipo de Desconto
              </label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as Promocao['tipo'])}
                className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 px-4 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                id="components-modules-admin-promotions-client-campo-3"
                name="components-modules-admin-promotions-client-campo-3"
              >
                <option value="leve_x_pague_y">Leve X, Pague Y (Item mais barato grátis)</option>
                <option value="desconto_porcentagem">Desconto Percentual (% no total)</option>
                <option value="desconto_fixo">Desconto Fixo (R$ no total)</option>
              </select>
            </div>

            {tipo === 'leve_x_pague_y' ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#F2D091]/80 uppercase" htmlFor="components-modules-admin-promotions-client-campo-4">
                    Compre (Qtd)
                  </label>
                  <input
                    type="number"
                    min="2"
                    value={compreQtd}
                    onChange={(e) => setCompreQtd(parseInt(e.target.value) || 2)}
                    className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 px-4 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                    id="components-modules-admin-promotions-client-campo-4"
                    name="components-modules-admin-promotions-client-campo-4"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#F2D091]/80 uppercase" htmlFor="components-modules-admin-promotions-client-campo-5">
                    Pague (Qtd)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={pagueQtd}
                    onChange={(e) => setPagueQtd(parseInt(e.target.value) || 1)}
                    className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 px-4 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                    id="components-modules-admin-promotions-client-campo-5"
                    name="components-modules-admin-promotions-client-campo-5"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#F2D091]/80 uppercase" htmlFor="components-modules-admin-promotions-client-campo-6">
                  Valor do Desconto {tipo === 'desconto_porcentagem' ? '(%)' : '(R$)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  value={descontoValor}
                  onChange={(e) => setDescontoValor(parseFloat(e.target.value) || 0)}
                  className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 px-4 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                  id="components-modules-admin-promotions-client-campo-6"
                  name="components-modules-admin-promotions-client-campo-6"
                />
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalCriarAberta(false)}
                disabled={carregando}
                className="w-1/2 rounded-xl bg-[#1F2120] py-2.5 text-xs font-bold text-[#F2F2F2] hover:bg-[#23402F] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={carregando}
                className="w-1/2 rounded-xl bg-[#F2911B] py-2.5 text-xs font-bold text-[#1F2120] hover:bg-[#F2A71B] disabled:opacity-50 cursor-pointer"
              >
                {carregando ? 'Salvando...' : 'Cadastrar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
