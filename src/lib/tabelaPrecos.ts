import type { Service } from '@/types';
import { getFaixasDoServico, type FaixaCalculada } from './serviceFaixas';

const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const intervalo = (f: { de: number; ate: number }) => `${f.de}–${f.ate}`;

export interface PrincipalComFaixas { service: Service; faixas: FaixaCalculada[] }

/** Separa serviços principais da lista de Configurações e o grupo "Revisar" (mesma regra da lista). */
export function separarPrincipais(services: Service[]) {
  const principais = services
    .filter(s => !s.servicoPaiId)
    .map(s => ({ service: s, faixas: getFaixasDoServico(s.id, services) }));
  const revisar = principais.filter(p => normalize(p.service.description).includes('manutencao'));
  const revIds = new Set(revisar.map(r => r.service.id));
  return { principais: principais.filter(p => !revIds.has(p.service.id)), revisar };
}

export const temManutencao = (p: PrincipalComFaixas) => !!p.service.possuiManutencao || p.faixas.length > 0;

export interface ColunaFaixa { titulo: string; padrao: { de: number; ate: number } | null }
export interface CelulaFaixa { faixa: FaixaCalculada; foraDoPadrao: boolean; dias: string }
export interface LinhaTabela { service: Service; celulas: (CelulaFaixa | null)[] }

/** Monta a grade: colunas pela estrutura mais comum (≥ 2 serviços) ou ordinais. */
export function montarTabelaPrecos(linhasBase: PrincipalComFaixas[]) {
  const total = Math.max(0, ...linhasBase.map(l => l.faixas.length));
  const contagem = new Map<string, { n: number; faixas: FaixaCalculada[] }>();
  for (const l of linhasBase) {
    if (!l.faixas.length) continue;
    const chave = l.faixas.map(intervalo).join('|');
    const atual = contagem.get(chave);
    if (atual) atual.n += 1; else contagem.set(chave, { n: 1, faixas: l.faixas });
  }
  let comum: FaixaCalculada[] | null = null;
  let melhor = 1;
  for (const v of contagem.values()) if (v.n > melhor) { melhor = v.n; comum = v.faixas; }

  const colunas: ColunaFaixa[] = Array.from({ length: total }, (_, i) => {
    const p = comum?.[i];
    return p ? { titulo: intervalo(p), padrao: { de: p.de, ate: p.ate } } : { titulo: `${i + 1}ª`, padrao: null };
  });
  const linhas: LinhaTabela[] = linhasBase.map(l => ({
    service: l.service,
    celulas: colunas.map((c, i) => {
      const f = l.faixas[i];
      if (!f) return null;
      const foraDoPadrao = !!c.padrao && (c.padrao.de !== f.de || c.padrao.ate !== f.ate);
      return { faixa: f, foraDoPadrao, dias: intervalo(f) };
    }),
  }));
  return { colunas, linhas };
}

/** Índice da coluna de uma faixa (para destacar a recém-criada). */
export function indiceColuna(tabela: ReturnType<typeof montarTabelaPrecos>, alvo: { de: number; ate: number }) {
  const t = intervalo(alvo);
  const porTitulo = tabela.colunas.findIndex(c => c.titulo === t);
  if (porTitulo >= 0) return porTitulo;
  return tabela.colunas.findIndex((_, i) => tabela.linhas.some(l => l.celulas[i]?.dias === t));
}

/** "90" ou "92,50" — sem R$, centavos só quando houver. */
export function formatarValorCelula(v: number) {
  const temCentavos = Math.round(v * 100) % 100 !== 0;
  return v.toLocaleString('pt-BR', { minimumFractionDigits: temCentavos ? 2 : 0, maximumFractionDigits: 2 });
}

export interface ItemAjuste { service: Service; atual: number; base: number; baseRotulo: string | null }

/**
 * Quem entra no ajuste de uma coluna: índice -1 = Colocação (todos); faixa = só quem tem os
 * mesmos dias do título. Base = faixa anterior do próprio serviço (a partir da 2ª) ou valor atual.
 */
export function itensDoAjuste(tabela: ReturnType<typeof montarTabelaPrecos>, services: Service[], coluna: number) {
  if (coluna < 0) {
    return { itens: tabela.linhas.map(l => ({ service: l.service, atual: l.service.amount, base: l.service.amount, baseRotulo: null })), fora: [] as Service[] };
  }
  const padrao = tabela.colunas[coluna]?.padrao;
  const itens: ItemAjuste[] = []; const fora: Service[] = [];
  for (const l of tabela.linhas) {
    const faixas = getFaixasDoServico(l.service.id, services);
    const idx = padrao ? faixas.findIndex(f => f.de === padrao.de && f.ate === padrao.ate) : -1;
    const s = idx >= 0 ? services.find(x => x.id === faixas[idx].id) : undefined;
    if (!s) { fora.push(l.service); continue; }
    const ant = idx > 0 ? faixas[idx - 1] : null;
    itens.push({ service: s, atual: s.amount, base: ant ? ant.amount : s.amount, baseRotulo: ant ? intervalo(ant) : null });
  }
  return { itens, fora };
}
