/* eslint-disable @next/next/no-img-element */
"use client";

import { verificarExpedienteLoja } from "@/lib/horario-loja";
import { ShippingThresholdBar } from "@/components/modules/checkout/shipping-threshold-bar";
import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { criarClienteSupabase } from "@/lib/supabase/client";
import { useCartStore } from "@/store/useCartStore";
import {
  User,
  ArrowLeft,
  ShieldCheck,
  MapPin,
  CreditCard,
  QrCode,
  FileText,
  CheckCircle2,
  Loader2,
  AlertCircle,
  ShoppingBag,
  Copy,
  Check,
  User as UserIcon,
  Truck,
  Zap,
  Clock,
  Store,
  ExternalLink,
  LogIn,
  UserPlus,
  Mail,
} from "lucide-react";

declare global {
  interface Window {
    MercadoPago?: new (
      publicKey: string,
      options?: { locale?: string },
    ) => {
      getPaymentMethods: (params: {
        bin: string;
      }) => Promise<{ results?: Array<{ id: string }> }>;
      createCardToken: (params: {
        cardNumber: string;
        cardholderName: string;
        cardExpirationMonth: string;
        cardExpirationYear: string;
        securityCode: string;
        identificationType: string;
        identificationNumber: string;
      }) => Promise<{ id?: string; message?: string }>;
    };
  }
}

const MP_PUBLIC_KEY = process.env.NEXT_PUBLIC_MERCADO_PAGO_PUBLIC_KEY || "";
const ROTA_ENTREGA_EXISTENTE: string | null = "/api/shipping/calculate";
const ROTA_CPF_EXISTENTE: string | null = null;

interface OpcaoEntrega {
  id: string;
  provedor: "uber" | "99" | "correios" | "loja" | "outro";
  nome: string;
  descricao: string;
  prazo: string;
  valor: number;
}

interface PedidoCriadoResumo {
  id: string;
  tokenRastreio?: string;
  statusPedido?: string;
  valorTotal: number;
  metodoPagamento: string;
  codigoPix: string;
  qrCodePixBase64?: string;
  linhaDigitavelBoleto: string;
  boletoUrl?: string;
  boletoVencimento?: string | null;
}

const OPCAO_RETIRADA_LOJA: OpcaoEntrega = {
  id: "retirar-na-loja",
  provedor: "loja",
  nome: "Retirar na Loja",
  descricao: "Retirada no balcão • R. do Rosário, 581 - Angola, Betim - MG",
  prazo: "Pronto em até 30 min",
  valor: 0,
};

