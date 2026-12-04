'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { criarClienteSupabase } from '@/lib/supabase/client'
import {
  Save,
  ArrowLeft,
  Plus,
  Trash2,
  Loader2,
  Upload,
  X,
  Palette,
  Sparkles,
  Package,
  Check,
  Tags,
} from 'lucide-react'

const OPCOES_VENDA_PADRAO = [
  'Unidade',
  'Livreto',
  'Caixa',
  'Display',
  'Pacote',
  'Maço',
  'Kit',
  'Cor / Personalizado',
]

// Atalhos de cores padrão para lojistas
const CORES_PREDEFINIDAS = [
  { nome: 'Preto', hex: '#18181b' },
  { nome: 'Azul', hex: '#2563eb' },
  { nome: 'Vermelho', hex: '#dc2626' },
  { nome: 'Verde', hex: '#16a34a' },
  { nome: 'Amarelo', hex: '#eab308' },
  { nome: 'Roxo', hex: '#9333ea' },
  { nome: 'Laranja', hex: '#ea580c' },
  { nome: 'Branco', hex: '#f8fafc' },
  { nome: 'Rosa', hex: '#ec4899' },
  { nome: 'Prata / Inox', hex: '#94a3b8' },
  { nome: 'Arco-Íris / Camaleão', hex: '#f43f5e' },
]

export interface CategoriaOption {
  id: string
  nome: string
  slug?: string
}

export interface VariacaoForm {
  id?: string
  opcao_venda?: string
  nome_variacao: string
  cor_hex?: string
  sku: string
  preco: number | string
  preco_promocional?: number | string
  quantidade_estoque: number | string
  permite_entrega_app?: boolean
  permite_correios?: boolean
  imagensUrl: string[]
  uploading?: boolean
}

export interface ProdutoFormProps {
  categoriasIniciais?: CategoriaOption[]
  produtoInicial?: {
    id: string
    nome: string
    slug: string
    marca?: string
    categoria_id?: string | null
    categorias_ids?: string[] | null
    descricao?: string
    ativo: boolean
    permite_entrega_app?: boolean
    permite_correios?: boolean
    variacoes: VariacaoForm[]
  }
}

function inferirOpcaoVenda(nomeVariacao: string): string {
  const norm = nomeVariacao.toLowerCase()
  if (norm.includes('livreto')) return 'Livreto'
  if (norm.includes('caixa')) return 'Caixa'
  if (norm.includes('display')) return 'Display'
  if (norm.includes('pacote')) return 'Pacote'
  if (norm.includes('maço') || norm.includes('maco')) return 'Maço'
  if (norm.includes('kit')) return 'Kit'
  if (norm.includes('unidade')) return 'Unidade'
  return 'Cor / Personalizado'
}

function compactarImagem(file: File, maxDimensao = 1000, qualidade = 0.8): Promise<File> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new window.Image()
    img.src = objectUrl

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        let { width, height } = img

        if (width > height) {
          if (width > maxDimensao) {
            height = Math.round((height * maxDimensao) / width)
            width = maxDimensao
          }
        } else {
          if (height > maxDimensao) {
            width = Math.round((width * maxDimensao) / height)
            height = maxDimensao
          }
        }

        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx?.drawImage(img, 0, 0, width, height)

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl)
            if (!blob) {
              resolve(file)
              return
            }
            const nomeWebp = file.name.replace(/\.[^/.]+$/, '') + '.webp'
            resolve(
              new File([blob], nomeWebp, {
                type: 'image/webp',
                lastModified: Date.now(),
              })
            )
          },
          'image/webp',
          qualidade
        )
      } catch {
        URL.revokeObjectURL(objectUrl)
        resolve(file)
      }
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(file)
    }
  })
}

const ORDEM_SLUGS_FORM = [
  'bags-e-cases',
  'blunts-e-wraps',
  'bongs-e-pipes',
  'dixavadores-e-tesoura',
  'cuias-e-bandejas',
  'isqueiros-e-macaricos',
  'palheiros-e-fumos',
  'sedas-e-piteiras',
  'vidraria-e-fluidos',
  'acessorios-e-artigos',
]

