import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  try {
    const { pedidoId, valorTotal, emailCliente, nomeCliente, cpfCliente } = await req.json()

    const tokenMercadoPago = process.env.MERCADO_PAGO_ACCESS_TOKEN

    // 1. Chamada Real / Sandbox à API do Mercado Pago
    if (tokenMercadoPago) {
      const resMP = await fetch('https://api.mercadopago.com/v1/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenMercadoPago}`,
          'X-Idempotency-Key': `pix-${pedidoId}-${Date.now()}`,
        },
        body: JSON.stringify({
          transaction_amount: Number(valorTotal),
          description: `Pedido #${pedidoId} - Tabacaria`,
          payment_method_id: 'pix',
          external_reference: pedidoId,
          payer: {
            email: emailCliente || 'cliente@email.com',
            first_name: nomeCliente || 'Cliente',
            identification: {
              type: 'CPF',
              number: cpfCliente ? cpfCliente.replace(/\D/g, '') : '00000000000',
            },
          },
        }),
      })

      const dataMP = await resMP.json()

      if (dataMP.point_of_interaction?.transaction_data) {
        const transactionData = dataMP.point_of_interaction.transaction_data
        return NextResponse.json({
          sucesso: true,
          copiaECola: transactionData.qr_code,
          qrCodeBase64: transactionData.qr_code_base64,
        })
      }
    }

    // 2. Fallback de Teste (Gera a imagem do QR Code dinamicamente caso o token não esteja ativo)
    const copiaEColaMock = `00020126580014br.gov.bcb.pix013696c6511c-${pedidoId?.slice(0, 8)}-520400005303986540${Number(
      valorTotal
    ).toFixed(2)}5802BR5915TABACARIASTORE6005BETIM62070503***6304`

    // Renderiza uma imagem QR Code real via API rápida para testes de interface
    const qrCodeImageApi = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(
      copiaEColaMock
    )}`
    const imageRes = await fetch(qrCodeImageApi)
    const arrayBuffer = await imageRes.arrayBuffer()
    const qrCodeBase64Mock = Buffer.from(arrayBuffer).toString('base64')

    return NextResponse.json({
      sucesso: true,
      copiaECola: copiaEColaMock,
      qrCodeBase64: qrCodeBase64Mock,
    })
  } catch (error: unknown) {
    const err = error as { message?: string }
    console.error('Erro na rota PIX:', error)
    return NextResponse.json(
      { sucesso: false, erro: err?.message || 'Falha ao processar PIX' },
      { status: 500 }
    )
  }
}