'use client'

import { useState, useEffect } from 'react'
import { ShieldAlert } from 'lucide-react'

export function ModalVerificacaoIdade() {
  const [estaAberto, setEstaAberto] = useState(false)

  useEffect(() => {
    const idadeConfirmada = localStorage.getItem('confirmou_maioridade')
    if (!idadeConfirmada) {
      // Adia a atualização para fora do ciclo síncrono para evitar cascading renders
      requestAnimationFrame(() => {
        setEstaAberto(true)
      })
    }
  }, [])

  const confirmarMaioridade = () => {
    localStorage.setItem('confirmou_maioridade', 'true')
    setEstaAberto(false)
  }

  const recusarMaioridade = () => {
    window.location.href = 'https://www.google.com'
  }

  if (!estaAberto) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-xl bg-[#23402F] border border-[#F2D091]/15 p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#F2A71B]/15 text-[#F2A71B]">
          <ShieldAlert className="h-8 w-8" />
        </div>

        <h2 className="text-2xl font-bold text-[#F2F2F2] mb-2">
          Conteúdo Restrito (+18)
        </h2>

        <p className="text-sm text-[#F2D091]/80 mb-6">
          Este site contém produtos destinados exclusivamente a maiores de 18 anos. Por favor, confirme a sua idade para continuar.
        </p>

        <div className="flex flex-col gap-3">
          <button
            onClick={confirmarMaioridade}
            className="w-full rounded-lg bg-[#F2911B] px-4 py-3 font-semibold text-[#1F2120] transition-colors hover:bg-[#F2A71B] active:bg-amber-700"
          >
            Tenho 18 anos ou mais (Entrar)
          </button>

          <button
            onClick={recusarMaioridade}
            className="w-full rounded-lg border border-[#F2D091]/30 bg-transparent px-4 py-3 font-semibold text-[#F2D091]/80 transition-colors hover:bg-[#1F2120] hover:text-[#F2F2F2]"
          >
            Sou menor de 18 anos (Sair)
          </button>
        </div>
      </div>
    </div>
  )
}