function ordenarCategoriasForm(lista: CategoriaOption[]): CategoriaOption[] {
  return [...lista].sort((a, b) => {
    const idxA = ORDEM_SLUGS_FORM.indexOf(a.slug || '')
    const idxB = ORDEM_SLUGS_FORM.indexOf(b.slug || '')
    return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB)
  })
}

export function ProductForm({ produtoInicial, categoriasIniciais }: ProdutoFormProps) {
  const router = useRouter()
  const [salvando, setSalvando] = useState(false)

  const [nome, setNome] = useState(produtoInicial?.nome || '')
  const [slug, setSlug] = useState(produtoInicial?.slug || '')
  const [marca, setMarca] = useState(produtoInicial?.marca || '')

  const [categoriasSelecionadas, setCategoriasSelecionadas] = useState<string[]>(() => {
    if (Array.isArray(produtoInicial?.categorias_ids) && produtoInicial.categorias_ids.length > 0) {
      return produtoInicial.categorias_ids
    }
    if (produtoInicial?.categoria_id) {
      return [produtoInicial.categoria_id]
    }
    return []
  })

  const [categorias, setCategorias] = useState<CategoriaOption[]>(categoriasIniciais || [])
  const [carregandoCategorias, setCarregandoCategorias] = useState(!categoriasIniciais?.length)
  const [descricao, setDescricao] = useState(produtoInicial?.descricao || '')
  const [ativo, setAtivo] = useState(produtoInicial?.ativo ?? true)

  const [variacoesParaDeletar, setVariacoesParaDeletar] = useState<string[]>([])

  useEffect(() => {
    if (categoriasIniciais && categoriasIniciais.length > 0) {
      const ordenadas = ordenarCategoriasForm(categoriasIniciais)
      const timerCat = window.setTimeout(() => {
        setCategorias(ordenadas)
        setCarregandoCategorias(false)
      }, 0)
      return () => window.clearTimeout(timerCat)
    }
    let montado = true
    async function carregarCategorias() {
      try {
        const resp = await fetch('/api/categories', { cache: 'no-store' })
        const json = await resp.json()
        if (montado && Array.isArray(json.categorias) && json.categorias.length > 0) {
          setCategorias(ordenarCategoriasForm(json.categorias))
          setCarregandoCategorias(false)
          return
        }
      } catch {
        // fallback para consulta direta
      }

      const supabase = criarClienteSupabase()
      const { data } = await supabase
        .from('categorias')
        .select('id, nome, slug')
        .order('nome', { ascending: true })

      if (montado) {
        if (Array.isArray(data) && data.length > 0) {
          setCategorias(data.filter((c) => c.nome.trim().toLowerCase() !== 'sedas'))
        }
        setCarregandoCategorias(false)
      }
    }
    carregarCategorias()
    return () => {
      montado = false
    }
  }, [categoriasIniciais])

  const handleToggleCategoria = (catId: string) => {
    setCategoriasSelecionadas((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    )
  }

  const [variacoes, setVariacoes] = useState<VariacaoForm[]>(() => {
    if (produtoInicial?.variacoes?.length) {
      return produtoInicial.variacoes.map((v) => {
        const vObj = v as unknown as { imagens?: string[]; imagemUrl?: string; cor_hex?: string }
        const listaImagens = vObj.imagens?.length
          ? vObj.imagens
          : vObj.imagemUrl
          ? [vObj.imagemUrl]
          : []
        const nomeVar = v.nome_variacao || 'Unidade'
        return {
          ...v,
          opcao_venda: inferirOpcaoVenda(nomeVar),
          nome_variacao: nomeVar,
          cor_hex: vObj.cor_hex || '#f59e0b',
          permite_entrega_app: v.permite_entrega_app ?? true,
          permite_correios: v.permite_correios ?? true,
          imagensUrl: listaImagens,
        }
      })
    }
    return [
      {
        opcao_venda: 'Unidade',
        nome_variacao: 'Unidade',
        cor_hex: '#18181b',
        sku: '',
        preco: '',
        preco_promocional: '',
        quantidade_estoque: 10,
        permite_entrega_app: true,
        permite_correios: true,
        imagensUrl: [],
      },
    ]
  })

  const handleGerarSlug = (val: string) => {
    setNome(val)
    if (!produtoInicial) {
      setSlug(
        val
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)+/g, '')
      )
    }
  }

  const handleAdicionarVariacao = (nomeOpcao = '', hex = '#f59e0b', opcaoVenda = 'Cor / Personalizado') => {
    setVariacoes((prev) => [
      ...prev,
      {
        opcao_venda: opcaoVenda,
        nome_variacao: nomeOpcao || 'Nova Opção',
        cor_hex: hex,
        sku: '',
        preco: prev[0]?.preco || '',
        preco_promocional: prev[0]?.preco_promocional || '',
        quantidade_estoque: 10,
        permite_entrega_app: prev[0]?.permite_entrega_app ?? true,
        permite_correios: prev[0]?.permite_correios ?? true,
        imagensUrl: [],
      },
    ])
  }

  const handleRemoverVariacao = (index: number) => {
    if (variacoes.length === 1) return
    const varRemovida = variacoes[index]
    if (varRemovida.id) {
      setVariacoesParaDeletar((prev) => [...prev, varRemovida.id!])
    }
    setVariacoes((prev) => prev.filter((_, i) => i !== index))
  }

  const handleAtualizarVariacao = (
    index: number,
    campo: keyof VariacaoForm,
    valor: unknown
  ) => {
    setVariacoes((prev) => {
      const novas = [...prev]
      const atual = { ...novas[index], [campo]: valor }

      if (campo === 'opcao_venda' && typeof valor === 'string' && valor !== 'Cor / Personalizado') {
        const ehPadraoAnterior =
          !atual.nome_variacao ||
          atual.nome_variacao === 'Nova Opção' ||
          OPCOES_VENDA_PADRAO.includes(atual.nome_variacao)
        if (ehPadraoAnterior) {
          atual.nome_variacao = valor
        }
      }

      novas[index] = atual
      return novas
    })
  }

  const handleUploadImagem = async (index: number, file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('Formato inválido. Selecione apenas arquivos de imagem (JPG, PNG ou WebP).')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      alert('A imagem ultrapassa o limite de 10 MB. Escolha um arquivo menor.')
      return
    }

    const variacaoAtual = variacoes[index]
    if (variacaoAtual.imagensUrl.length >= 5) {
      alert('Limite máximo de 5 fotos atingido para esta opção.')
      return
    }

    const supabase = criarClienteSupabase()
    handleAtualizarVariacao(index, 'uploading', true)

    try {
      const arquivoLeve = await compactarImagem(file, 1000, 0.8)
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.webp`
      const filePath = `produtos/${fileName}`

      const { error: uploadError } = await supabase.storage
        .from('produtos')
        .upload(filePath, arquivoLeve, { cacheControl: '3600', upsert: true })

      if (uploadError) throw uploadError

      const { data } = supabase.storage.from('produtos').getPublicUrl(filePath)
      const novasImagens = [...variacaoAtual.imagensUrl, data.publicUrl]
      handleAtualizarVariacao(index, 'imagensUrl', novasImagens)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro no upload'
      alert(`Erro no upload: ${msg}`)
    } finally {
      handleAtualizarVariacao(index, 'uploading', false)
    }
  }

  const handleRemoverImagemIndex = (variacaoIndex: number, imgIndex: number) => {
    const variacaoAtual = variacoes[variacaoIndex]
    const novasImagens = variacaoAtual.imagensUrl.filter((_, i) => i !== imgIndex)
    handleAtualizarVariacao(variacaoIndex, 'imagensUrl', novasImagens)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSalvando(true)

    try {
      const supabase = criarClienteSupabase()

      const payloadProduto: Record<string, unknown> = {
        nome,
        slug,
        marca: marca || null,
        categoria_id: categoriasSelecionadas[0] || null,
        categorias_ids: categoriasSelecionadas,
        descricao: descricao || null,
        ativo,
      }

      let produtoId = produtoInicial?.id

      if (produtoId) {
        let { error: errProd } = await supabase
          .from('produtos')
          .update(payloadProduto)
          .eq('id', produtoId)

        if (
          errProd &&
          (errProd.message?.includes('categorias_ids') ||
            errProd.message?.includes('permite_entrega_app') ||
            errProd.message?.includes('permite_correios'))
        ) {
          const fallback = { ...payloadProduto }
          if (errProd.message?.includes('categorias_ids')) {
            delete (fallback as { categorias_ids?: unknown }).categorias_ids
          }
          if (errProd.message?.includes('permite_entrega_app')) {
            delete (fallback as { permite_entrega_app?: unknown }).permite_entrega_app
          }
          if (errProd.message?.includes('permite_correios')) {
            delete (fallback as { permite_correios?: unknown }).permite_correios
          }
          const resFb = await supabase.from('produtos').update(fallback).eq('id', produtoId)
          errProd = resFb.error
        }
        if (errProd) throw errProd
      } else {
        let { data: novoProd, error: errProd } = await supabase
          .from('produtos')
          .insert(payloadProduto)
          .select('id')
          .single()

        if (
          errProd &&
          (errProd.message?.includes('categorias_ids') ||
            errProd.message?.includes('permite_entrega_app') ||
            errProd.message?.includes('permite_correios'))
        ) {
          const fallback = { ...payloadProduto }
          if (errProd.message?.includes('categorias_ids')) {
            delete (fallback as { categorias_ids?: unknown }).categorias_ids
          }
          if (errProd.message?.includes('permite_entrega_app')) {
            delete (fallback as { permite_entrega_app?: unknown }).permite_entrega_app
          }
          if (errProd.message?.includes('permite_correios')) {
            delete (fallback as { permite_correios?: unknown }).permite_correios
          }
          const resFb = await supabase.from('produtos').insert(fallback).select('id').single()
          novoProd = resFb.data
          errProd = resFb.error
        }
        if (errProd || !novoProd) throw errProd
        produtoId = novoProd.id
      }

      if (variacoesParaDeletar.length > 0) {
        await supabase
          .from('variacoes_produto')
          .delete()
          .in('id', variacoesParaDeletar)
      }

      await Promise.all(
        variacoes.map(async (v, i) => {
          const precoNum =
            typeof v.preco === 'number'
              ? v.preco
              : parseFloat(String(v.preco).replace(',', '.')) || 0
          const precoPromoNum = v.preco_promocional
            ? typeof v.preco_promocional === 'number'
              ? v.preco_promocional
              : parseFloat(String(v.preco_promocional).replace(',', '.'))
            : null

          const payloadVariacao = {
            produto_id: produtoId,
            nome_variacao: v.nome_variacao || v.opcao_venda || `Opção ${i + 1}`,
            cor_hex: v.cor_hex || '#f59e0b',
            sku: v.sku || `${slug}-${i + 1}`,
            preco: precoNum,
            preco_promocional: precoPromoNum,
            quantidade_estoque: Math.max(0, Number(v.quantidade_estoque) || 0),
            imagens: v.imagensUrl,
          }

          if (v.id) {
            let { error: errVar } = await supabase
              .from('variacoes_produto')
              .update(payloadVariacao)
              .eq('id', v.id)

            if (errVar && (errVar.message?.includes('cor_hex') || errVar.message?.includes('column'))) {
              const { ...payloadSemHex } = payloadVariacao
              const fallback = await supabase
                .from('variacoes_produto')
                .update(payloadSemHex)
                .eq('id', v.id)
              errVar = fallback.error
            }
            if (errVar) throw errVar
          } else {
            let { error: errVar } = await supabase
              .from('variacoes_produto')
              .insert(payloadVariacao)

            if (errVar && (errVar.message?.includes('cor_hex') || errVar.message?.includes('column'))) {
              const { ...payloadSemHex } = payloadVariacao
              const fallback = await supabase
                .from('variacoes_produto')
                .insert(payloadSemHex)
              errVar = fallback.error
            }
            if (errVar) throw errVar
          }
        })
      )

      router.push('/admin/products')
      router.refresh()
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : ''
      const msg = rawMsg.includes('duplicate key') ? 'Já existe um produto cadastrado com este slug/URL.' : 'Não foi possível salvar o produto. Verifique os dados e suas permissões.'
      alert(`Erro ao salvar produto: ${msg}`)
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8 max-w-4xl">
      {/* Botões Superiores */}
      <div className="flex items-center justify-between border-b border-[#F2D091]/15 pb-4">
        <Link
          href="/admin/products"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#F2D091]/80 hover:text-[#F2F2F2] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar para Produtos
        </Link>
        <button
          type="submit"
          disabled={salvando}
          className="inline-flex items-center gap-2 rounded-xl bg-[#F2911B] px-5 py-2.5 text-xs font-extrabold text-[#1F2120] hover:bg-[#F2A71B] disabled:opacity-50 transition-all shadow-lg shadow-[#F2911B]/25 cursor-pointer"
        >
          <Save className="h-4 w-4" /> {salvando ? 'Salvando...' : produtoInicial ? 'Salvar Alterações' : 'Cadastrar Produto'}
        </button>
      </div>

      {/* Informações Básicas */}
      <div className="rounded-2xl bg-[#23402F] border border-[#F2D091]/15 p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[#F2D091]/15 pb-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#F2A71B]">
            Informações do Produto
          </h2>
          <div className="flex flex-col gap-3">
            <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={ativo}
              onChange={(e) => setAtivo(e.target.checked)}
              className="h-4 w-4 accent-[#F2A71B] rounded"
             id="components-modules-admin-product-form-campo-1" name="components-modules-admin-product-form-campo-1"/>
            <span className="text-xs font-semibold text-[#F2F2F2]/90">Produto Ativo na Loja</span>
          </label>

            
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#F2D091]/80 uppercase" htmlFor="components-modules-admin-product-form-campo-2">
              Nome do Produto
            </label>
            <input
              type="text"
              required
              value={nome}
              onChange={(e) => handleGerarSlug(e.target.value)}
              className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 px-4 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
              placeholder="Ex: Isqueiro Clipper Colecionável"
             id="components-modules-admin-product-form-campo-2" name="components-modules-admin-product-form-campo-2"/>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#F2D091]/80 uppercase" htmlFor="components-modules-admin-product-form-campo-4">Marca</label>
            <input
              type="text"
              value={marca}
              onChange={(e) => setMarca(e.target.value)}
              className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 px-4 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
              placeholder="Ex: Clipper, Zippo, RAW"
             id="components-modules-admin-product-form-campo-3" name="components-modules-admin-product-form-campo-3"/>
          </div>
        </div>

        {/* Seções / Categorias da Vitrine (Múltipla Escolha) */}
        <div className="space-y-2.5 rounded-xl bg-[#1F2120]/75 border border-[#F2D091]/15 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-[#F2D091]/90 uppercase flex items-center gap-1.5" htmlFor="components-modules-admin-product-form-campo-4">
              <Tags className="h-3.5 w-3.5 text-[#F2A71B]" /> Seções / Categorias da Vitrine
            </label>
            <span className="text-[11px] font-semibold text-[#F2A71B]">
              {categoriasSelecionadas.length === 0
                ? 'Nenhuma marcada (aparece apenas em Todas)'
                : `${categoriasSelecionadas.length} ${categoriasSelecionadas.length === 1 ? 'seção selecionada' : 'seções selecionadas'}`}
            </span>
          </div>

          {carregandoCategorias ? (
            <div className="flex items-center gap-2 py-2 text-xs text-[#F2D091]/70">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F2A71B]" />
              <span>Carregando seções...</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-1">
              {categorias.map((cat) => {
                const marcada = categoriasSelecionadas.includes(cat.id)
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleToggleCategoria(cat.id)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-all cursor-pointer ${
                      marcada
                        ? 'border-[#F2A71B] bg-[#F2A71B]/15 font-bold text-[#F2F2F2]'
                        : 'border-[#F2D091]/15 bg-[#23402F]/50 font-medium text-[#F2D091]/80 hover:border-[#F2D091]/40 hover:text-[#F2F2F2]'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        marcada
                          ? 'border-[#F2A71B] bg-[#F2A71B] text-[#1F2120]'
                          : 'border-[#F2D091]/35 bg-[#1F2120]'
                      }`}
                    >
                      {marcada && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <span className="truncate">{cat.nome}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#F2D091]/80 uppercase" htmlFor="components-modules-admin-product-form-campo-5">
            Slug (URL gerada automaticamente)
          </label>
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="w-full rounded-xl bg-[#1F2120]/70 border border-[#F2D091]/15 px-4 py-2.5 text-xs text-[#F2D091]/80 font-mono outline-none focus:border-[#F2A71B]"
           id="components-modules-admin-product-form-campo-4" name="components-modules-admin-product-form-campo-4"/>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-[#F2D091]/80 uppercase" htmlFor="components-modules-admin-product-form-campo-6">Descrição</label>
          <textarea
            rows={3}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            className="w-full rounded-xl bg-[#1F2120] border border-[#F2D091]/15 p-4 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
            placeholder="Detalhes sobre o material, chama recarregável, tamanho..."
           id="components-modules-admin-product-form-campo-5" name="components-modules-admin-product-form-campo-5"/>
        </div>
      </div>

      {/* GERENCIADOR DEDICADO DE OPÇÕES DE VENDA E CORES */}
      <div className="rounded-2xl bg-[#23402F] border border-[#F2D091]/15 p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#F2D091]/15 pb-4">
          <div>
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#F2A71B] flex items-center gap-2">
              <Palette className="h-4 w-4" /> Opções de Venda, Cores & Variações
            </h2>
            <p className="text-[11px] text-[#F2D091]/80 mt-0.5">
              Cadastre opções de venda (Unidade, Livreto, Caixa, Pacote) ou cores com fotos, preço e estoque.
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleAdicionarVariacao()}
            className="flex items-center gap-1.5 rounded-xl bg-[#F2A71B]/15 border border-[#F2A71B]/35 px-3.5 py-2 text-xs font-bold text-[#F2A71B] hover:bg-[#F2A71B]/20 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Nova Opção / Cor
          </button>
        </div>

        {/* Atalhos Rápidos de Opções de Venda e Cores */}
        <div className="space-y-3 bg-[#1F2120]/70 p-4 rounded-xl border border-[#F2D091]/15">
          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#F2D091]/80 flex items-center gap-1">
              <Package className="h-3 w-3 text-[#F2A71B]" /> Adicionar Opção de Venda Rápida:
            </span>
            <div className="flex flex-wrap gap-2">
              {['Unidade', 'Livreto', 'Caixa', 'Display', 'Pacote', 'Maço', 'Kit'].map((opc) => (
                <button
                  key={opc}
                  type="button"
                  onClick={() => handleAdicionarVariacao(opc, '#f59e0b', opc)}
                  className="rounded-lg border border-[#F2A71B]/30 bg-[#23402F] px-2.5 py-1 text-[11px] font-semibold text-[#F2A71B] hover:bg-[#F2A71B]/15 transition-all cursor-pointer"
                >
                  + {opc}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-[#F2D091]/10">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#F2D091]/80 flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-[#F2A71B]" /> Adicionar Cor Rápida:
            </span>
            <div className="flex flex-wrap gap-2">
              {CORES_PREDEFINIDAS.map((cor) => (
                <button
                  key={cor.nome}
                  type="button"
                  onClick={() => handleAdicionarVariacao(cor.nome, cor.hex, 'Cor / Personalizado')}
                  className="flex items-center gap-1.5 rounded-lg border border-[#F2D091]/15 bg-[#23402F] px-2.5 py-1 text-[11px] font-semibold text-[#F2F2F2]/90 hover:border-[#F2A71B]/50 hover:text-[#F2F2F2] transition-all cursor-pointer"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/40"
                    style={{ backgroundColor: cor.hex }}
                  />
                  + {cor.nome}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* LISTA DE CARDS DE OPÇÕES / CORES */}
        <div className="space-y-6">
          {variacoes.map((v, index) => (
            <div
              key={v.id || index}
              className="rounded-2xl bg-[#1F2120] border border-[#F2D091]/20 p-5 space-y-4 relative"
            >
              {variacoes.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoverVariacao(index)}
                  className="absolute top-4 right-4 text-[#F2D091]/65 hover:text-red-400 transition-colors cursor-pointer"
                  title="Remover Opção"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                {/* Seletor de Opção de Venda */}
                <div className="sm:col-span-3 space-y-1.5">
                  <label className="text-[10px] font-extrabold text-[#F2D091]/80 uppercase tracking-wider" htmlFor="components-modules-admin-product-form-campo-7">
                    Opção de Venda
                  </label>
                  <select
                    value={v.opcao_venda || 'Unidade'}
                    onChange={(e) => handleAtualizarVariacao(index, 'opcao_venda', e.target.value)}
                    className="w-full rounded-xl bg-[#23402F] border border-[#F2D091]/15 px-3 py-2 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B] font-semibold cursor-pointer"
                   id="components-modules-admin-product-form-campo-6" name="components-modules-admin-product-form-campo-6">
                    {OPCOES_VENDA_PADRAO.map((opc) => (
                      <option key={opc} value={opc}>
                        {opc}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Nome da Cor ou Detalhe da Opção */}
                <div className="sm:col-span-4 space-y-1.5">
                  <label className="text-[10px] font-extrabold text-[#F2D091]/80 uppercase tracking-wider" htmlFor="components-modules-admin-product-form-campo-8">
                    Nome da Cor ou Opção
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={v.cor_hex || '#f59e0b'}
                      onChange={(e) => handleAtualizarVariacao(index, 'cor_hex', e.target.value)}
                      className="h-9 w-9 shrink-0 rounded-lg border border-[#F2D091]/15 bg-[#23402F] cursor-pointer p-0.5"
                      title="Escolher Cor Visual"
                     id="components-modules-admin-product-form-campo-7" name="components-modules-admin-product-form-campo-7"/>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Livreto 110mm, Caixa c/ 50, Preto..."
                      value={v.nome_variacao}
                      onChange={(e) => handleAtualizarVariacao(index, 'nome_variacao', e.target.value)}
                      className="w-full rounded-xl bg-[#23402F] border border-[#F2D091]/15 px-3.5 py-2 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B] font-semibold"
                     id="components-modules-admin-product-form-campo-8" name="components-modules-admin-product-form-campo-8"/>
                  </div>
                </div>

                {/* Preço Normal */}
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[10px] font-extrabold text-[#F2D091]/80 uppercase tracking-wider" htmlFor="components-modules-admin-product-form-campo-10">
                    Preço (R$)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="0.00"
                    value={v.preco}
                    onChange={(e) => handleAtualizarVariacao(index, 'preco', e.target.value)}
                    className="w-full rounded-xl bg-[#23402F] border border-[#F2D091]/15 px-3 py-2 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B] font-semibold"
                   id="components-modules-admin-product-form-campo-9" name="components-modules-admin-product-form-campo-9"/>
                </div>

                {/* Preço Promocional */}
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[10px] font-extrabold text-[#F2A71B] uppercase tracking-wider" htmlFor="components-modules-admin-product-form-campo-12">
                    Oferta (R$)
                  </label>
                  <input
                    type="text"
                    placeholder="Opcional"
                    value={v.preco_promocional ?? ''}
                    onChange={(e) => handleAtualizarVariacao(index, 'preco_promocional', e.target.value)}
                    className="w-full rounded-xl bg-[#23402F] border border-[#F2A71B]/35 px-3 py-2 text-xs text-[#F2A71B] font-bold outline-none focus:border-[#F2A71B] placeholder-[#F2D091]/40"
                   id="components-modules-admin-product-form-campo-10" name="components-modules-admin-product-form-campo-10"/>
                </div>

                {/* Estoque */}
                <div className="sm:col-span-1 space-y-1.5">
                  <label className="text-[10px] font-extrabold text-[#F2D091]/80 uppercase tracking-wider" htmlFor="components-modules-admin-product-form-campo-12">
                    Est.
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={v.quantidade_estoque}
                    onChange={(e) => handleAtualizarVariacao(index, 'quantidade_estoque', e.target.value)}
                    className="w-full rounded-xl bg-[#23402F] border border-[#F2D091]/15 px-2.5 py-2 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B] font-semibold"
                   id="components-modules-admin-product-form-campo-11" name="components-modules-admin-product-form-campo-11"/>
                </div>
              </div>

              {/* PERMISSÕES DE ENTREGA POR VARIAÇÃO */}
              <div className="flex flex-wrap gap-5 pt-3 border-t border-[#F2D091]/10">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={v.permite_entrega_app ?? true}
                    onChange={(e) => handleAtualizarVariacao(index, 'permite_entrega_app', e.target.checked)}
                    className="h-4 w-4 rounded border-[#F2D091]/40 bg-[#23402F] text-[#F2A71B] focus:ring-[#F2A71B]"
                  />
                  <span className="text-xs font-medium text-[#F2F2F2]">
                    Permite entrega rápida por App (mín. R$ 10,00)
                  </span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={v.permite_correios ?? true}
                    onChange={(e) => handleAtualizarVariacao(index, 'permite_correios', e.target.checked)}
                    className="h-4 w-4 rounded border-[#F2D091]/40 bg-[#23402F] text-[#F2A71B] focus:ring-[#F2A71B]"
                  />
                  <span className="text-xs font-medium text-[#F2F2F2]">
                    Permite envio pelos Correios (mín. R$ 100,00)
                  </span>
                </label>
              </div>

                            {/* FOTOS ESPECÍFICAS DA OPÇÃO / COR (Até 5 Fotos) */}
              <div className="space-y-2 pt-3 border-t border-[#F2D091]/10">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#F2D091]/80">
                  Fotos para &quot;{v.nome_variacao || v.opcao_venda || 'Opção'}&quot; ({v.imagensUrl.length}/5)
                </span>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {v.imagensUrl.map((url, imgIndex) => (
                    <div
                      key={url + imgIndex}
                      className="relative h-16 w-16 overflow-hidden rounded-xl border border-[#F2D091]/15 bg-[#23402F] group"
                    >
                      <Image src={url} alt="Foto da Opção" fill className="object-cover" />
                      <button
                        type="button"
                        onClick={() => handleRemoverImagemIndex(index, imgIndex)}
                        className="absolute top-1 right-1 rounded-full bg-red-600/90 p-1 text-[#F2F2F2] opacity-90 hover:bg-red-500 transition-opacity"
                        title="Remover Foto"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}

                  {v.uploading && (
                    <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-[#F2D091]/15 bg-[#23402F] text-[#F2A71B]">
                      <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                  )}

                  {v.imagensUrl.length < 5 && !v.uploading && (
                    <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#F2D091]/30 bg-[#23402F]/60 text-[#F2D091]/80 hover:border-[#F2A71B] hover:text-[#F2F2F2] transition-all">
                      <Upload className="h-4 w-4 text-[#F2A71B]" />
                      <span className="text-[9px] font-extrabold">+ Foto</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          if (file) handleUploadImagem(index, file)
                        }}
                       id="components-modules-admin-product-form-campo-12" name="components-modules-admin-product-form-campo-12"/>
                    </label>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </form>
  )
}
