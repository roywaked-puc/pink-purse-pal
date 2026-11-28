import type { Appointment } from '@/types';
import { dinheiroPermuta, type LinhaPermuta } from './permutaExtrato';

/** Quitação da conta corrente de permuta: derivada, nunca gravada. Positivo = a cliente deve à profissional. */
export type EstadoQuitacao = 'em_aberto' | 'parcial' | 'quitada' | 'paga_em_dinheiro';
export interface LinhaQuitacao { id: string; origem: 'atendimento' | 'lancamento'; tipo: string; data: string; createdAt?: string | null; valor: number; descricao?: string | null }
export interface ItemQuitadoPor { id: string; tipo: string; data: string; valor: number }
export interface ResultadoQuitacao { valorTotal: number; valorQuitado: number; valorEmAberto: number; estado: EstadoQuitacao; quitadaEm: string | null; quitadoPor: ItemQuitadoPor[] }
export interface ParQuitacao { creditoId: string; debitoId: string; valorCentavos: number }

const centavos = (v: number) => Math.round(v * 100);
const tempo = (d: string | Date) => new Date(d).getTime();
function ordenar(linhas: LinhaQuitacao[]) {
  return [...linhas].sort((a, b) => tempo(a.data) - tempo(b.data)
    || (a.createdAt ? tempo(a.createdAt) : 0) - (b.createdAt ? tempo(b.createdAt) : 0)
    || a.id.localeCompare(b.id));
}

export function calcularQuitacao(linhas: LinhaQuitacao[]) {
  const ordenadas = ordenar(linhas);
  const resultados = new Map<string, ResultadoQuitacao>();
  const pares: ParQuitacao[] = [];
  const ultimoPar = new Map<string, string>();
  const creditos: { l: LinhaQuitacao; resto: number }[] = [];
  const debitos: { l: LinhaQuitacao; resto: number }[] = [];
  let saldoCentavos = 0;
  for (const l of ordenadas) {
    const c = centavos(l.valor);
    saldoCentavos += c;
    resultados.set(l.id, { valorTotal: Math.abs(c) / 100, valorQuitado: 0, valorEmAberto: Math.abs(c) / 100, estado: 'em_aberto', quitadaEm: null, quitadoPor: [] });
    if (c === 0) { if (l.origem === 'atendimento') resultados.get(l.id)!.estado = 'paga_em_dinheiro'; continue; }
    (c > 0 ? creditos : debitos).push({ l, resto: Math.abs(c) });
  }
  let i = 0, j = 0;
  while (i < creditos.length && j < debitos.length) {
    const cr = creditos[i], db = debitos[j];
    const v = Math.min(cr.resto, db.resto);
    pares.push({ creditoId: cr.l.id, debitoId: db.l.id, valorCentavos: v });
    cr.resto -= v; db.resto -= v;
    for (const [lado, oposto] of [[cr, db], [db, cr]] as const) {
      const r = resultados.get(lado.l.id)!;
      r.quitadoPor.push({ id: oposto.l.id, tipo: oposto.l.tipo, data: oposto.l.data, valor: v / 100 });
      ultimoPar.set(lado.l.id, oposto.l.data);
    }
    if (!cr.resto) i++;
    if (!db.resto) j++;
  }
  for (const { l, resto } of [...creditos, ...debitos]) {
    const r = resultados.get(l.id)!;
    const total = Math.abs(centavos(l.valor));
    r.valorEmAberto = resto / 100;
    r.valorQuitado = (total - resto) / 100;
    r.estado = resto === 0 ? 'quitada' : resto < total ? 'parcial' : 'em_aberto';
    if (resto === 0) { const d = ultimoPar.get(l.id)!; r.quitadaEm = tempo(d) < tempo(l.data) ? l.data : d; }
  }
  return { resultados, pares, saldo: saldoCentavos / 100 };
}

