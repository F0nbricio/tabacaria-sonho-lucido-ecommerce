// Sintetizador de campainha via Web Audio API (zero dependência de arquivos .mp3)

type AudioContextConstructor = typeof AudioContext;

let audioCtxInstancia: AudioContext | null = null;

function obterAudioContextClass(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { webkitAudioContext?: AudioContextConstructor };
  return window.AudioContext || win.webkitAudioContext || null;
}

function obterOuCriarContexto(): AudioContext | null {
  const AudioCtx = obterAudioContextClass();
  if (!AudioCtx) return null;

  if (!audioCtxInstancia) {
    audioCtxInstancia = new AudioCtx();
  }

  return audioCtxInstancia;
}

export async function desbloquearAudioCampainha(): Promise<boolean> {
  const ctx = obterOuCriarContexto();
  if (!ctx) return false;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }

  return ctx.state === 'running';
}

export function verificarAudioDesbloqueado(): boolean {
  if (!audioCtxInstancia) return false;
  return audioCtxInstancia.state === 'running';
}

function tocarNotaSino(
  ctx: AudioContext,
  frequencia: number,
  inicioSegundos: number,
  duracaoSegundos: number,
  volumePico: number,
  tipoOnda: OscillatorType = 'sine'
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = tipoOnda;
  osc.frequency.setValueAtTime(frequencia, inicioSegundos);

  gain.gain.setValueAtTime(0.0001, inicioSegundos);
  gain.gain.exponentialRampToValueAtTime(volumePico, inicioSegundos + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, inicioSegundos + duracaoSegundos);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(inicioSegundos);
  osc.stop(inicioSegundos + duracaoSegundos + 0.02);
}

/**
 * Toque suave único: disparado quando entra um novo pedido aguardando pagamento (PIX/Boleto).
 */
export async function tocarCampainhaNovoPedido(): Promise<boolean> {
  const liberado = await desbloquearAudioCampainha();
  const ctx = obterOuCriarContexto();
  if (!ctx || !liberado) return false;

  const agora = ctx.currentTime + 0.02;
  // Acorde suave em Lá Maior (A4 + E5)
  tocarNotaSino(ctx, 440, agora, 0.55, 0.14, 'sine');
  tocarNotaSino(ctx, 659.25, agora + 0.06, 0.65, 0.11, 'triangle');

  return true;
}

/**
 * Toque duplo de caixa/campainha ("ding-ding!"):
 * Disparado quando um pagamento é confirmado (pago/confirmado) e nos lembretes de 45s.
 */
export async function tocarCampainhaPagamentoConfirmado(): Promise<boolean> {
  const liberado = await desbloquearAudioCampainha();
  const ctx = obterOuCriarContexto();
  if (!ctx || !liberado) return false;

  const t0 = ctx.currentTime + 0.02;

  // Primeiro "Ding" (Dó6 + Sol6 harmônico)
  tocarNotaSino(ctx, 1046.5, t0, 0.45, 0.24, 'sine');
  tocarNotaSino(ctx, 1567.98, t0, 0.35, 0.12, 'triangle');

  // Segundo "Ding" mais agudo e brilhante (Mi6 + Si6 harmônico)
  const t1 = t0 + 0.22;
  tocarNotaSino(ctx, 1318.51, t1, 0.65, 0.28, 'sine');
  tocarNotaSino(ctx, 1975.53, t1, 0.5, 0.14, 'triangle');

  return true;
}
