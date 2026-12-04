'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Edit3,
  PlusCircle,
  AlertCircle,
} from 'lucide-react'
import { criarClienteSupabase } from '@/lib/supabase/client'
import { DeleteProductButton } from '@/components/modules/admin/delete-product-button'

interface VariacaoAdmin {
  id: string
  nomeVariacao: string
  preco: number
  quantidadeEstoque: number
}

interface ProdutoAdmin {
  id: string
  nome: string
  marca?: string
  ativo: boolean
  variacoes: VariacaoAdmin[]
}

export function ProductRowClient({ produto }: { produto: ProdutoAdmin }) {
  const router = useRouter()
  const [modalEstoqueAberta, setModalEstoqueAberta] = useState(false)
  const [variacaoSelecionada, setVariacaoSelecionada] = useState<VariacaoAdmin>(
    produto.variacoes[0] || {
      id: '',
      nomeVariacao: 'Padrão',
      preco: 0,
      quantidadeEstoque: 0,
    }
  )
  const [novoEstoque, setNovoEstoque] = useState<number>(0)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!modalEstoqueAberta) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !salvando) {
        setModalEstoqueAberta(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [modalEstoqueAberta, salvando])

  const estoqueTotal = produto.variacoes.reduce(
    (acc, v) => acc + (v.quantidadeEstoque || 0),
    0
  )
  const esgotado = estoqueTotal === 0

  const handleAbrirModal = () => {
    const primeiraVariacao = produto.variacoes[0]
    if (primeiraVariacao) {
      setVariacaoSelecionada(primeiraVariacao)
      setNovoEstoque(primeiraVariacao.quantidadeEstoque)
      setModalEstoqueAberta(true)
    }
  }

  const handleTrocarVariacao = (v: VariacaoAdmin) => {
    setVariacaoSelecionada(v)
    setNovoEstoque(v.quantidadeEstoque)
  }

  const handleSalvarEstoque = async () => {
    if (!variacaoSelecionada.id) return
    setSalvando(true)

    try {
      const supabase = criarClienteSupabase()

      const { error } = await supabase
        .from('variacoes_produto')
        .update({
          quantidade_estoque: novoEstoque,
        })
        .eq('id', variacaoSelecionada.id)

      if (error) throw error

      setModalEstoqueAberta(false)
      router.refresh()
    } catch (err: unknown) {
      const erroObj = err as { message?: string }
      alert(`Erro ao atualizar estoque: ${erroObj?.message || 'Falha ao salvar'}`)
    } finally {
      setSalvando(false)
    }
  }

  return (
    <>
      <tr className="hover:bg-[#1F2120]/40 transition-colors">
        <td className="p-4 font-semibold text-[#F2F2F2]">{produto.nome}</td>
        <td className="p-4 text-[#F2D091]/80">{produto.marca || '-'}</td>
        <td className="p-4">
          <div className="space-y-1">
            {produto.variacoes.map((v) => (
              <div key={v.id} className="flex items-center gap-2 text-xs">
                <span className="text-[#F2F2F2]/90 font-medium">
                  {v.nomeVariacao}:
                </span>
                <span className="text-[#F2A71B] font-bold">
                  R$ {v.preco.toFixed(2)}
                </span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                    v.quantidadeEstoque === 0
                      ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                      : 'text-[#F2D091]/65'
                  }`}
                >
                  ({v.quantidadeEstoque} un.)
                </span>
              </div>
            ))}
          </div>
        </td>

        <td className="p-4">
          {esgotado ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/10 px-2.5 py-1 text-xs font-bold text-red-400 border border-red-500/20">
              <AlertCircle className="h-3.5 w-3.5" /> 0 un. (Esgotado)
            </span>
          ) : estoqueTotal <= 5 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2A71B]/15 px-2.5 py-1 text-xs font-bold text-[#F2A71B] border border-[#F2A71B]/25">
              <AlertTriangle className="h-3.5 w-3.5" /> {estoqueTotal} un. (Baixo)
            </span>
          ) : (
            <span className="font-bold text-[#F2F2F2]">{estoqueTotal} unidades</span>
          )}
        </td>

        <td className="p-4">
          {produto.ativo ? (
            <span className="inline-flex items-center gap-1 text-xs text-green-400 font-semibold">
              <Eye className="h-4 w-4" /> Ativo
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs text-[#F2D091]/65 font-semibold">
              <EyeOff className="h-4 w-4" /> Oculto
            </span>
          )}
        </td>

        <td className="p-4 text-right">
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleAbrirModal}
              className="flex items-center gap-1 rounded-lg bg-[#F2A71B]/15 border border-[#F2A71B]/25 px-2.5 py-1.5 text-xs font-bold text-[#F2A71B] hover:bg-[#F2A71B]/20 transition-all cursor-pointer"
              title="Repor Estoque Rápidamente"
            >
              <PlusCircle className="h-3.5 w-3.5" /> Repor
            </button>

            <Link
              href={`/admin/products/${produto.id}/edit`}
              className="p-1.5 text-[#F2D091]/80 hover:text-[#F2A71B] transition-colors"
              title="Editar Produto"
            >
              <Edit3 className="h-4 w-4" />
            </Link>
            <DeleteProductButton produtoId={produto.id} nomeProduto={produto.nome} />
          </div>
        </td>
      </tr>

      {modalEstoqueAberta && typeof window !== 'undefined' && createPortal(
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !salvando) {
              setModalEstoqueAberta(false)
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Repor estoque de ${produto.nome}`}
            className="w-full max-w-sm rounded-2xl bg-[#23402F] border border-[#F2D091]/15 p-6 space-y-5 shadow-2xl text-left"
          >
            <div>
              <h3 className="text-base font-extrabold text-[#F2F2F2]">
                Repor Estoque
              </h3>
              <p className="text-xs text-[#F2D091]/80 mt-0.5 truncate">
                {produto.nome}
              </p>
            </div>

            {produto.variacoes.length > 1 && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-[#F2D091]/80 uppercase">
                  Selecione a Variação
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {produto.variacoes.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleTrocarVariacao(v)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                        variacaoSelecionada.id === v.id
                          ? 'border-[#F2A71B] bg-[#F2A71B]/15 text-[#F2A71B]'
                          : 'border-[#F2D091]/15 bg-[#1F2120] text-[#F2D091]/80 hover:border-[#F2D091]/30'
                      }`}
                    >
                      {v.nomeVariacao} ({v.quantidadeEstoque} un.)
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                className="block text-[11px] font-bold text-[#F2D091]/80 uppercase"
                htmlFor={`estoque-${produto.id}`}
              >
                Nova Quantidade em Estoque
              </label>
              <input
                type="number"
                min="0"
                value={novoEstoque}
                onChange={(e) =>
                  setNovoEstoque(Math.max(0, parseInt(e.target.value) || 0))
                }
                className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 px-4 py-2.5 text-sm font-extrabold text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                id={`estoque-${produto.id}`}
                name="novoEstoque"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalEstoqueAberta(false)}
                disabled={salvando}
                className="w-1/2 rounded-xl bg-[#1F2120] py-2.5 text-xs font-bold text-[#F2F2F2] hover:bg-[#23402F] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarEstoque}
                disabled={salvando}
                className="w-1/2 rounded-xl bg-[#F2911B] py-2.5 text-xs font-bold text-[#1F2120] hover:bg-[#F2A71B] disabled:opacity-50 transition-colors shadow-lg shadow-[#F2911B]/25 cursor-pointer"
              >
                {salvando ? 'Salvando...' : 'Atualizar'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