export interface MudancaQuitacao { linha: LinhaQuitacao; antes: ResultadoQuitacao; depois: ResultadoQuitacao; aplicado: number }
export function textoMudancaQuitacao(mudanca: Pick<MudancaQuitacao, 'aplicado' | 'depois'>) {
  return mudanca.depois.estado === 'quitada'
    ? `fecha ${dinheiroPermuta(mudanca.aplicado)}`
    : `abate ${dinheiroPermuta(mudanca.aplicado)} · restam ${dinheiroPermuta(mudanca.depois.valorEmAberto)}`;
}
/** Simula um lançamento novo (ou substitui um existente) e devolve só as linhas que mudaram. */
export function simularQuitacao(linhas: LinhaQuitacao[], novoLancamento: LinhaQuitacao, idSubstituido?: string | null) {
  const antes = calcularQuitacao(linhas).resultados;
  const novas = [...linhas.filter(l => l.id !== idSubstituido), novoLancamento];
  const depois = calcularQuitacao(novas);
  const mudancas: MudancaQuitacao[] = [];
  for (const l of ordenar(novas)) {
    if (l.id === novoLancamento.id) continue;
    const a = antes.get(l.id), d = depois.resultados.get(l.id)!;
    if (!a || a.estado === d.estado && a.valorQuitado === d.valorQuitado) continue;
    mudancas.push({ linha: l, antes: a, depois: d, aplicado: Math.round((d.valorQuitado - a.valorQuitado) * 100) / 100 });
  }
  return { mudancas, saldo: depois.saldo };
}

export function linhaDoExtrato(l: LinhaPermuta): LinhaQuitacao {
  return { id: l.permuta_lancamento_id ?? l.appointment_id ?? `${l.tipo}-${l.date}`, origem: l.appointment_id ? 'atendimento' : 'lancamento', tipo: l.tipo, data: l.date, valor: l.valor, descricao: l.descricao };
}

export interface TransacaoAntigaPermuta { id: string; data: string; descricao?: string | null; appointmentId?: string | null; valor: number }
export interface SaldoInicialParaQuebra { id: string; contaLegadaId?: string | null }
export interface AtendimentoAntigoReferencia { data: string; descricao: string }
export interface QuebraSaldoAnterior { saldoInicialId: string; contaLegadaId: string; quantidadeAtendimentos: number; diferenca: number; itens: LinhaQuitacao[] }

/** Substitui o saldo inicial somente no cálculo visual; o lançamento original continua intacto no extrato. */
export function montarQuitacaoComSaldoAnterior(
  extrato: LinhaPermuta[],
  saldosIniciais: SaldoInicialParaQuebra[],
  transacoesPorConta: Record<string, TransacaoAntigaPermuta[]>,
  atendimentos: Record<string, AtendimentoAntigoReferencia> = {},
) {
  const saldos = new Map(saldosIniciais.map(s => [s.id, s]));
  const quebras: QuebraSaldoAnterior[] = [];
  const linhas: LinhaQuitacao[] = [];
  for (const linha of extrato) {
    const saldoId = linha.permuta_lancamento_id ?? '';
    const saldo = saldos.get(saldoId);
    if (linha.tipo !== 'saldo_inicial' || !saldo?.contaLegadaId) {
      linhas.push(linhaDoExtrato(linha));
      continue;
    }
    const transacoes = transacoesPorConta[saldo.contaLegadaId] ?? [];
    const grupos = new Map<string, TransacaoAntigaPermuta[]>();
    const avulsas: TransacaoAntigaPermuta[] = [];
    for (const t of transacoes) {
      if (t.valor > 0 && t.appointmentId) grupos.set(t.appointmentId, [...(grupos.get(t.appointmentId) ?? []), t]);
      else avulsas.push(t);
    }
    const itens: LinhaQuitacao[] = [];
    for (const [appointmentId, entradas] of grupos) {
      const referencia = atendimentos[appointmentId];
      itens.push({
        id: appointmentId,
        origem: 'atendimento',
        tipo: 'atendimento',
        data: referencia?.data ?? entradas.map(t => t.data).sort()[0],
        valor: entradas.reduce((s, t) => s + centavos(t.valor), 0) / 100,
        descricao: referencia?.descricao ?? 'Atendimento',
      });
    }
    for (const t of avulsas) {
      const entrada = t.valor > 0;
      const nome = entrada ? 'Entrada antiga' : 'Saída antiga';
      itens.push({ id: `${entrada ? 'entrada' : 'saida'}-antiga-${t.id}`, origem: 'lancamento', tipo: entrada ? 'entrada_antiga' : 'saida_antiga', data: t.data, valor: t.valor, descricao: t.descricao ? `${nome} · ${t.descricao}` : nome });
    }
    const liquido = transacoes.reduce((s, t) => s + centavos(t.valor), 0);
    const diferenca = (centavos(linha.valor) - liquido) / 100;
    if (diferenca !== 0) itens.push({ id: `diferenca-saldo-anterior-${saldoId}`, origem: 'lancamento', tipo: 'diferenca_saldo_anterior', data: linha.date, valor: diferenca, descricao: 'Diferença do saldo anterior' });
    quebras.push({ saldoInicialId: saldoId, contaLegadaId: saldo.contaLegadaId, quantidadeAtendimentos: grupos.size, diferenca, itens });
    linhas.push(...itens);
  }
  return { linhas, quebras };
}

