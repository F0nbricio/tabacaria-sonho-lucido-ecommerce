'use client'

import { useState, useEffect, Suspense } from 'react'
import { usePathname } from 'next/navigation'

const WHATSAPP_NUMERO = '5531994680860'
const MENSAGEM_PADRAO =
  'Olá! Vim pelo site da Tabacaria Sonho Lúcido e gostaria de tirar uma dúvida.'

function WhatsAppFloatConteudo() {
  const pathname = usePathname()
  const [ocultarPorOverlay, setOcultarPorOverlay] = useState(false)

  useEffect(() => {
    const verificarOverlayAberto = () => {
      if (typeof document === 'undefined') return

      const bodyTravado = document.body.style.overflow === 'hidden'
      const dialogAberto = Boolean(document.querySelector('[role="dialog"]'))
      const gavetaCarrinhoAberta = Boolean(
        document.querySelector('[data-cart-open="true"], [data-carrinho-aberto="true"]')
      )

      setOcultarPorOverlay(bodyTravado || dialogAberto || gavetaCarrinhoAberta)
    }

    verificarOverlayAberto()

    const observer = new MutationObserver(() => {
      verificarOverlayAberto()
    })

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['style', 'class'],
      childList: true,
      subtree: true,
    })

    return () => observer.disconnect()
  }, [pathname])

  // Oculta no painel administrativo ou quando o carrinho/modal estiver aberto
  if (pathname?.startsWith('/admin') || ocultarPorOverlay) {
    return null
  }

  const hrefWhatsApp = `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(
    MENSAGEM_PADRAO
  )}`

  return (
    <a
      href={hrefWhatsApp}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Atendimento via WhatsApp da Tabacaria Sonho Lúcido"
      className="group fixed bottom-5 right-5 z-40 flex items-center justify-center rounded-full border border-[#25D366]/40 bg-[#181A19]/95 p-3.5 text-[#F2F2F2] shadow-xl shadow-black/50 backdrop-blur-md transition-all duration-200 hover:scale-105 hover:border-[#25D366] hover:bg-[#23402F]"
    >
      <span className="relative flex h-6 w-6 items-center justify-center">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#25D366]/30 opacity-75 group-hover:hidden" />
        <svg
          className="relative h-6 w-6 fill-[#25D366]"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M20.52 3.48A11.86 11.86 0 0 0 12.07 0C5.5 0 .16 5.34.16 11.91c0 2.1.55 4.15 1.6 5.96L0 24l6.31-1.65a11.87 11.87 0 0 0 5.76 1.47h.01c6.57 0 11.91-5.34 11.91-11.91 0-3.18-1.24-6.17-3.47-8.43zM12.08 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.38a9.86 9.86 0 0 1-1.51-5.25c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.89 7c0 5.45-4.44 9.88-9.9 9.88zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z" />
        </svg>
      </span>
    </a>
  )
}

export function WhatsAppFloat() {
  return (
    <Suspense fallback={null}>
      <WhatsAppFloatConteudo />
    </Suspense>
  )
}
