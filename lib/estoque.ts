import type { SupabaseClient } from '@supabase/supabase-js'

export const STATUS_ESTOQUE_BAIXADO = new Set([
  'pago',
  'confirmado',
  'em_separacao',
  'enviado',
  'entregue',
])

export async function sincronizarEstoquePedido(
  supabase: SupabaseClient,
  pedidoId: string,
  statusAnterior: string | null | undefined,
  statusNovo: string
): Promise<void> {
  try {
    const antBaixado = Boolean(statusAnterior && STATUS_ESTOQUE_BAIXADO.has(statusAnterior))
    const novoBaixado = STATUS_ESTOQUE_BAIXADO.has(statusNovo)

    // Evita duplicidade caso o pedido já tenha tido estoque descontado
    if (antBaixado === novoBaixado) return

    const { data: itens, error: errItens } = await supabase
      .from('itens_pedido')
      .select('variacao_id, quantidade')
      .eq('pedido_id', pedidoId)

    if (errItens || !itens || itens.length === 0) return

    for (const item of itens) {
      if (!item.variacao_id) continue

      const { data: variacao } = await supabase
        .from('variacoes_produto')
        .select('id, quantidade_estoque')
        .eq('id', item.variacao_id)
        .maybeSingle()

      if (!variacao) continue

      const estoqueAtual = Math.max(0, Number(variacao.quantidade_estoque ?? 0))
      const qtdItem = Math.max(1, Number(item.quantidade ?? 1))

      // Se entrou em status aprovado -> desconta; se foi cancelado após baixa -> devolve
      const novoEstoque =
        !antBaixado && novoBaixado
          ? Math.max(0, estoqueAtual - qtdItem)
          : estoqueAtual + qtdItem

      await supabase
        .from('variacoes_produto')
        .update({ quantidade_estoque: novoEstoque })
        .eq('id', variacao.id)
    }
  } catch (err) {
    console.error('Erro ao sincronizar estoque do pedido:', err)
  }
}
