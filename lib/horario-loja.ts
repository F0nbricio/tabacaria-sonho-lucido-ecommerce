export interface GradeFuncionamentoItem {
  diaSemana: number
  label: string
  abreMin: number
  fechaMin: number
  descricao: string
}

// Grade oficial de funcionamento (0 = Dom, 1 = Seg, ..., 6 = Sáb)
export const GRADE_FUNCIONAMENTO_LOJA: GradeFuncionamentoItem[] = [
  { diaSemana: 0, label: 'Domingo', abreMin: 12 * 60, fechaMin: 23 * 60, descricao: '12:00 às 23:00' },
  { diaSemana: 1, label: 'Segunda-feira', abreMin: 13 * 60, fechaMin: 19 * 60, descricao: '13:00 às 19:00' },
  { diaSemana: 2, label: 'Terça-feira', abreMin: 14 * 60, fechaMin: 23 * 60, descricao: '14:00 às 23:00' },
  { diaSemana: 3, label: 'Quarta-feira', abreMin: 14 * 60, fechaMin: 23 * 60, descricao: '14:00 às 23:00' },
  { diaSemana: 4, label: 'Quinta-feira', abreMin: 9 * 60, fechaMin: 23 * 60, descricao: '09:00 às 23:00' },
  { diaSemana: 5, label: 'Sexta-feira', abreMin: 9 * 60, fechaMin: 23 * 60, descricao: '09:00 às 23:00' },
  { diaSemana: 6, label: 'Sábado', abreMin: 9 * 60, fechaMin: 23 * 60, descricao: '09:00 às 23:00' },
]

function formatarMinutosHora(totalMin: number): string {
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0')
}

export function verificarExpedienteLoja(agora: Date = new Date()): {
  aberto: boolean
  foraDoExpediente: boolean
  mensagem: string
} {
  try {
    const partes = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(agora)

    const mapaWeekday: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    }

    const weekdayStr = partes.find((p) => p.type === 'weekday')?.value || 'Mon'
    const hourStr = partes.find((p) => p.type === 'hour')?.value || '14'
    const minuteStr = partes.find((p) => p.type === 'minute')?.value || '00'

    const diaAtual = mapaWeekday[weekdayStr] ?? 1
    const horaAtual = Number(hourStr) === 24 ? 0 : Number(hourStr)
    const minAtual = horaAtual * 60 + Number(minuteStr)

    const configHoje = GRADE_FUNCIONAMENTO_LOJA[diaAtual]

    if (configHoje && minAtual >= configHoje.abreMin && minAtual < configHoje.fechaMin) {
      return {
        aberto: true,
        foraDoExpediente: false,
        mensagem: 'Loja aberta agora (' + configHoje.descricao + ').',
      }
    }

    // Antes do horário de abertura de hoje
    if (configHoje && minAtual < configHoje.abreMin) {
      return {
        aberto: false,
        foraDoExpediente: true,
        mensagem:
          'Loja fechada no momento (expediente de hoje: ' +
          configHoje.descricao +
          '). As compras online estarão liberadas hoje a partir das ' +
          formatarMinutosHora(configHoje.abreMin) +
          '.',
      }
    }

    // Após o encerramento do expediente: aponta para a abertura do dia seguinte
    const idxAmanha = (diaAtual + 1) % 7
    const configAmanha = GRADE_FUNCIONAMENTO_LOJA[idxAmanha]

    return {
      aberto: false,
      foraDoExpediente: true,
      mensagem:
        'Expediente encerrado por hoje (funcionamento de ' +
        configHoje.label +
        ': ' +
        configHoje.descricao +
        '). As compras estarão disponíveis amanhã (' +
        configAmanha.label +
        ') a partir das ' +
        formatarMinutosHora(configAmanha.abreMin) +
        '.',
    }
  } catch {
    return {
      aberto: true,
      foraDoExpediente: false,
      mensagem: '',
    }
  }
}
