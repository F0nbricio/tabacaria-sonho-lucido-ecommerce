'use client'

import { useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { criarClienteSupabase } from '@/lib/supabase/client'
import {
  User,
  MapPin,
  CreditCard,
  QrCode,
  FileText,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Package,
  Trash2,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react'

interface CartaoSalvoResumo {
  bandeira: string
  ultimos_digitos: string
  nome_titular: string
  validade: string
}

function formatarCpf(valor: string): string {
  const nums = valor.replace(/\D/g, '').slice(0, 11)
  return nums
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

function validarDigitosCpf(cpfLimpo: string): boolean {
  if (cpfLimpo.length !== 11 || /^(\d)\1{10}$/.test(cpfLimpo)) return false
  let soma = 0
  for (let i = 0; i < 9; i++) soma += parseInt(cpfLimpo.charAt(i), 10) * (10 - i)
  let resto = (soma * 10) % 11
  if (resto === 10 || resto === 11) resto = 0
  if (resto !== parseInt(cpfLimpo.charAt(9), 10)) return false

  soma = 0
  for (let i = 0; i < 10; i++) soma += parseInt(cpfLimpo.charAt(i), 10) * (11 - i)
  resto = (soma * 10) % 11
  if (resto === 10 || resto === 11) resto = 0
  return resto === parseInt(cpfLimpo.charAt(10), 10)
}

function formatarTelefone(valor: string): string {
  const nums = valor.replace(/\D/g, '').slice(0, 11)
  if (nums.length <= 10) {
    return nums.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2')
  }
  return nums.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2')
}

function formatarCep(valor: string): string {
  const nums = valor.replace(/\D/g, '').slice(0, 8)
  return nums.replace(/(\d{5})(\d)/, '$1-$2')
}

function detectarBandeiraCartao(numeroLimpo: string): string {
  if (/^4/.test(numeroLimpo)) return 'Visa'
  if (/^(5[1-5]|2[2-7])/.test(numeroLimpo)) return 'Mastercard'
  if (/^3[47]/.test(numeroLimpo)) return 'Amex'
  if (/^(4011|4312|4389|4514|4576|5041|5066|5090|6277|6362|6363|6504|6505|6516|6550)/.test(numeroLimpo)) {
    return 'Elo'
  }
  if (/^(606282|3841)/.test(numeroLimpo)) return 'Hipercard'
  return 'Cartão'
}

export default function AccountProfilePage() {
  const router = useRouter()
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [feedback, setFeedback] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null)

  const [email, setEmail] = useState('')
  const [nomeCompleto, setNomeCompleto] = useState('')
  const [cpf, setCpf] = useState('')
  const [telefone, setTelefone] = useState('')

  const [enderecoId, setEnderecoId] = useState<string | null>(null)
  const [cep, setCep] = useState('')
  const [logradouro, setLogradouro] = useState('')
  const [numero, setNumero] = useState('')
  const [complemento, setComplemento] = useState('')
  const [bairro, setBairro] = useState('')
  const [cidade, setCidade] = useState('')
  const [estado, setEstado] = useState('')
  const [buscandoCep, setBuscandoCep] = useState(false)

  const [pagamentoPreferido, setPagamentoPreferido] = useState<'pix' | 'cartao_credito' | 'boleto'>('pix')
  const [cartaoSalvo, setCartaoSalvo] = useState<CartaoSalvoResumo | null>(null)
  const [editandoCartao, setEditandoCartao] = useState(false)
  const [numeroCartaoNovo, setNumeroCartaoNovo] = useState('')
  const [nomeCartaoNovo, setNomeCartaoNovo] = useState('')
  const [validadeCartaoNovo, setValidadeCartaoNovo] = useState('')

  useEffect(() => {
    async function carregarPerfil() {
      const supabase = criarClienteSupabase()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session?.access_token) {
        router.push('/auth/login?redirectTo=/account')
        return
      }

      setEmail(session.user.email || '')

      try {
        const resp = await fetch('/api/account/profile', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
        const dados = await resp.json()

        if (resp.ok && dados.usuario) {
          setNomeCompleto(dados.usuario.nome_completo || '')
          if (dados.usuario.cpf) setCpf(formatarCpf(dados.usuario.cpf))
          if (dados.usuario.telefone) setTelefone(formatarTelefone(dados.usuario.telefone))
          if (dados.usuario.pagamento_preferido) {
            setPagamentoPreferido(dados.usuario.pagamento_preferido)
          }
          if (dados.usuario.cartao_salvo?.ultimos_digitos) {
            setCartaoSalvo(dados.usuario.cartao_salvo)
          }
        }

        if (resp.ok && dados.endereco) {
          setEnderecoId(dados.endereco.id || null)
          if (dados.endereco.cep) setCep(formatarCep(dados.endereco.cep))
          setLogradouro(dados.endereco.logradouro || '')
          setNumero(dados.endereco.numero || '')
          setComplemento(dados.endereco.complemento || '')
          setBairro(dados.endereco.bairro || '')
          setCidade(dados.endereco.cidade || '')
          setEstado(dados.endereco.estado || '')
        }
      } finally {
        setCarregando(false)
      }
    }

    carregarPerfil()
  }, [router])

  const handleCepChange = async (valor: string) => {
    const formatado = formatarCep(valor)
    setCep(formatado)
    const limpo = formatado.replace(/\D/g, '')

    if (limpo.length === 8) {
      setBuscandoCep(true)
      try {
        const resp = await fetch(`https://viacep.com.br/ws/${limpo}/json/`)
        if (resp.ok) {
          const viaCep = await resp.json()
          if (!viaCep.erro) {
            if (viaCep.logradouro) setLogradouro(viaCep.logradouro)
            if (viaCep.bairro) setBairro(viaCep.bairro)
            if (viaCep.localidade) setCidade(viaCep.localidade)
            if (viaCep.uf) setEstado(viaCep.uf)
          }
        }
      } finally {
        setBuscandoCep(false)
      }
    }
  }

  const handleRemoverCartao = async () => {
    setCartaoSalvo(null)
    setEditandoCartao(true)
    setNumeroCartaoNovo('')
    setNomeCartaoNovo('')
    setValidadeCartaoNovo('')
  }

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)

    const cpfLimpo = cpf.replace(/\D/g, '')
    if (cpfLimpo.length > 0 && !validarDigitosCpf(cpfLimpo)) {
      setFeedback({ tipo: 'erro', texto: 'CPF inválido. Verifique os números digitados.' })
      return
    }

    let cartaoParaSalvar: CartaoSalvoResumo | null | undefined = undefined
    const numCartaoLimpo = numeroCartaoNovo.replace(/\D/g, '')

    if (pagamentoPreferido === 'cartao_credito' && (editandoCartao || !cartaoSalvo) && numCartaoLimpo.length > 0) {
      if (numCartaoLimpo.length < 13 || !nomeCartaoNovo.trim() || validadeCartaoNovo.length < 5) {
        setFeedback({
          tipo: 'erro',
          texto: 'Preencha número, nome do titular e validade (MM/AA) para salvar o cartão.',
        })
        return
      }
      cartaoParaSalvar = {
        bandeira: detectarBandeiraCartao(numCartaoLimpo),
        ultimos_digitos: numCartaoLimpo.slice(-4),
        nome_titular: nomeCartaoNovo.trim().toUpperCase(),
        validade: validadeCartaoNovo,
      }
    } else if (!cartaoSalvo) {
      cartaoParaSalvar = null
    }

    setSalvando(true)
    try {
      const supabase = criarClienteSupabase()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session?.access_token) {
        router.push('/auth/login?redirectTo=/account')
        return
      }

      const resp = await fetch('/api/account/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          nomeCompleto,
          cpf: cpfLimpo,
          telefone,
          pagamentoPreferido,
          ...(cartaoParaSalvar !== undefined ? { cartaoSalvo: cartaoParaSalvar } : {}),
          enderecoId,
          endereco: {
            cep,
            logradouro,
            numero,
            complemento,
            bairro,
            cidade,
            estado,
          },
        }),
      })

      const dados = await resp.json()
      if (!resp.ok) {
        throw new Error(dados?.erro || 'Não foi possível salvar os dados.')
      }

      if (dados.enderecoId) setEnderecoId(dados.enderecoId)
      if (cartaoParaSalvar) {
        setCartaoSalvo(cartaoParaSalvar)
        setEditandoCartao(false)
        setNumeroCartaoNovo('')
      }

      setFeedback({
        tipo: 'sucesso',
        texto: 'Dados salvos com sucesso! Eles já serão preenchidos automaticamente na finalização da compra.',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar informações.'
      setFeedback({ tipo: 'erro', texto: msg })
    } finally {
      setSalvando(false)
    }
  }

  if (carregando) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#F2A71B]" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 space-y-8">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F2F2F2]">Minha Conta</h1>
          <p className="text-xs text-[#F2D091]/80 mt-1">
            Salve seus dados pessoais, endereço padrão e forma de pagamento para agilizar suas compras
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/account/orders"
            className="inline-flex items-center gap-2 rounded-2xl border border-[#F2D091]/20 bg-[#1F2120] px-4 py-2.5 text-xs font-extrabold text-[#F2F2F2] hover:border-[#F2A71B] transition-colors"
          >
            <Package className="h-4 w-4 text-[#F2A71B]" /> Meus Pedidos
          </Link>
          <Link
            href="/catalog"
            className="inline-flex items-center gap-2 rounded-2xl bg-[#F2911B] px-4 py-2.5 text-xs font-extrabold text-[#1F2120] hover:bg-[#F2A71B] transition-colors"
          >
            <ShoppingBag className="h-4 w-4" /> Catálogo
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border p-4 text-xs font-semibold ${
            feedback.tipo === 'sucesso'
              ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
              : 'border-red-500/30 bg-red-500/15 text-red-300'
          }`}
        >
          {feedback.tipo === 'sucesso' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.texto}</span>
        </div>
      )}

      <form onSubmit={handleSalvar} className="space-y-6">
        {/* 1. Dados Pessoais */}
        <div className="rounded-3xl border border-[#F2D091]/15 bg-[#23402F]/55 p-6 space-y-4">
          <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-[#F2A71B]">
            <User className="h-4 w-4" /> 1. Dados Pessoais
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-1">E-mail da Conta</label>
              <input
                type="email"
                readOnly
                value={email}
                className="w-full rounded-xl border border-[#F2D091]/10 bg-[#181A19]/80 px-3.5 py-2.5 text-xs text-[#F2D091]/60 outline-none"
               id="app-account-page-campo-1" name="app-account-page-campo-1"/>
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-2">Nome Completo</label>
              <input
                type="text"
                value={nomeCompleto}
                onChange={(e) => setNomeCompleto(e.target.value)}
                placeholder="Seu nome completo"
                className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
               id="app-account-page-campo-1" name="app-account-page-campo-1"/>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-4">CPF (+18)</label>
              <input
                type="text"
                maxLength={14}
                value={cpf}
                onChange={(e) => setCpf(formatarCpf(e.target.value))}
                placeholder="000.000.000-00"
                className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
               id="app-account-page-campo-2" name="app-account-page-campo-2"/>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-5">Telefone / WhatsApp</label>
              <input
                type="text"
                maxLength={15}
                value={telefone}
                onChange={(e) => setTelefone(formatarTelefone(e.target.value))}
                placeholder="(31) 99999-9999"
                className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
               id="app-account-page-campo-3" name="app-account-page-campo-3"/>
            </div>
          </div>
        </div>

        {/* 2. Endereço Padrão */}
        <div className="rounded-3xl border border-[#F2D091]/15 bg-[#23402F]/55 p-6 space-y-4">
          <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-[#F2A71B]">
            <MapPin className="h-4 w-4" /> 2. Endereço Padrão de Entrega
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-6">
                CEP {buscandoCep && '(Buscando...)'}
              </label>
              <input
                type="text"
                maxLength={9}
                value={cep}
                onChange={(e) => handleCepChange(e.target.value)}
                placeholder="00000-000"
                className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
               id="app-account-page-campo-4" name="app-account-page-campo-4"/>
            </div>

            <div className="sm:col-span-4 space-y-1">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-7">Logradouro / Rua</label>
              <input
                type="text"
                value={logradouro}
                onChange={(e) => setLogradouro(e.target.value)}
                placeholder="Rua, Avenida..."
                className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
               id="app-account-page-campo-5" name="app-account-page-campo-5"/>
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-8">Número</label>
              <input
                type="text"
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                placeholder="123"
                className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
               id="app-account-page-campo-6" name="app-account-page-campo-6"/>
            </div>

            <div className="sm:col-span-4 space-y-1">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-9">Complemento</label>
              <input
                type="text"
                value={complemento}
                onChange={(e) => setComplemento(e.target.value)}
                placeholder="Apto, Bloco, Referência..."
                className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
               id="app-account-page-campo-7" name="app-account-page-campo-7"/>
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-10">Bairro</label>
              <input
                type="text"
                value={bairro}
                onChange={(e) => setBairro(e.target.value)}
                placeholder="Bairro"
                className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
               id="app-account-page-campo-8" name="app-account-page-campo-8"/>
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-11">Cidade</label>
              <input
                type="text"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                placeholder="Betim"
                className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
               id="app-account-page-campo-9" name="app-account-page-campo-9"/>
            </div>

            <div className="sm:col-span-1 space-y-1">
              <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-12">UF</label>
              <input
                type="text"
                maxLength={2}
                value={estado}
                onChange={(e) => setEstado(e.target.value.toUpperCase())}
                placeholder="MG"
                className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] uppercase outline-none focus:border-[#F2A71B]"
               id="app-account-page-campo-10" name="app-account-page-campo-10"/>
            </div>
          </div>
        </div>

        {/* 3. Preferência de Pagamento */}
        <div className="rounded-3xl border border-[#F2D091]/15 bg-[#23402F]/55 p-6 space-y-4">
          <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-[#F2A71B]">
            <CreditCard className="h-4 w-4" /> 3. Forma de Pagamento Preferida
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setPagamentoPreferido('pix')}
              className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-xs font-extrabold transition-all cursor-pointer ${
                pagamentoPreferido === 'pix'
                  ? 'border-[#F2A71B] bg-[#F2A71B]/15 text-[#F2A71B]'
                  : 'border-[#F2D091]/15 bg-[#1F2120] text-[#F2F2F2]/80 hover:border-[#F2D091]/40'
              }`}
            >
              <QrCode className="h-6 w-6" />
              <span>PIX Instantâneo</span>
            </button>

            <button
              type="button"
              onClick={() => setPagamentoPreferido('cartao_credito')}
              className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-xs font-extrabold transition-all cursor-pointer ${
                pagamentoPreferido === 'cartao_credito'
                  ? 'border-[#F2A71B] bg-[#F2A71B]/15 text-[#F2A71B]'
                  : 'border-[#F2D091]/15 bg-[#1F2120] text-[#F2F2F2]/80 hover:border-[#F2D091]/40'
              }`}
            >
              <CreditCard className="h-6 w-6" />
              <span>Cartão de Crédito</span>
            </button>

            <button
              type="button"
              onClick={() => setPagamentoPreferido('boleto')}
              className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-xs font-extrabold transition-all cursor-pointer ${
                pagamentoPreferido === 'boleto'
                  ? 'border-[#F2A71B] bg-[#F2A71B]/15 text-[#F2A71B]'
                  : 'border-[#F2D091]/15 bg-[#1F2120] text-[#F2F2F2]/80 hover:border-[#F2D091]/40'
              }`}
            >
              <FileText className="h-6 w-6" />
              <span>Boleto Bancário</span>
            </button>
          </div>

          {pagamentoPreferido === 'cartao_credito' && (
            <div className="space-y-4 rounded-2xl border border-[#F2D091]/15 bg-[#1F2120]/90 p-4">
              {cartaoSalvo && !editandoCartao ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-black text-[#F2F2F2]">
                      {cartaoSalvo.bandeira} •••• {cartaoSalvo.ultimos_digitos}
                    </p>
                    <p className="text-[11px] text-[#F2D091]/80">
                      Titular: {cartaoSalvo.nome_titular} • Validade: {cartaoSalvo.validade}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditandoCartao(true)}
                      className="rounded-xl border border-[#F2A71B]/40 bg-[#F2A71B]/10 px-3 py-1.5 text-[11px] font-bold text-[#F2A71B] hover:bg-[#F2A71B]/20 cursor-pointer"
                    >
                      Trocar Cartão
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoverCartao}
                      className="rounded-xl border border-red-500/30 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20 cursor-pointer"
                      title="Remover cartão salvo"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-4 flex items-center gap-1.5 text-[11px] text-emerald-300">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span>Por segurança, apenas a bandeira, os 4 últimos dígitos e a validade ficam salvos.</span>
                  </div>

                  <div className="sm:col-span-4 space-y-1">
                    <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-13">Número do Cartão</label>
                    <input
                      type="text"
                      maxLength={19}
                      value={numeroCartaoNovo}
                      onChange={(e) =>
                        setNumeroCartaoNovo(
                          e.target.value
                            .replace(/\D/g, '')
                            .slice(0, 16)
                            .replace(/(\d{4})(?=\d)/g, '$1 ')
                        )
                      }
                      placeholder="0000 0000 0000 0000"
                      className="w-full rounded-xl border border-[#F2D091]/15 bg-[#181A19] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                     id="app-account-page-campo-11" name="app-account-page-campo-11"/>
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-13">Nome no Cartão</label>
                    <input
                      type="text"
                      value={nomeCartaoNovo}
                      onChange={(e) => setNomeCartaoNovo(e.target.value.toUpperCase())}
                      placeholder="COMO IMPRESSO NO CARTÃO"
                      className="w-full rounded-xl border border-[#F2D091]/15 bg-[#181A19] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                     id="app-account-page-campo-12" name="app-account-page-campo-12"/>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-[#F2D091]/80" htmlFor="app-account-page-campo-13">Validade</label>
                    <input
                      type="text"
                      maxLength={5}
                      value={validadeCartaoNovo}
                      onChange={(e) =>
                        setValidadeCartaoNovo(
                          e.target.value
                            .replace(/\D/g, '')
                            .slice(0, 4)
                            .replace(/(\d{2})(\d)/, '$1/$2')
                        )
                      }
                      placeholder="MM/AA"
                      className="w-full rounded-xl border border-[#F2D091]/15 bg-[#181A19] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                     id="app-account-page-campo-13" name="app-account-page-campo-13"/>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={salvando}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#F2911B] px-7 py-4 text-xs font-extrabold uppercase tracking-wider text-[#1F2120] hover:bg-[#F2A71B] disabled:opacity-50 transition-all shadow-lg shadow-[#F2911B]/25 cursor-pointer"
          >
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {salvando ? 'Salvando...' : 'Salvar Minhas Informações'}
          </button>
        </div>
      </form>
    </div>
  )
}
