'use client'

import { useEffect } from 'react'
import Image from 'next/image'
import { QrCode, ShieldCheck, Copy, Check, X } from 'lucide-react'

interface ModalPixProps {
  aberto: boolean
  qrCodeBase64: string | null
  copiaECola: string
  codigoCopiado: boolean
  onCopiar: () => void
  onFechar: () => void
}

export default function ModalPix({
  aberto,
  qrCodeBase64,
  copiaECola,
  codigoCopiado,
  onCopiar,
  onFechar,
}: ModalPixProps) {
  useEffect(() => {
    if (!aberto) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFechar()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [aberto, onFechar])

  if (!aberto) return null

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2120]/95 backdrop-blur-md p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pagamento via PIX"
        className="relative w-full max-w-md rounded-2xl border border-[#F2D091]/15 bg-[#23402F] p-6 shadow-2xl text-center space-y-6"
      >
        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar modal PIX"
          className="absolute right-4 top-4 rounded-xl p-1.5 text-[#F2D091]/70 hover:bg-[#1F2120] hover:text-[#F2F2F2] transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F2A71B]/15 text-[#F2A71B] border border-[#F2A71B]/25">
          <QrCode className="h-7 w-7" />
        </div>

        <div>
          <h2 className="text-xl font-extrabold text-[#F2F2F2]">Pagamento via PIX</h2>
          <p className="text-xs text-[#F2D091]/80 mt-1">
            Utilize o QR Code ou a opção Copia e Cola no seu aplicativo do banco
          </p>
        </div>

        <div className="flex justify-center">
          {qrCodeBase64 ? (
            <div className="p-3 bg-white rounded-xl">
              <Image
                src={`data:image/png;base64,${qrCodeBase64}`}
                alt="QR Code PIX"
                width={180}
                height={180}
              />
            </div>
          ) : (
            <div className="flex h-44 w-44 flex-col items-center justify-center rounded-xl bg-[#1F2120] border border-dashed border-[#F2D091]/15 text-[#F2D091]/65 p-4">
              <ShieldCheck className="h-10 w-10 text-[#F2A71B] mb-2" />
              <span className="text-[11px] text-[#F2D091]/80">
                Use o código Copia e Cola abaixo para pagar
              </span>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <label className="block text-[11px] font-semibold text-[#F2D091]/80 uppercase" htmlFor="components-modules-modalpix-campo-1">
            Código Copia e Cola
          </label>
          <div className="flex items-center gap-2 rounded-xl bg-[#1F2120] border border-[#F2D091]/15 p-2">
            <input
              type="text"
              readOnly
              value={copiaECola}
              className="w-full bg-transparent text-xs text-[#F2F2F2]/90 font-mono outline-none px-2 truncate"
              id="components-modules-modalpix-campo-1"
              name="components-modules-modalpix-campo-1"
            />
            <button
              type="button"
              onClick={onCopiar}
              className="flex items-center gap-1.5 rounded-lg bg-[#F2911B] px-3 py-2 text-xs font-bold text-[#1F2120] transition-colors hover:bg-[#F2A71B] flex-shrink-0 cursor-pointer"
            >
              {codigoCopiado ? (
                <>
                  <Check className="h-4 w-4" /> Copiado!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" /> Copiar
                </>
              )}
            </button>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={onFechar}
            className="w-full rounded-xl bg-[#1F2120] py-3 text-xs font-bold text-[#F2F2F2] transition-colors hover:bg-[#23402F] cursor-pointer"
          >
            Acompanhar os Meus Pedidos
          </button>
        </div>
      </div>
    </div>
  )
}