/** Progresso agregado da linha original de saldo inicial, sem contá-la duas vezes. */
export function resumoSaldoAnteriorQuebrado(quebra: QuebraSaldoAnterior, valorSaldo: number, resultados: Map<string, ResultadoQuitacao>): ResultadoQuitacao {
  let abertoCentavos = 0;
  let quitadaEm: string | null = null;
  for (const item of quebra.itens) {
    const r = resultados.get(item.id);
    if (!r) continue;
    abertoCentavos += Math.sign(item.valor) * centavos(r.valorEmAberto);
    if (r.quitadaEm && (!quitadaEm || tempo(r.quitadaEm) > tempo(quitadaEm))) quitadaEm = r.quitadaEm;
  }
  const valorTotal = Math.abs(valorSaldo);
  const valorEmAberto = Math.min(valorTotal, Math.abs(abertoCentavos) / 100);
  const valorQuitado = Math.max(0, valorTotal - valorEmAberto);
  return { valorTotal, valorQuitado, valorEmAberto, estado: valorEmAberto === 0 ? 'quitada' : valorQuitado > 0 ? 'parcial' : 'em_aberto', quitadaEm: valorEmAberto === 0 ? quitadaEm : null, quitadoPor: [] };
}

export type EstadoPermutaAtendimento = EstadoQuitacao | 'agendada';
export interface SituacaoPermutaAtendimento { estado: EstadoPermutaAtendimento; total: number; aberto: number; quitadaEm: string | null; quitadoPor: ItemQuitadoPor[] }
/** Estado exibido de um atendimento em permuta após o corte ou presente na quebra antiga; null = usar a exibição de sempre. */
export function situacaoPermutaAtendimento(a: Pick<Appointment, 'id' | 'isPermuta' | 'date' | 'amount' | 'paidAmount' | 'confirmationStatus'>, corte: string | null | undefined, resultados: Map<string, ResultadoQuitacao>): SituacaoPermutaAtendimento | null {
  if (!corte || !a.isPermuta || a.confirmationStatus === 'cancelado') return null;
  const r = resultados.get(a.id);
  if (r) return { estado: r.estado, total: r.valorTotal, aberto: r.valorEmAberto, quitadaEm: r.quitadaEm, quitadoPor: r.quitadoPor };
  if (tempo(a.date) < tempo(corte)) return null;
  const emPermuta = Math.max(0, a.amount - (a.paidAmount || 0));
  if (a.confirmationStatus !== 'atendido') return { estado: 'agendada', total: emPermuta, aberto: emPermuta, quitadaEm: null, quitadoPor: [] };
  if (a.amount > 0 && emPermuta === 0) return { estado: 'paga_em_dinheiro', total: 0, aberto: 0, quitadaEm: null, quitadoPor: [] };
  return null;
}
