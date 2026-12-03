'use client'

import { useState, useEffect, Suspense } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MapPin, Mail, Clock, ExternalLink, ShieldAlert, Truck } from 'lucide-react'

const DADOS_LOJA = {
  whatsappNumero: '5531994680860',
  whatsappExibicao: '(31) 99468-0860',
  instagramUsuario: '@tabacariasonholucido',
  instagramUrl: 'https://instagram.com/tabacariasonholucido/',
  email: 'tabacosonholucido@gmail.com',
  enderecoLinha1: 'R. do Rosário, 581 — Angola',
  enderecoLinha2: 'Betim - MG • CEP 32604-165',
  googleMapsUrl:
    'https://www.google.com/maps/search/?api=1&query=R.+do+Ros%C3%A1rio%2C+581+-+Angola%2C+Betim+-+MG%2C+32604-165',
  horarios: [
    { dias: 'Segunda', horas: '13:00 – 19:00' },
    { dias: 'Terça e Quarta', horas: '14:00 – 23:00' },
    { dias: 'Quinta a Sábado', horas: '09:00 – 23:00' },
    { dias: 'Domingo', horas: '12:00 – 23:00' },
  ],
  cnpj: '',
}

function FooterConteudo() {
  const pathname = usePathname()
  const [anoAtual, setAnoAtual] = useState(2026)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAnoAtual(new Date().getFullYear())
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  // Não exibe o rodapé da vitrine dentro do Painel Admin
  if (pathname?.startsWith('/admin')) {
    return null
  }

  const linkWhatsApp = `https://wa.me/${DADOS_LOJA.whatsappNumero}?text=${encodeURIComponent(
    'Olá! Vim pelo site da Tabacaria Sonho Lúcido e gostaria de tirar uma dúvida.'
  )}`

  return (
    <footer className="mt-16 border-t border-[#F2D091]/15 bg-[#181A19] text-[#F2F2F2]">
      {/* Faixa superior de destaque */}
      <div className="border-b border-[#F2D091]/10 bg-[#23402F]/50">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-3.5 text-center sm:flex-row sm:px-6 sm:text-left">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F2D091]">
            <Truck className="h-4 w-4 shrink-0 text-[#F2A71B]" />
            <span>Entrega rápida na região via Uber Entrega &amp; 99Entrega</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F2A71B]">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>Venda proibida para menores de 18 anos</span>
          </div>
        </div>
      </div>

      {/* Conteúdo Principal do Rodapé */}
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Coluna 1: Identidade da Marca */}
          <div className="space-y-4">
            <Link href="/" className="inline-flex items-center gap-3 group">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-[#F2A71B] bg-white shadow-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo-sonho-lucido.jpg"
                  alt="Tabacaria Sonho Lúcido"
                  className="h-full w-full object-cover scale-[1.22]"
                />
              </div>
              <div
                style={{ fontFamily: "'BroncoLogo', sans-serif" }}
                className="flex flex-col leading-none select-none"
              >
                <span className="text-[10px] uppercase tracking-[0.22em] text-[#F2A71B]">
                  TABACARIA
                </span>
                <span className="mt-0.5 flex items-baseline text-lg uppercase tracking-[0.06em] text-[#F2F2F2]">
                  SONHO&nbsp;
                  <span className="inline-flex items-baseline text-[#F2A71B]">
                    L
                    <span className="relative inline-block">
                      U
                      <svg
                        viewBox="0 0 10 8"
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-[3px] left-1/2 h-[6px] w-[7px] -translate-x-1/2 fill-[#F2A71B]"
                      >
                        <polygon points="6.5,0 9.8,0 4.5,6.8 1.8,6.8" />
                      </svg>
                    </span>
                    CIDO
                  </span>
                </span>
              </div>
            </Link>

            <p className="text-xs leading-relaxed text-[#F2D091]/75">
              Sedas, blunts, dixavadores, bongs, isqueiros, cuias e acessórios selecionados com entrega rápida e atendimento direto.
            </p>

            {/* Botões de Redes Sociais */}
            <div className="flex items-center gap-2.5 pt-1">
              <a
                href={DADOS_LOJA.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram da Tabacaria Sonho Lúcido"
                className="inline-flex items-center gap-2 rounded-xl border border-[#F2D091]/15 bg-[#23402F]/80 px-3.5 py-2 text-xs font-bold text-[#F2F2F2] transition-all hover:border-[#F2A71B] hover:text-[#F2A71B]"
              >
                <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
                <span>{DADOS_LOJA.instagramUsuario}</span>
              </a>
            </div>
          </div>

          {/* Coluna 2: Navegação */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F2A71B]">
              Navegação
            </h3>
            <ul className="space-y-2 text-xs text-[#F2D091]/80">
              <li>
                <Link href="/" className="transition-colors hover:text-[#F2F2F2]">
                  Início
                </Link>
              </li>
              <li>
                <Link href="/catalog" className="transition-colors hover:text-[#F2F2F2]">
                  Catálogo Completo
                </Link>
              </li>
            </ul>
          </div>

          {/* Coluna 3: Contato & Horários */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F2A71B]">
              Contato &amp; Horários
            </h3>
            <ul className="space-y-2.5 text-xs text-[#F2D091]/80">
              <li>
                <a
                  href={linkWhatsApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 font-semibold text-[#F2F2F2] transition-colors hover:text-[#F2A71B]"
                >
                  <svg className="h-4 w-4 shrink-0 fill-[#25D366]" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.07 0C5.5 0 .16 5.34.16 11.91c0 2.1.55 4.15 1.6 5.96L0 24l6.31-1.65a11.87 11.87 0 0 0 5.76 1.47h.01c6.57 0 11.91-5.34 11.91-11.91 0-3.18-1.24-6.17-3.47-8.43zM12.08 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.38a9.86 9.86 0 0 1-1.51-5.25c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.89 7c0 5.45-4.44 9.88-9.9 9.88zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z" />
                  </svg>
                  <span>WhatsApp: {DADOS_LOJA.whatsappExibicao}</span>
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${DADOS_LOJA.email}`}
                  className="inline-flex items-center gap-2 transition-colors hover:text-[#F2F2F2]"
                >
                  <Mail className="h-4 w-4 shrink-0 text-[#F2A71B]" />
                  <span className="break-all">{DADOS_LOJA.email}</span>
                </a>
              </li>
              <li className="flex items-start gap-2 pt-0.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#F2A71B]" />
                <div className="space-y-1">
                  {DADOS_LOJA.horarios.map((item) => (
                    <p key={item.dias} className="leading-snug">
                      <span className="font-semibold text-[#F2F2F2]">{item.dias}:</span>{' '}
                      <span>{item.horas}</span>
                    </p>
                  ))}
                </div>
              </li>
            </ul>
          </div>

          {/* Coluna 4: Endereço */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F2A71B]">
              Onde Estamos
            </h3>
            <div className="space-y-2.5 text-xs text-[#F2D091]/80">
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F2A71B]" />
                <div>
                  <p className="font-semibold text-[#F2F2F2]">{DADOS_LOJA.enderecoLinha1}</p>
                  <p className="mt-0.5">{DADOS_LOJA.enderecoLinha2}</p>
                </div>
              </div>

              <a
                href={DADOS_LOJA.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F2A71B]/30 bg-[#F2A71B]/10 px-3 py-1.5 text-[11px] font-bold text-[#F2A71B] transition-colors hover:bg-[#F2A71B]/20"
              >
                <span>Ver no Google Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Barra Inferior de Direitos e Aviso Legal */}
      <div className="border-t border-[#F2D091]/10 bg-[#141615]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-center text-[11px] text-[#F2D091]/60 sm:flex-row sm:px-6 sm:text-left">
          <p>
            © {anoAtual} Tabacaria Sonho Lúcido. Todos os direitos reservados.
            {DADOS_LOJA.cnpj ? ` • CNPJ: ${DADOS_LOJA.cnpj}` : ''}
          </p>
          <p>
            Produtos destinados exclusivamente a maiores de 18 anos (Lei nº 8.069/90).
          </p>
        </div>
      </div>
    </footer>
  )
}

export function Footer() {
  return (
    <Suspense fallback={null}>
      <FooterConteudo />
    </Suspense>
  )
}
