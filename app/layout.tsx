import { WhatsAppFloat } from '@/components/layout/whatsapp-float'
import { Footer } from '@/components/layout/footer'
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { Navbar } from '@/components/layout/navbar'
import { ModalVerificacaoIdade } from '@/components/modules/age-gate/age-modal'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Tabacaria Sonho Lúcido | Loja Virtual',
  description: 'Catálogo de tabacaria com entrega rápida e checkout seguro.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className={`${inter.className} bg-[#1F2120] text-[#F2F2F2] antialiased min-h-screen flex flex-col`}
      >
        <ModalVerificacaoIdade />
        <Navbar />
        <main className="flex-1 w-full max-w-full overflow-x-hidden">{children}</main>
        <Footer />
        <WhatsAppFloat />
      </body>
    </html>
  )
}