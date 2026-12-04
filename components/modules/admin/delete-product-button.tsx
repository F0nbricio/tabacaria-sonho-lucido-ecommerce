'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { criarClienteSupabase } from '@/lib/supabase/client'
import { Trash2, Loader2 } from 'lucide-react'

interface DeleteProductButtonProps {
  produtoId: string
  nomeProduto?: string
}

export function DeleteProductButton({ produtoId, nomeProduto }: DeleteProductButtonProps) {
  const router = useRouter()
  const [excluindo, setExcluindo] = useState(false)

  const handleExcluir = async () => {
    const confirmou = window.confirm(
      `Deseja realmente excluir o produto${nomeProduto ? ` "${nomeProduto}"` : ''}?`
    )
    if (!confirmou) return

    setExcluindo(true)
    const supabase = criarClienteSupabase()

    try {
      // 1. Tenta excluir as variações primeiro
      const { error: erroVar } = await supabase
        .from('variacoes_produto')
        .delete()
        .eq('produto_id', produtoId)

      // Código 23503 = violação de chave estrangeira (produto já possui pedidos em itens_pedido)
      if (erroVar) {
        if (erroVar.code === '23503' || erroVar.message?.includes('itens_pedido')) {
          await supabase
            .from('variacoes_produto')
            .update({ quantidade_estoque: 0 })
            .eq('produto_id', produtoId)

          const { error: erroInativar } = await supabase
            .from('produtos')
            .update({ ativo: false })
            .eq('id', produtoId)

          if (erroInativar) {
            throw new Error(erroInativar.message)
          }

          alert(
            'Este produto já está vinculado a pedidos existentes e não pode ser apagado do histórico. Ele foi INATIVADO e removido da vitrine da loja.'
          )
          router.refresh()
          return
        }

        throw new Error(erroVar.message)
      }

      // 2. Se não havia pedidos vinculados, exclui o produto definitivamente
      const { error: erroProd } = await supabase
        .from('produtos')
        .delete()
        .eq('id', produtoId)

      if (erroProd) {
        if (erroProd.code === '23503' || erroProd.message?.includes('itens_pedido')) {
          await supabase
            .from('produtos')
            .update({ ativo: false })
            .eq('id', produtoId)

          alert(
            'Este produto já possui histórico de pedidos e foi INATIVADO (ocultado da loja) automaticamente.'
          )
          router.refresh()
          return
        }

        throw new Error(erroProd.message)
      }

      router.refresh()
    } catch (err: unknown) {
      const erroObj = err as { message?: string }
      alert(`Erro ao excluir produto: ${erroObj?.message || 'Verifique as permissões no Supabase'}`)
    } finally {
      setExcluindo(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleExcluir}
      disabled={excluindo}
      title="Excluir produto"
      className="inline-flex items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 p-2 text-red-400 hover:bg-red-500/20 disabled:opacity-50 transition-colors cursor-pointer"
    >
      {excluindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
    </button>
  )
}