function formatarCpf(valor: string): string {
  const nums = valor.replace(/\D/g, "").slice(0, 11);
  return nums
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

function validarDigitosCpf(cpfLimpo: string): boolean {
  if (cpfLimpo.length !== 11 || /^(\d)\1{10}$/.test(cpfLimpo)) return false;
  let soma = 0;
  for (let i = 0; i < 9; i++)
    soma += parseInt(cpfLimpo.charAt(i), 10) * (10 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(cpfLimpo.charAt(9), 10)) return false;

  soma = 0;
  for (let i = 0; i < 10; i++)
    soma += parseInt(cpfLimpo.charAt(i), 10) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  return resto === parseInt(cpfLimpo.charAt(10), 10);
}

function formatarTelefone(valor: string): string {
  const nums = valor.replace(/\D/g, "").slice(0, 11);
  if (nums.length <= 10) {
    return nums
      .replace(/(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  }
  return nums.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2");
}

function formatarCep(valor: string): string {
  const nums = valor.replace(/\D/g, "").slice(0, 8);
  return nums.replace(/(\d{5})(\d)/, "$1-$2");
}

function validarEmailBasico(valor: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor.trim());
}

function extrairOpcaoDeObjeto(
  it: Record<string, unknown>,
  idx: number,
): OpcaoEntrega | null {
  const nomeRaw = String(
    it.nome ??
      it.name ??
      it.titulo ??
      it.title ??
      it.provider ??
      it.servico ??
      it.service ??
      it.carrier ??
      "",
  ).trim();

  const valorRaw =
    it.valor ??
    it.price ??
    it.fee ??
    it.cost ??
    it.valor_frete ??
    it.amount ??
    it.preco;
  if (!nomeRaw && valorRaw === undefined) return null;

  const nomeFinal = nomeRaw || `Entrega ${idx + 1}`;
  const lower = nomeFinal.toLowerCase();
  const provedor: "uber" | "99" | "correios" | "outro" = lower.includes("uber")
    ? "uber"
    : lower.includes("99")
      ? "99"
      : lower.includes("correio") ||
          lower.includes("pac") ||
          lower.includes("sedex")
        ? "correios"
        : "outro";

  const valorNum = Number(valorRaw ?? 0);
  const valorSeguro = Number.isFinite(valorNum) && valorNum >= 0 ? valorNum : 0;
  const idBase = String(
    it.id ?? it.codigo ?? it.code ?? `opcao-${idx + 1}`,
  ).trim();
  const descricaoStr =
    String(it.descricao ?? it.description ?? it.detalhes ?? "").trim() ||
    undefined;
  const prazoStr =
    String(it.prazo ?? it.previsao ?? it.eta ?? it.tempo ?? "").trim() ||
    undefined;

  return {
    id: idBase,
    nome: nomeFinal,
    valor: valorSeguro,
    descricao: descricaoStr || "",
    prazo: prazoStr || "",
    provedor,
  };
}
function normalizarOpcoesEntrega(payload: unknown): OpcaoEntrega[] {
  if (!payload || typeof payload !== "object") return [];

  const encontrados: OpcaoEntrega[] = [];
  const visitados = new Set<unknown>();

  function explorar(node: unknown) {
    if (!node || typeof node !== "object" || visitados.has(node)) return;
    visitados.add(node);

    if (Array.isArray(node)) {
      node.forEach((item, idx) => {
        if (item && typeof item === "object") {
          const opcao = extrairOpcaoDeObjeto(
            item as Record<string, unknown>,
            idx,
          );
          if (opcao) encontrados.push(opcao);
        }
      });
      return null;
    }

    const obj = node as Record<string, unknown>;

    for (const [chave, val] of Object.entries(obj)) {
      const kLower = chave.toLowerCase();
      if (
        (kLower.includes("uber") ||
          kLower.includes("99") ||
          kLower.includes("correio") ||
          kLower.includes("pac") ||
          kLower.includes("sedex")) &&
        val !== null &&
        val !== undefined
      ) {
        if (typeof val === "number") {
          const isUber = kLower.includes("uber");
          const is99 = kLower.includes("99");
          encontrados.push({
            id: isUber ? "uber" : is99 ? "99" : kLower,
            provedor: isUber ? "uber" : is99 ? "99" : "correios",
            nome: isUber
              ? "Uber Entregas"
              : is99
                ? "99 Entrega"
                : `Correios (${chave.toUpperCase()})`,
            descricao: isUber
              ? "Uber Direct • Entrega expressa prioritária"
              : is99
                ? "99 Entrega • Motoboy parceiro em tempo real"
                : "Correios • Entrega nacional rastreada",
            prazo: isUber
              ? "25 a 45 min"
              : is99
                ? "30 a 50 min"
                : "3 a 7 dias úteis",
            valor: val,
          });
        } else if (typeof val === "object" && !Array.isArray(val)) {
          const vObj = val as Record<string, unknown>;
          const isUber = kLower.includes("uber");
          const is99 = kLower.includes("99");
          const opcao = extrairOpcaoDeObjeto(
            {
              nome: isUber
                ? "Uber Entregas"
                : is99
                  ? "99 Entrega"
                  : `Correios (${chave.toUpperCase()})`,
              ...vObj,
            },
            encontrados.length,
          );
          if (opcao) encontrados.push(opcao);
        }
      }
    }

    for (const val of Object.values(obj)) {
      if (val && typeof val === "object") {
        explorar(val);
      }
    }
  }

  explorar(payload);

  const unicos = new Map<string, OpcaoEntrega>();
  for (const op of encontrados) {
    const chave = `${op.nome.toLowerCase()}-${op.valor}`;
    if (!unicos.has(chave)) {
      unicos.set(chave, op);
    }
  }

  return Array.from(unicos.values()).filter((op) => {
    const n = op.nome.toLowerCase();
    const p = op.prazo.toLowerCase();
    return (
      op.provedor !== "loja" &&
      !n.includes("retirada") &&
      !n.includes("retirar na loja") &&
      !p.includes("pronto em 30 min (betim)")
    );
  });
}

export default function CheckoutPage() {
  const itens = useCartStore((state) => state.itens);
  const limparCarrinho = useCartStore((state) => state.limparCarrinho);
  const hasHydrated = useCartStore((state) => state._hasHydrated);

  const [montado, setMontado] = useState(false);
  const [carregandoUsuario, setCarregandoUsuario] = useState(true);
  const [processandoPedido, setProcessandoPedido] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [nomeCompleto, setNomeCompleto] = useState("");
  const [cpf, setCpf] = useState("");
  const [telefone, setTelefone] = useState("");
  const [dataNascimentoSalva, setDataNascimentoSalva] = useState<string | null>(
    null,
  );

  const [validandoCpf, setValidandoCpf] = useState(false);
  const [cpfStatus, setCpfStatus] = useState<{
    valido: boolean;
    mensagem: string;
  } | null>(null);

  const [enderecoId, setEnderecoId] = useState<string | null>(null);
  const [cep, setCep] = useState("");
  const [logradouro, setLogradouro] = useState("");
  const [numero, setNumero] = useState("");
  const [complemento, setComplemento] = useState("");
  const [bairro, setBairro] = useState("");
  const [cidade, setCidade] = useState("");
  const [estado, setEstado] = useState("");

  const [buscandoFrete, setBuscandoFrete] = useState(false);
  const [avisoFrete, setAvisoFrete] = useState<string | null>(null);
  const [opcoesEntrega, setOpcoesEntrega] = useState<OpcaoEntrega[]>([
    OPCAO_RETIRADA_LOJA,
  ]);
  const [entregaSelecionada, setEntregaSelecionada] = useState<string>(
    OPCAO_RETIRADA_LOJA.id,
  );

  const [metodoPagamento, setMetodoPagamento] = useState<
    "pix" | "cartao_credito" | "boleto"
  >("pix");
  const [numeroCartao, setNumeroCartao] = useState("");
  const [nomeCartao, setNomeCartao] = useState("");
  const [validadeCartao, setValidadeCartao] = useState("");
  const [cvvCartao, setCvvCartao] = useState("");
  const [parcelasCartao, setParcelasCartao] = useState("1");
  const [aceiteMaioridade, setAceiteMaioridade] = useState(false);
  const [cartaoSalvo, setCartaoSalvo] = useState<{
    bandeira: string;
    ultimos_digitos: string;
    nome_titular: string;
    validade: string;
  } | null>(null);
  const [usarCartaoSalvo, setUsarCartaoSalvo] = useState(false);
  const [salvarPreferenciasConta, setSalvarPreferenciasConta] = useState(true);

  const [pedidoCriado, setPedidoCriado] = useState<PedidoCriadoResumo | null>(
    null,
  );
  const [pixCopiado, setPixCopiado] = useState(false);
  const [boletoCopiado, setBoletoCopiado] = useState(false);
  const [linkRastreioCopiado, setLinkRastreioCopiado] = useState(false);

  useEffect(() => {
    const tMontado = window.setTimeout(() => setMontado(true), 0);
    const cleanupTimer = () => window.clearTimeout(tMontado);
    if (
      typeof window !== "undefined" &&
      !window.MercadoPago &&
      !document.getElementById("mp-sdk-v2")
    ) {
      const script = document.createElement("script");
      script.id = "mp-sdk-v2";
      script.src = "https://sdk.mercadopago.com/js/v2";
      script.async = true;
      document.body.appendChild(script);
    }
    return () => {
      cleanupTimer();
    };
  }, []);

  const subtotal = useMemo(
    () =>
      itens.reduce(
        (acc, item) =>
          acc + (Number(item.preco) || 0) * (Number(item.quantidade) || 1),
        0,
      ),
    [itens],
  );

  const validarCpf = useCallback(async (cpfValor: string) => {
    const limpo = cpfValor.replace(/\D/g, "");
    if (limpo.length !== 11) {
      setCpfStatus(null);
      return false;
    }

    if (!validarDigitosCpf(limpo)) {
      setCpfStatus({
        valido: false,
        mensagem: "CPF inválido. Verifique os números digitados.",
      });
      return false;
    }

    if (!ROTA_CPF_EXISTENTE) {
      setCpfStatus({ valido: true, mensagem: "CPF válido e verificado." });
      return true;
    }

    setValidandoCpf(true);
    try {
      const resp = await fetch(ROTA_CPF_EXISTENTE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cpf: limpo }),
      });
      const dados = await resp.json();
      const ok =
        resp.ok && dados.valido !== false && dados.maiorDeIdade !== false;
      setCpfStatus({
        valido: ok,
        mensagem:
          dados.mensagem ||
          dados.message ||
          (ok
            ? "CPF verificado e maioridade (+18) confirmada."
            : "CPF não aprovado na verificação."),
      });
      if (dados.nome) setNomeCompleto((prev) => prev || String(dados.nome));
      if (dados.dataNascimento || dados.data_nascimento) {
        setDataNascimentoSalva(
          String(dados.dataNascimento || dados.data_nascimento),
        );
      }
      return ok;
    } catch {
      setCpfStatus({ valido: true, mensagem: "CPF válido." });
      return true;
    } finally {
      setValidandoCpf(false);
    }
  }, []);

  const cotarEntregaPorCep = useCallback(
    async (
      cepValor: string,
      preencherEndereco = true,
      dadosEnderecoAtual?: {
        logradouro?: string;
        numero?: string;
        bairro?: string;
        cidade?: string;
        estado?: string;
      },
    ) => {
      const limpo = cepValor.replace(/\D/g, "");
      if (limpo.length !== 8) {
        setOpcoesEntrega([OPCAO_RETIRADA_LOJA]);
        setAvisoFrete(null);
        return;
      }

      setBuscandoFrete(true);
      setAvisoFrete(null);

      let endResolvido = {
        logradouro: dadosEnderecoAtual?.logradouro || "",
        numero: dadosEnderecoAtual?.numero || "",
        bairro: dadosEnderecoAtual?.bairro || "",
        cidade: dadosEnderecoAtual?.cidade || "",
        estado: dadosEnderecoAtual?.estado || "",
      };

      try {
        const viaCepResp = await fetch(
          `https://viacep.com.br/ws/${limpo}/json/`,
        );
        if (viaCepResp.ok) {
          const viaCep = await viaCepResp.json();
          if (!viaCep.erro) {
            endResolvido = {
              ...endResolvido,
              logradouro: viaCep.logradouro || endResolvido.logradouro,
              bairro: viaCep.bairro || endResolvido.bairro,
              cidade: viaCep.localidade || endResolvido.cidade,
              estado: viaCep.uf || endResolvido.estado,
            };
            if (preencherEndereco) {
              if (viaCep.logradouro) setLogradouro(viaCep.logradouro);
              if (viaCep.bairro) setBairro(viaCep.bairro);
              if (viaCep.localidade) setCidade(viaCep.localidade);
              if (viaCep.uf) setEstado(viaCep.uf);
            }
          }
        }
      } catch {
        // Continua mesmo se ViaCEP oscilar
      }

      if (!ROTA_ENTREGA_EXISTENTE) {
        setBuscandoFrete(false);
        setAvisoFrete(
          "Nenhuma rota HTTP de cotação Uber/99 foi encontrada em app/api.",
        );
        return;
      }

      try {
        const itensAtuais = useCartStore.getState().itens.map((it) => ({
          id: it.id,
          produtoId: it.produtoId || it.id,
          produto_id: it.produtoId || it.id,
          variacaoId: it.variacaoId || it.id,
          variacao_id: it.variacaoId || it.id,
          nome: it.nome,
          preco: it.preco,
          quantidade: it.quantidade,
          quantity: it.quantidade,
        }));

        const resp = await fetch(ROTA_ENTREGA_EXISTENTE, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cep: limpo,
            cepDestino: limpo,
            cep_destino: limpo,
            destinationCep: limpo,
            zipCode: limpo,
            rua: endResolvido.logradouro,
            logradouro: endResolvido.logradouro,
            numero: endResolvido.numero || "100",
            bairro: endResolvido.bairro,
            cidade: endResolvido.cidade,
            estado: endResolvido.estado,
            uf: endResolvido.estado,
            subtotal,
            valorSubtotal: subtotal,
            itens: itensAtuais,
            items: itensAtuais,
            endereco: {
              cep: limpo,
              logradouro: endResolvido.logradouro,
              rua: endResolvido.logradouro,
              numero: endResolvido.numero || "100",
              bairro: endResolvido.bairro,
              cidade: endResolvido.cidade,
              estado: endResolvido.estado,
              uf: endResolvido.estado,
            },
          }),
        });

        const dados = await resp.json();

        if (!resp.ok) {
          setOpcoesEntrega([OPCAO_RETIRADA_LOJA]);
          setAvisoFrete(
            dados?.erro ||
              dados?.error ||
              dados?.message ||
              "Não foi possível cotar Uber/99 para este CEP. A opção Retirar na Loja (Grátis) continua disponível.",
          );
          return;
        }

        const opcoesApi = normalizarOpcoesEntrega(dados);
        const opcoesComLoja = [...opcoesApi, OPCAO_RETIRADA_LOJA];
        setOpcoesEntrega(opcoesComLoja);
        if (opcoesApi.length > 0) {
          setEntregaSelecionada((prev) =>
            prev &&
            prev !== OPCAO_RETIRADA_LOJA.id &&
            opcoesComLoja.some((o) => o.id === prev)
              ? prev
              : opcoesApi[0].id,
          );
        } else {
          setAvisoFrete(
            "Entrega por app indisponível para este CEP. Você pode selecionar Retirar na Loja (Grátis).",
          );
        }
      } catch {
        setAvisoFrete("Falha ao consultar a rota de entrega Uber/99.");
      } finally {
        setBuscandoFrete(false);
      }
    },
    [subtotal],
  );

  useEffect(() => {
    const supabase = criarClienteSupabase();

    async function carregarDadosCliente() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;

      // Fluxo visitante: permite continuar no checkout sem exigir login
      if (!user || !session?.access_token) {
        setUserId(null);
        setCarregandoUsuario(false);
        return;
      }

      setUserId(user.id);
      setEmail(user.email || "");
      setNomeCompleto(String(user.user_metadata?.full_name || ""));

      try {
        const respPerfil = await fetch("/api/account/profile", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (respPerfil.ok) {
          const dadosPerfil = await respPerfil.json();
          const u = dadosPerfil.usuario;
          const e = dadosPerfil.endereco;
          if (u) {
            if (u.nome_completo) setNomeCompleto(u.nome_completo);
            if (u.data_nascimento) setDataNascimentoSalva(u.data_nascimento);
            if (u.telefone) setTelefone(formatarTelefone(u.telefone));
            if (u.cpf) {
              setCpf(formatarCpf(u.cpf));
              validarCpf(u.cpf);
            }
            if (
              u.pagamento_preferido === "pix" ||
              u.pagamento_preferido === "cartao_credito" ||
              u.pagamento_preferido === "boleto"
            ) {
              setMetodoPagamento(u.pagamento_preferido);
            }
            if (u.cartao_salvo?.ultimos_digitos) {
              setCartaoSalvo(u.cartao_salvo);
              setUsarCartaoSalvo(true);
              if (u.cartao_salvo.nome_titular)
                setNomeCartao(u.cartao_salvo.nome_titular);
              if (u.cartao_salvo.validade)
                setValidadeCartao(u.cartao_salvo.validade);
            }
          }
          if (e) {
            setEnderecoId(e.id || null);
            setLogradouro(e.logradouro || "");
            setNumero(e.numero || "");
            setComplemento(e.complemento || "");
            setBairro(e.bairro || "");
            setCidade(e.cidade || "");
            setEstado(e.estado || "");
            if (e.cep) {
              setCep(formatarCep(e.cep));
              cotarEntregaPorCep(e.cep, false, {
                logradouro: e.logradouro,
                numero: e.numero,
                bairro: e.bairro,
                cidade: e.cidade,
                estado: e.estado,
              });
            }
          }
          setCarregandoUsuario(false);
          return;
        }
      } catch {
        // Fallback para leitura direta do perfil
      }

      const { data: usuarioDb } = await supabase
        .from("usuarios")
        .select("nome_completo, cpf, telefone, data_nascimento")
        .eq("id", user.id)
        .maybeSingle();

      if (usuarioDb) {
        if (usuarioDb.nome_completo) setNomeCompleto(usuarioDb.nome_completo);
        if (usuarioDb.data_nascimento)
          setDataNascimentoSalva(usuarioDb.data_nascimento);
        if (usuarioDb.telefone)
          setTelefone(formatarTelefone(usuarioDb.telefone));
        if (usuarioDb.cpf) {
          setCpf(formatarCpf(usuarioDb.cpf));
          validarCpf(usuarioDb.cpf);
        }
      }

      const { data: enderecosDb } = await supabase
        .from("enderecos")
        .select("*")
        .eq("usuario_id", user.id)
        .order("endereco_padrao", { ascending: false })
        .limit(1);

      if (enderecosDb && enderecosDb.length > 0) {
        const end = enderecosDb[0];
        setEnderecoId(end.id);
        setLogradouro(end.logradouro || "");
        setNumero(end.numero || "");
        setComplemento(end.complemento || "");
        setBairro(end.bairro || "");
        setCidade(end.cidade || "");
        setEstado(end.estado || "");
        if (end.cep) {
          setCep(formatarCep(end.cep));
          cotarEntregaPorCep(end.cep, false, {
            logradouro: end.logradouro,
            numero: end.numero,
            bairro: end.bairro,
            cidade: end.cidade,
            estado: end.estado,
          });
        }
      }

      setCarregandoUsuario(false);
    }

    carregarDadosCliente();
  }, [validarCpf, cotarEntregaPorCep]);

  const handleCpfChange = (valor: string) => {
    const formatado = formatarCpf(valor);
    setCpf(formatado);
    const limpo = formatado.replace(/\D/g, "");
    if (limpo.length === 11) {
      validarCpf(limpo);
    } else {
      setCpfStatus(null);
    }
  };

  const handleCepChange = (valor: string) => {
    const formatado = formatarCep(valor);
    setCep(formatado);
    const limpo = formatado.replace(/\D/g, "");
    if (limpo.length === 8) {
      cotarEntregaPorCep(limpo, true, {
        logradouro,
        numero,
        bairro,
        cidade,
        estado,
      });
    } else {
      setOpcoesEntrega([OPCAO_RETIRADA_LOJA]);
      setAvisoFrete(null);
    }
  };

  const opcaoEntregaAtual = useMemo(
    () =>
      opcoesEntrega.find((o) => o.id === entregaSelecionada) ||
      opcoesEntrega[0] ||
      null,
    [opcoesEntrega, entregaSelecionada],
  );

  const isRetiradaLoja = opcaoEntregaAtual?.provedor === "loja";
  const valorFrete = opcaoEntregaAtual ? opcaoEntregaAtual.valor : 0;
  const valorTotal = subtotal + valorFrete;

  const handleFinalizarPedido = async (e: React.FormEvent) => {
    e.preventDefault();

    const checkHorario = verificarExpedienteLoja();
    if (checkHorario.foraDoExpediente) {
      setErro(checkHorario.mensagem);
      return null;
    }
    setErro(null);

    if (itens.length === 0) {
      setErro("Seu carrinho está vazio.");
      return null;
    }

    if (!nomeCompleto.trim() || nomeCompleto.trim().length < 3) {
      setErro("Informe seu nome completo.");
      return null;
    }

    if (!validarEmailBasico(email)) {
      setErro(
        "Informe um e-mail válido para receber o comprovante e o link de acompanhamento.",
      );
      return null;
    }

    const cpfOk = await validarCpf(cpf);
    if (!cpfOk) {
      setErro(
        cpfStatus?.mensagem ||
          "Informe um CPF válido de titular maior de 18 anos.",
      );
      return;
    }

    if (telefone.replace(/\D/g, "").length < 10) {
      setErro("Informe um número de telefone ou WhatsApp válido com DDD.");
      return;
    }

    if (!isRetiradaLoja && cep.replace(/\D/g, "").length !== 8) {
      setErro("Informe um CEP válido com 8 dígitos para entrega.");
      return;
    }

    if (!aceiteMaioridade) {
      setErro(
        "Você precisa marcar a caixa confirmando ter 18 anos ou mais para concluir o pedido.",
      );
      return;
    }

    const cartaoLimpo = numeroCartao.replace(/\D/g, "");
    if (metodoPagamento === "cartao_credito") {
      if (
        cartaoLimpo.length < 13 ||
        !nomeCartao.trim() ||
        validadeCartao.length < 5 ||
        cvvCartao.length < 3
      ) {
        setErro(
          "Preencha número completo, titular, validade (MM/AA) e CVV do cartão.",
        );
        return;
      }
    }

    setProcessandoPedido(true);
    const supabase = criarClienteSupabase();

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      let cardToken = "";
      let paymentMethodId = "visa";

      if (metodoPagamento === "cartao_credito") {
        const [mesExp, anoCurto] = validadeCartao.split("/");
        const anoExp = anoCurto?.length === 2 ? `20${anoCurto}` : anoCurto;

        if (/^4/.test(cartaoLimpo)) paymentMethodId = "visa";
        else if (/^(5[1-5]|2[2-7])/.test(cartaoLimpo))
          paymentMethodId = "master";
        else if (/^3[47]/.test(cartaoLimpo)) paymentMethodId = "amex";
        else if (
          /^(4011|4312|4389|4514|4576|5041|5066|5090|6277|6362|6363|6504|6505|6516|6550)/.test(
            cartaoLimpo,
          )
        ) {
          paymentMethodId = "elo";
        } else if (/^(606282|3841)/.test(cartaoLimpo)) {
          paymentMethodId = "hipercard";
        }

        if (
          MP_PUBLIC_KEY &&
          typeof window !== "undefined" &&
          window.MercadoPago
        ) {
          const mp = new window.MercadoPago(MP_PUBLIC_KEY, { locale: "pt-BR" });
          try {
            const pm = await mp.getPaymentMethods({
              bin: cartaoLimpo.slice(0, 6),
            });
            if (pm?.results?.[0]?.id) {
              paymentMethodId = pm.results[0].id;
            }
          } catch {
            // Mantém bandeira inferida pelo BIN
          }

          const tokenResult = await mp.createCardToken({
            cardNumber: cartaoLimpo,
            cardholderName: nomeCartao.trim(),
            cardExpirationMonth: mesExp,
            cardExpirationYear: anoExp,
            securityCode: cvvCartao,
            identificationType: "CPF",
            identificationNumber: cpf.replace(/\D/g, ""),
          });

          if (!tokenResult?.id) {
            throw new Error(
              tokenResult?.message ||
                "Não foi possível validar os dados do cartão no Mercado Pago.",
            );
          }
          cardToken = tokenResult.id;
        } else {
          throw new Error(
            "SDK do Mercado Pago ainda carregando. Aguarde 2 segundos e tente novamente.",
          );
        }
      }

      const headersRequisicao: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (session?.access_token) {
        headersRequisicao.Authorization = `Bearer ${session.access_token}`;
      }

      const resp = await fetch("/api/checkout/finalizar", {
        method: "POST",
        headers: headersRequisicao,
        body: JSON.stringify({
          modoCheckout: session?.user ? "autenticado" : "visitante",
          email: email.trim(),
          nomeCompleto: nomeCompleto.trim(),
          cpf,
          telefone,
          dataNascimento: dataNascimentoSalva,
          maioridadeConfirmada: aceiteMaioridade,
          enderecoId: session?.user ? enderecoId : null,
          endereco: {
            cep: cep.replace(/\D/g, "") || (isRetiradaLoja ? "32604165" : ""),
            logradouro:
              logradouro.trim() ||
              (isRetiradaLoja ? "R. do Rosário (Retirada na Loja)" : ""),
            numero: numero.trim() || (isRetiradaLoja ? "581" : ""),
            complemento: complemento.trim() || null,
            bairro: bairro.trim() || (isRetiradaLoja ? "Angola" : ""),
            cidade: cidade.trim() || (isRetiradaLoja ? "Betim" : ""),
            estado: estado.trim().toUpperCase() || (isRetiradaLoja ? "MG" : ""),
            retirada_loja: isRetiradaLoja,
            ...(opcaoEntregaAtual
              ? {
                  modalidade_entrega: opcaoEntregaAtual.nome,
                  prazo_estimado: opcaoEntregaAtual.prazo,
                }
              : {}),
          },
          itens: itens.map((it) => {
            const rawId = String(it.variacaoId || it.id || "");
            const uuidMatch = rawId.match(
              /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i,
            );
            const variacaoLimpa = uuidMatch ? uuidMatch[1] : rawId;
            return {
              ...it,
              id: variacaoLimpa,
              variacaoId: variacaoLimpa,
            };
          }),
          subtotal,
          valorFrete,
          valorTotal,
          metodoPagamento,
          cardToken,
          paymentMethodId,
          installments: Number(parcelasCartao) || 1,
          salvarPreferencias: Boolean(session?.user) && salvarPreferenciasConta,
          ...(session?.user &&
          metodoPagamento === "cartao_credito" &&
          !usarCartaoSalvo &&
          numeroCartao.replace(/\D/g, "").length >= 13
            ? {
                cartaoNovoResumo: {
                  bandeira: /^4/.test(numeroCartao.replace(/\D/g, ""))
                    ? "Visa"
                    : /^(5[1-5]|2[2-7])/.test(numeroCartao.replace(/\D/g, ""))
                      ? "Mastercard"
                      : "Cartão",
                  ultimos_digitos: numeroCartao.replace(/\D/g, "").slice(-4),
                  nome_titular: nomeCartao.trim().toUpperCase(),
                  validade: validadeCartao,
                },
              }
            : {}),
        }),
      });

      const dados = await resp.json();

      if (!resp.ok || !dados.pedidoId) {
        throw new Error(dados?.erro || "Não foi possível concluir o pedido.");
      }

      limparCarrinho();

      const resumoCriado: PedidoCriadoResumo = {
        id: String(dados.pedidoId),
        tokenRastreio: dados.tokenRastreio
          ? String(dados.tokenRastreio)
          : undefined,
        statusPedido: dados.statusPedido
          ? String(dados.statusPedido)
          : undefined,
        valorTotal,
        metodoPagamento,
        codigoPix: String(dados.codigoPix || ""),
        qrCodePixBase64: String(dados.qrCodePixBase64 || ""),
        linhaDigitavelBoleto: String(dados.linhaDigitavelBoleto || ""),
        boletoUrl: String(dados.boletoUrl || ""),
        boletoVencimento: dados.boletoVencimento
          ? String(dados.boletoVencimento)
          : null,
      };

      setPedidoCriado(resumoCriado);
    } catch (err: unknown) {
      const mensagemErro =
        err instanceof Error
          ? err.message
          : "Erro ao processar o pagamento. Tente novamente.";
      setErro(mensagemErro);
    } finally {
      setProcessandoPedido(false);
    }
  };

  const handleCopiarPix = () => {
    if (!pedidoCriado) return;
    navigator.clipboard.writeText(pedidoCriado.codigoPix);
    setPixCopiado(true);
    setTimeout(() => setPixCopiado(false), 2500);
  };

  const handleCopiarBoleto = () => {
    if (!pedidoCriado) return;
    navigator.clipboard.writeText(pedidoCriado.linhaDigitavelBoleto);
    setBoletoCopiado(true);
    setTimeout(() => setBoletoCopiado(false), 2500);
  };

  const handleCopiarLinkRastreio = () => {
    if (!pedidoCriado?.tokenRastreio || typeof window === "undefined") return;
    const urlRastreio = `${window.location.origin}/pedido/${pedidoCriado.tokenRastreio}`;
    navigator.clipboard.writeText(urlRastreio);
    setLinkRastreioCopiado(true);
    setTimeout(() => setLinkRastreioCopiado(false), 2500);
  };

  if (!montado || (!hasHydrated && itens.length === 0) || carregandoUsuario) {
    return (
      <div className="flex min-h-[75vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#F2A71B]" />
      </div>
    );
  }

  if (pedidoCriado) {
    const urlPublicaPedido = pedidoCriado.tokenRastreio
      ? `/pedido/${pedidoCriado.tokenRastreio}`
      : null;

    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-3xl border border-[#F2D091]/20 bg-[#23402F] p-8 shadow-2xl space-y-6 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 border border-emerald-500/40">
            <CheckCircle2 className="h-9 w-9 text-emerald-400" />
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#F2A71B]">
              Pedido #{pedidoCriado.id.slice(0, 8).toUpperCase()}
            </span>
            <h1 className="text-2xl font-black text-[#F2F2F2]">
              {pedidoCriado.metodoPagamento === "pix"
                ? "Pagamento via PIX Gerado"
                : pedidoCriado.metodoPagamento === "boleto"
                  ? "Boleto Bancário Gerado"
                  : "Pedido Confirmado com Sucesso!"}
            </h1>
            <p className="text-xs text-[#F2D091]/80">
              Valor total:{" "}
              <strong className="text-[#F2A71B]">
                R$ {pedidoCriado.valorTotal.toFixed(2)}
              </strong>
            </p>
          </div>

          {urlPublicaPedido && (
            <div className="rounded-2xl border border-[#F2A71B]/30 bg-[#1F2120] p-4 text-left space-y-2.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F2A71B]">
                Link Direto de Acompanhamento do Pedido
              </p>
              <p className="text-xs text-[#F2D091]/80">
                Guarde este link para acompanhar o preparo e a entrega sem
                precisar de senha:
              </p>
              <div className="flex items-center gap-2 rounded-xl border border-[#F2D091]/15 bg-[#181A19] p-2.5">
                <input
                  type="text"
                  readOnly
                  value={
                    typeof window !== "undefined"
                      ? `${window.location.origin}${urlPublicaPedido}`
                      : urlPublicaPedido
                  }
                  className="w-full bg-transparent text-[11px] font-mono text-[#F2F2F2]/85 outline-none"
                  id="app-checkout-page-campo-1"
                  name="app-checkout-page-campo-1"
                />
                <button
                  type="button"
                  onClick={handleCopiarLinkRastreio}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#F2911B] px-3 py-2 text-xs font-extrabold text-[#1F2120] hover:bg-[#F2A71B] transition-colors cursor-pointer"
                >
                  {linkRastreioCopiado ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {linkRastreioCopiado ? "Copiado" : "Copiar Link"}
                </button>
              </div>
            </div>
          )}

          {pedidoCriado.metodoPagamento === "pix" && (
            <div className="rounded-2xl border border-[#F2D091]/20 bg-[#1F2120] p-6 space-y-4">
              <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-2xl bg-white p-2.5 overflow-hidden">
                {pedidoCriado.qrCodePixBase64 ? (
                  <img
                    src={`data:image/png;base64,${pedidoCriado.qrCodePixBase64}`}
                    alt="QR Code PIX Mercado Pago"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <QrCode className="h-32 w-32 text-[#1F2120]" />
                )}
              </div>
              <p className="text-xs text-[#F2D091]/80">
                Copie o código PIX abaixo e realize o pagamento no app do seu
                banco:
              </p>
              <div className="flex items-center gap-2 rounded-xl border border-[#F2D091]/15 bg-[#181A19] p-2.5">
                <input
                  type="text"
                  readOnly
                  value={pedidoCriado.codigoPix}
                  className="w-full bg-transparent text-[11px] text-[#F2F2F2]/80 outline-none"
                  id="app-checkout-page-campo-2"
                  name="app-checkout-page-campo-2"
                />
                <button
                  type="button"
                  onClick={handleCopiarPix}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#F2911B] px-3 py-2 text-xs font-extrabold text-[#1F2120] hover:bg-[#F2A71B] transition-colors cursor-pointer"
                >
                  {pixCopiado ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {pixCopiado ? "Copiado" : "Copiar"}
                </button>
              </div>
            </div>
          )}

          {pedidoCriado.metodoPagamento === "cartao_credito" && (
            <div className="rounded-2xl border border-[#F2D091]/20 bg-[#1F2120] p-5 text-xs text-[#F2D091]/85">
              Pagamento no cartão aprovado! Seu pedido já está confirmado e pode
              ser acompanhado pelo link acima
              {userId ? " ou na aba Meus Pedidos" : ""}.
            </div>
          )}

          {pedidoCriado.metodoPagamento === "boleto" && (
            <div className="rounded-2xl border border-[#F2D091]/20 bg-[#1F2120] p-6 space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F2A71B]/15 border border-[#F2A71B]/30">
                <FileText className="h-7 w-7 text-[#F2A71B]" />
              </div>
              <p className="text-xs text-[#F2D091]/85">
                Boleto registrado via Mercado Pago! Você pode abrir o PDF
                oficial ou copiar o código de barras para pagar no app do seu
                banco:
              </p>
              {pedidoCriado.boletoVencimento && (
                <p className="text-[11px] font-bold text-[#F2A71B]">
                  Vencimento:{" "}
                  {new Date(pedidoCriado.boletoVencimento).toLocaleDateString(
                    "pt-BR",
                  )}
                </p>
              )}
              {pedidoCriado.boletoUrl && (
                <a
                  href={pedidoCriado.boletoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F2911B] px-5 py-3 text-xs font-extrabold uppercase text-[#1F2120] hover:bg-[#F2A71B] transition-colors"
                >
                  <ExternalLink className="h-4 w-4" /> Abrir / Baixar PDF do
                  Boleto
                </a>
              )}
              {pedidoCriado.linhaDigitavelBoleto && (
                <div className="flex items-center gap-2 rounded-xl border border-[#F2D091]/15 bg-[#181A19] p-2.5">
                  <input
                    type="text"
                    readOnly
                    value={pedidoCriado.linhaDigitavelBoleto}
                    className="w-full bg-transparent text-[11px] font-mono text-[#F2F2F2]/90 outline-none"
                    id="app-checkout-page-campo-3"
                    name="app-checkout-page-campo-3"
                  />
                  <button
                    type="button"
                    onClick={handleCopiarBoleto}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#F2911B] px-3 py-2 text-xs font-extrabold text-[#1F2120] hover:bg-[#F2A71B] transition-colors cursor-pointer"
                  >
                    {boletoCopiado ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {boletoCopiado ? "Copiado" : "Copiar"}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            {urlPublicaPedido && (
              <Link
                href={urlPublicaPedido}
                className="flex-1 rounded-2xl bg-[#F2911B] py-3.5 text-xs font-extrabold uppercase tracking-wider text-[#1F2120] hover:bg-[#F2A71B] transition-all shadow-lg shadow-[#F2911B]/25"
              >
                Acompanhar Pedido Agora
              </Link>
            )}
            {userId ? (
              <Link
                href="/account/orders"
                className="flex-1 rounded-2xl border border-[#F2A71B]/40 bg-[#1F2120] py-3.5 text-xs font-extrabold uppercase tracking-wider text-[#F2A71B] hover:bg-[#23402F] transition-all"
              >
                <span className="inline-flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5" />
                  <span>Meus Pedidos</span>
                </span>
              </Link>
            ) : (
              <Link
                href="/auth/login"
                className="flex-1 rounded-2xl border border-[#F2A71B]/40 bg-[#1F2120] py-3.5 text-xs font-extrabold uppercase tracking-wider text-[#F2A71B] hover:bg-[#23402F] transition-all"
              >
                <span className="inline-flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Criar Conta</span>
                </span>
              </Link>
            )}
            <Link
              href="/catalog"
              className="flex-1 rounded-2xl border border-[#F2D091]/20 bg-[#1F2120] py-3.5 text-xs font-extrabold uppercase tracking-wider text-[#F2F2F2] hover:border-[#F2A71B] transition-all"
            >
              Continuar Comprando
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (itens.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <ShoppingBag className="mx-auto h-14 w-14 text-[#F2D091]/40 stroke-[1.5]" />
        <h1 className="text-xl font-extrabold text-[#F2F2F2]">
          Nenhum item no carrinho
        </h1>
        <p className="text-xs text-[#F2D091]/75">
          Adicione produtos ao carrinho antes de prosseguir para o pagamento.
        </p>
        <Link
          href="/catalog"
          className="inline-flex items-center gap-2 rounded-2xl bg-[#F2911B] px-6 py-3.5 text-xs font-extrabold uppercase text-[#1F2120] hover:bg-[#F2A71B] transition-all"
        >
          Ir para o Catálogo
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <Link
        href="/catalog"
        className="inline-flex items-center gap-2 text-xs font-semibold text-[#F2D091]/80 hover:text-[#F2F2F2] transition-colors"
      >
        <ArrowLeft className="h-4 w-4" /> Continuar Comprando
      </Link>

      <div>
        <h1 className="text-2xl font-black text-[#F2F2F2]">
          Finalizar Pedido & Pagamento
        </h1>
        <p className="text-xs text-[#F2D091]/80 mt-1">
          Compre rapidamente sem cadastro ou entre na sua conta para salvar
          histórico e endereços
        </p>
      </div>

      {/* Seletor de Fluxo: Visitante vs. Conta Cadastrada */}
      {userId ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-3.5 text-xs">
          <div className="flex items-center gap-2.5 text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>
              Conectado como <strong className="text-[#F2F2F2]">{email}</strong>{" "}
              • Este pedido ficará salvo no seu histórico em{" "}
              <Link
                href="/account/orders"
                className="underline text-[#F2A71B] font-bold"
              >
                Meus Pedidos
              </Link>
              .
            </span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-3xl border border-[#F2D091]/20 bg-[#23402F]/50 p-5">
          <div className="flex items-start gap-3 rounded-2xl border border-[#F2A71B] bg-[#F2A71B]/15 p-4">
            <Zap className="h-5 w-5 text-[#F2A71B] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-black uppercase tracking-wider text-[#F2A71B]">
                Compra Rápida (Sem Cadastro) • Ativo
              </p>
              <p className="text-[11px] leading-relaxed text-[#F2F2F2]/90">
                Preencha seus dados abaixo e conclua a compra direto, sem criar
                senha. Você receberá um link seguro para acompanhar seu pedido.
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#F2D091]/15 bg-[#1F2120] p-4">
            <div className="space-y-1">
              <p className="text-xs font-black uppercase tracking-wider text-[#F2F2F2]">
                Quer salvar histórico e endereços?
              </p>
              <p className="text-[11px] leading-relaxed text-[#F2D091]/75">
                Entre ou crie uma conta gratuita. Seu carrinho atual permanece
                intacto e você volta direto para esta tela.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/auth/login?redirectTo=/checkout"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2911B] px-4 py-2 text-xs font-extrabold text-[#1F2120] hover:bg-[#F2A71B] transition-colors"
              >
                <LogIn className="h-3.5 w-3.5" /> Entrar ou Criar Conta
              </Link>
            </div>
          </div>
        </div>
      )}

      {erro && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      <form
        onSubmit={handleFinalizarPedido}
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-3xl border border-[#F2D091]/15 bg-[#23402F]/60 p-6 space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-[#F2A71B]">
              <UserIcon className="h-4 w-4" /> 1. Dados do Comprador
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1">
                <label
                  className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                  htmlFor="app-checkout-page-campo-5"
                >
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={nomeCompleto}
                  onChange={(e) => setNomeCompleto(e.target.value)}
                  placeholder="Seu nome completo"
                  className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                  id="app-checkout-page-campo-1"
                  name="app-checkout-page-campo-1"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label
                  className="text-[11px] font-bold uppercase text-[#F2D091]/80 flex items-center gap-1.5"
                  htmlFor="app-checkout-page-campo-6"
                >
                  <Mail className="h-3 w-3 text-[#F2A71B]" /> E-mail para
                  Comprovante & Rastreio *
                </label>
                <input
                  type="email"
                  required
                  readOnly={Boolean(userId)}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seuemail@exemplo.com"
                  className={`w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B] ${
                    userId ? "opacity-75 cursor-not-allowed" : ""
                  }`}
                  id="app-checkout-page-campo-2"
                  name="app-checkout-page-campo-2"
                />
              </div>

              <div className="space-y-1">
                <label
                  className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                  htmlFor="app-checkout-page-campo-7"
                >
                  CPF (Validação +18) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={14}
                  value={cpf}
                  onChange={(e) => handleCpfChange(e.target.value)}
                  placeholder="000.000.000-00"
                  className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                  id="app-checkout-page-campo-3"
                  name="app-checkout-page-campo-3"
                />
                {validandoCpf && (
                  <p className="text-[10px] text-[#F2A71B] flex items-center gap-1 pt-0.5">
                    <Loader2 className="h-3 w-3 animate-spin" /> Verificando
                    CPF...
                  </p>
                )}
                {!validandoCpf && cpfStatus && (
                  <p
                    className={`text-[10px] font-semibold flex items-center gap-1 pt-0.5 ${
                      cpfStatus.valido ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {cpfStatus.valido ? (
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                    ) : (
                      <AlertCircle className="h-3 w-3 shrink-0" />
                    )}
                    <span>{cpfStatus.mensagem}</span>
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label
                  className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                  htmlFor="app-checkout-page-campo-8"
                >
                  Telefone / WhatsApp *
                </label>
                <input
                  type="text"
                  required
                  maxLength={15}
                  value={telefone}
                  onChange={(e) =>
                    setTelefone(formatarTelefone(e.target.value))
                  }
                  placeholder="(31) 99999-9999"
                  className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                  id="app-checkout-page-campo-4"
                  name="app-checkout-page-campo-4"
                />
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-[#F2D091]/15 bg-[#23402F]/60 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-[#F2A71B]">
                <MapPin className="h-4 w-4" /> 2. Entrega ou Retirada na Loja
              </h2>
              {isRetiradaLoja && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-0.5 text-[10px] font-extrabold uppercase text-emerald-300">
                  Endereço opcional para retirada
                </span>
              )}
            </div>

            <ShippingThresholdBar
              subtotal={subtotal}
              minApp={10}
              minCorreios={100}
            />

            <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
              <div className="sm:col-span-2 space-y-1">
                <label
                  className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                  htmlFor="app-checkout-page-campo-9"
                >
                  CEP * {buscandoFrete && "(Cotando...)"}
                </label>
                <input
                  type="text"
                  required={!isRetiradaLoja}
                  maxLength={9}
                  value={cep}
                  onChange={(e) => handleCepChange(e.target.value)}
                  placeholder="00000-000"
                  className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                  id="app-checkout-page-campo-5"
                  name="app-checkout-page-campo-5"
                />
              </div>

              <div className="sm:col-span-4 space-y-1">
                <label
                  className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                  htmlFor="app-checkout-page-campo-10"
                >
                  Logradouro / Rua *
                </label>
                <input
                  type="text"
                  required={!isRetiradaLoja}
                  value={logradouro}
                  onChange={(e) => setLogradouro(e.target.value)}
                  placeholder="Rua, Avenida..."
                  className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                  id="app-checkout-page-campo-6"
                  name="app-checkout-page-campo-6"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label
                  className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                  htmlFor="app-checkout-page-campo-11"
                >
                  Número *
                </label>
                <input
                  type="text"
                  required={!isRetiradaLoja}
                  value={numero}
                  onChange={(e) => setNumero(e.target.value)}
                  placeholder="123"
                  className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                  id="app-checkout-page-campo-7"
                  name="app-checkout-page-campo-7"
                />
              </div>

              <div className="sm:col-span-4 space-y-1">
                <label
                  className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                  htmlFor="app-checkout-page-campo-12"
                >
                  Complemento
                </label>
                <input
                  type="text"
                  value={complemento}
                  onChange={(e) => setComplemento(e.target.value)}
                  placeholder="Apto, Bloco, Referência..."
                  className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                  id="app-checkout-page-campo-8"
                  name="app-checkout-page-campo-8"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label
                  className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                  htmlFor="app-checkout-page-campo-14"
                >
                  Bairro *
                </label>
                <input
                  type="text"
                  required={!isRetiradaLoja}
                  value={bairro}
                  onChange={(e) => setBairro(e.target.value)}
                  placeholder="Bairro"
                  className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                  id="app-checkout-page-campo-9"
                  name="app-checkout-page-campo-9"
                />
              </div>

              <div className="sm:col-span-3 space-y-1">
                <label
                  className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                  htmlFor="app-checkout-page-campo-15"
                >
                  Cidade *
                </label>
                <input
                  type="text"
                  required={!isRetiradaLoja}
                  value={cidade}
                  onChange={(e) => setCidade(e.target.value)}
                  placeholder="Cidade"
                  className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                  id="app-checkout-page-campo-10"
                  name="app-checkout-page-campo-10"
                />
              </div>

              <div className="sm:col-span-1 space-y-1">
                <label
                  className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                  htmlFor="app-checkout-page-campo-15"
                >
                  UF *
                </label>
                <input
                  type="text"
                  required={!isRetiradaLoja}
                  maxLength={2}
                  value={estado}
                  onChange={(e) => setEstado(e.target.value.toUpperCase())}
                  placeholder="MG"
                  className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] uppercase outline-none focus:border-[#F2A71B]"
                  id="app-checkout-page-campo-11"
                  name="app-checkout-page-campo-11"
                />
              </div>
            </div>

            {buscandoFrete && (
              <div className="flex items-center gap-2 rounded-2xl border border-[#F2D091]/15 bg-[#1F2120] p-4 text-xs text-[#F2D091]/80">
                <Loader2 className="h-4 w-4 animate-spin text-[#F2A71B]" />
                <span>
                  Consultando entregas via Uber Entregas e 99 Entrega...
                </span>
              </div>
            )}

            {!buscandoFrete && avisoFrete && (
              <div className="flex items-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-[11px] text-amber-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{avisoFrete}</span>
              </div>
            )}

            {!buscandoFrete && opcoesEntrega.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-[#F2D091]/15">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F2D091]/90 flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-[#F2A71B]" /> Selecione a
                  Modalidade de Recebimento
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {opcoesEntrega.map((opcao) => {
                    const ativa = entregaSelecionada === opcao.id;
                    return (
                      <button
                        key={opcao.id}
                        type="button"
                        onClick={() => setEntregaSelecionada(opcao.id)}
                        className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                          ativa
                            ? "border-[#F2A71B] bg-[#F2A71B]/15 shadow-md shadow-[#F2A71B]/10"
                            : "border-[#F2D091]/15 bg-[#1F2120] hover:border-[#F2D091]/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-black ${
                              ativa ? "text-[#F2A71B]" : "text-[#F2F2F2]"
                            }`}
                          >
                            {opcao.provedor === "uber" && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-black text-white border border-white/20">
                                Uber
                              </span>
                            )}
                            {opcao.provedor === "99" && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-[#FFCC00] text-black">
                                99
                              </span>
                            )}
                            {opcao.provedor === "correios" && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-sky-500/20 text-sky-300 border border-sky-500/40">
                                Correios
                              </span>
                            )}
                            {opcao.provedor === "loja" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                <Store className="h-3 w-3" /> Loja
                              </span>
                            )}
                            {opcao.nome}
                          </span>

                          <span className="text-xs font-black text-emerald-400">
                            {opcao.valor === 0
                              ? "Grátis"
                              : `R$ ${opcao.valor.toFixed(2)}`}
                          </span>
                        </div>

                        <p className="text-[11px] text-[#F2D091]/75 mt-2">
                          {opcao.descricao}
                        </p>

                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#F2F2F2]/90 mt-2">
                          <Clock className="h-3.5 w-3.5 text-[#F2A71B]" />
                          <span>Previsão: {opcao.prazo}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {isRetiradaLoja && (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
                    <Store className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-extrabold text-emerald-300">
                        Retirada Grátis no Balcão — Tabacaria Sonho Lúcido
                      </p>
                      <p className="text-[11px] text-[#F2F2F2]/90">
                        R. do Rosário, 581 - Angola, Betim - MG, 32604-165
                      </p>
                      <p className="text-[11px] text-[#F2D091]/80">
                        Apresente o número do pedido ou documento com foto (+18)
                        na retirada.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-[#F2D091]/15 bg-[#23402F]/60 p-6 space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-[#F2A71B]">
              <CreditCard className="h-4 w-4" /> 3. Forma de Pagamento
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setMetodoPagamento("pix")}
                className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-xs font-extrabold transition-all cursor-pointer ${
                  metodoPagamento === "pix"
                    ? "border-[#F2A71B] bg-[#F2A71B]/15 text-[#F2A71B]"
                    : "border-[#F2D091]/15 bg-[#1F2120] text-[#F2F2F2]/80 hover:border-[#F2D091]/40"
                }`}
              >
                <QrCode className="h-6 w-6" />
                <span>PIX Instantâneo</span>
              </button>

              <button
                type="button"
                onClick={() => setMetodoPagamento("cartao_credito")}
                className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-xs font-extrabold transition-all cursor-pointer ${
                  metodoPagamento === "cartao_credito"
                    ? "border-[#F2A71B] bg-[#F2A71B]/15 text-[#F2A71B]"
                    : "border-[#F2D091]/15 bg-[#1F2120] text-[#F2F2F2]/80 hover:border-[#F2D091]/40"
                }`}
              >
                <CreditCard className="h-6 w-6" />
                <span>Cartão de Crédito</span>
              </button>

              <button
                type="button"
                onClick={() => setMetodoPagamento("boleto")}
                className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-xs font-extrabold transition-all cursor-pointer ${
                  metodoPagamento === "boleto"
                    ? "border-[#F2A71B] bg-[#F2A71B]/15 text-[#F2A71B]"
                    : "border-[#F2D091]/15 bg-[#1F2120] text-[#F2F2F2]/80 hover:border-[#F2D091]/40"
                }`}
              >
                <FileText className="h-6 w-6" />
                <span>Boleto Bancário</span>
              </button>
            </div>

            {metodoPagamento === "cartao_credito" && (
              <div className="space-y-3 pt-2 border-t border-[#F2D091]/15">
                {userId && cartaoSalvo && (
                  <div className="rounded-2xl border border-[#F2A71B]/30 bg-[#1F2120] p-3.5 space-y-1">
                    <p className="text-xs font-black text-[#F2F2F2]">
                      Cartão preferido salvo: {cartaoSalvo.bandeira} ••••{" "}
                      {cartaoSalvo.ultimos_digitos}
                    </p>
                    <p className="text-[11px] text-[#F2D091]/80">
                      Titular e validade preenchidos automaticamente. Por
                      segurança do Mercado Pago, confirme o número completo e o
                      CVV abaixo.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-4 space-y-1">
                    <label
                      className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                      htmlFor="app-checkout-page-campo-16"
                    >
                      Número do Cartão *
                    </label>
                    <input
                      type="text"
                      maxLength={19}
                      value={numeroCartao}
                      onChange={(e) =>
                        setNumeroCartao(
                          e.target.value
                            .replace(/\D/g, "")
                            .slice(0, 16)
                            .replace(/(\d{4})(?=\d)/g, "$1 "),
                        )
                      }
                      placeholder="0000 0000 0000 0000"
                      className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                      id="app-checkout-page-campo-12"
                      name="app-checkout-page-campo-12"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label
                      className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                      htmlFor="app-checkout-page-campo-18"
                    >
                      Nome no Cartão *
                    </label>
                    <input
                      type="text"
                      value={nomeCartao}
                      onChange={(e) =>
                        setNomeCartao(e.target.value.toUpperCase())
                      }
                      placeholder="COMO IMPRESSO NO CARTÃO"
                      className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                      id="app-checkout-page-campo-13"
                      name="app-checkout-page-campo-13"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                      htmlFor="app-checkout-page-campo-19"
                    >
                      Validade *
                    </label>
                    <input
                      type="text"
                      maxLength={5}
                      value={validadeCartao}
                      onChange={(e) =>
                        setValidadeCartao(
                          e.target.value
                            .replace(/\D/g, "")
                            .slice(0, 4)
                            .replace(/(\d{2})(\d)/, "$1/$2"),
                        )
                      }
                      placeholder="MM/AA"
                      className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                      id="app-checkout-page-campo-14"
                      name="app-checkout-page-campo-14"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                      htmlFor="app-checkout-page-campo-20"
                    >
                      CVV *
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={cvvCartao}
                      onChange={(e) =>
                        setCvvCartao(
                          e.target.value.replace(/\D/g, "").slice(0, 4),
                        )
                      }
                      placeholder="123"
                      className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                      id="app-checkout-page-campo-15"
                      name="app-checkout-page-campo-15"
                    />
                  </div>
                  <div className="sm:col-span-4 space-y-1">
                    <label
                      className="text-[11px] font-bold uppercase text-[#F2D091]/80"
                      htmlFor="app-checkout-page-campo-20"
                    >
                      Parcelamento
                    </label>
                    <select
                      value={parcelasCartao}
                      onChange={(e) => setParcelasCartao(e.target.value)}
                      className="w-full rounded-xl border border-[#F2D091]/15 bg-[#1F2120] px-3.5 py-2.5 text-xs text-[#F2F2F2] outline-none focus:border-[#F2A71B]"
                      id="app-checkout-page-campo-16"
                      name="app-checkout-page-campo-16"
                    >
                      <option value="1">
                        1x de R$ {valorTotal.toFixed(2)} sem juros
                      </option>
                      <option value="2">
                        2x de R$ {(valorTotal / 2).toFixed(2)} sem juros
                      </option>
                      <option value="3">
                        3x de R$ {(valorTotal / 3).toFixed(2)} sem juros
                      </option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-3xl border border-[#F2D091]/20 bg-[#1F2120] p-6 space-y-5 shadow-xl">
            <h2 className="text-sm font-black uppercase tracking-wider text-[#F2F2F2]">
              Resumo do Pedido
            </h2>

            <div className="max-h-64 overflow-y-auto space-y-3 pr-1">
              {itens.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#F2D091]/10 bg-[#23402F]/40 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.imagemUrl ? (
                      <img
                        src={item.imagemUrl}
                        alt={item.nome}
                        className="h-11 w-11 rounded-xl object-cover shrink-0 border border-[#F2D091]/15"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#181A19] border border-[#F2D091]/15">
                        <ShoppingBag className="h-4 w-4 text-[#F2D091]/40" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#F2F2F2] truncate">
                        {item.nome}
                      </p>
                      <p className="text-[11px] text-[#F2D091]/70">
                        {item.quantidade}x R${" "}
                        {(Number(item.preco) || 0).toFixed(2)}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-[#F2A71B] shrink-0">
                    R${" "}
                    {(
                      (Number(item.preco) || 0) * (Number(item.quantidade) || 1)
                    ).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-[#F2D091]/15 pt-4 text-xs">
              <div className="flex justify-between text-[#F2D091]/80">
                <span>Subtotal</span>
                <span>R$ {subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#F2D091]/80">
                <span className="flex items-center gap-1.5">
                  <Truck className="h-3.5 w-3.5 text-[#F2A71B]" />
                  {opcaoEntregaAtual
                    ? `Frete (${opcaoEntregaAtual.nome})`
                    : "Frete"}
                </span>
                <span
                  className={
                    opcaoEntregaAtual && valorFrete === 0
                      ? "text-emerald-400 font-bold"
                      : ""
                  }
                >
                  {!opcaoEntregaAtual
                    ? "Informe o CEP"
                    : valorFrete === 0
                      ? "Grátis"
                      : `R$ ${valorFrete.toFixed(2)}`}
                </span>
              </div>
              <div className="flex justify-between text-base font-black text-[#F2F2F2] pt-2 border-t border-[#F2D091]/15">
                <span>Total</span>
                <span className="text-[#F2A71B]">
                  R$ {valorTotal.toFixed(2)}
                </span>
              </div>
            </div>

            {userId ? (
              <label className="flex items-start gap-2.5 rounded-2xl border border-[#F2D091]/15 bg-[#23402F]/30 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={salvarPreferenciasConta}
                  onChange={(e) => setSalvarPreferenciasConta(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#F2911B]"
                  id="app-checkout-page-campo-17"
                  name="app-checkout-page-campo-17"
                />
                <span className="text-[11px] leading-relaxed text-[#F2D091]/80">
                  Salvar meus dados, endereço e forma de pagamento na minha
                  conta para próximas compras.
                </span>
              </label>
            ) : (
              <div className="rounded-2xl border border-[#F2D091]/15 bg-[#23402F]/30 p-3 text-[11px] leading-relaxed text-[#F2D091]/80">
                Finalizando como{" "}
                <strong className="text-[#F2F2F2]">visitante</strong>. Após
                confirmar, receberá um link exclusivo para acompanhar a entrega.
              </div>
            )}

            <label className="flex items-start gap-2.5 rounded-2xl border border-[#F2D091]/15 bg-[#23402F]/40 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={aceiteMaioridade}
                onChange={(e) => setAceiteMaioridade(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#F2911B]"
                id="app-checkout-page-campo-18"
                name="app-checkout-page-campo-18"
              />
              <span className="text-[11px] leading-relaxed text-[#F2D091]/85">
                Declaro ter <strong>18 anos ou mais</strong> e concordo com os
                termos de compra e verificação na entrega.
              </span>
            </label>

            <button
              type="submit"
              disabled={processandoPedido}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F2911B] py-4 text-xs font-extrabold uppercase tracking-wider text-[#1F2120] hover:bg-[#F2A71B] disabled:opacity-50 transition-all shadow-lg shadow-[#F2911B]/25 cursor-pointer"
            >
              {processandoPedido ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Gerando
                  Pagamento...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" /> Confirmar & Ir para
                  Pagamento
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
