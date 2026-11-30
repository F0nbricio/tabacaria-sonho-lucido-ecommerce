export interface Usuario {
  id: string
  email: string
  nomeCompleto: string
  cpf: string
  telefone?: string
  dataNascimento: string
}

export interface Endereco {
  id: string
  usuarioId: string
  cep: string
  logradouro: string
  numero: string
  complemento?: string
  bairro: string
  cidade: string
  estado: string
  enderecoPadrao: boolean
}

export interface Categoria {
  id: string
  nome: string
  slug: string
  descricao?: string
}

export interface VariacaoProduto {
  id: string
  produtoId: string
  sku: string
  nomeVariacao: string
  preco: number
  precoPromocional?: number
  quantidadeEstoque: number
  imagens: string[]
}

export interface Produto {
  id: string
  categoriaId?: string
  nome: string
  slug: string
  descricao?: string
  marca?: string
  ativo: boolean
  restritoMaioridade: boolean
  variacoes?: VariacaoProduto[]
}

export interface ItemCarrinho {
  variacaoId: string
  produtoId: string
  nomeProduto: string
  nomeVariacao: string
  precoUnitario: number
  quantidade: number
  imagemUrl: string
}