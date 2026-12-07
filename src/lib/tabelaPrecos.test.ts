/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarTabelaPrecos, indiceColuna, formatarValorCelula, separarPrincipais } from './tabelaPrecos';
import type { Service } from '../types';

const svc = (id: string, extra: Partial<Service> = {}): Service =>
  ({ id, description: id, amount: 100, duration: 60, possuiManutencao: true, ...extra }) as Service;
const faixa = (pai: string, ate: number, amount = 80): Service =>
  svc(`${pai}-${ate}`, { servicoPaiId: pai, manutencaoAteDias: ate, amount, possuiManutencao: false });

const base = [svc('A'), svc('B'), svc('C'),
  faixa('A', 15), faixa('A', 20), faixa('A', 25),
  faixa('B', 15), faixa('B', 20, 115), faixa('B', 25),
  faixa('C', 10), faixa('C', 20)];

test('títulos pela estrutura comum; C fica fora do padrão e sem a 3ª', () => {
  const { principais } = separarPrincipais(base);
  const t = montarTabelaPrecos(principais);
  assert.deepEqual(t.colunas.map(c => c.titulo), ['1–15', '16–20', '21–25']);
  const c = t.linhas.find(l => l.service.id === 'C')!;
  assert.equal(c.celulas[0]!.foraDoPadrao, true);
  assert.equal(c.celulas[0]!.dias, '1–10');
  assert.equal(c.celulas[1]!.foraDoPadrao, true);
  assert.equal(c.celulas[2], null);
  assert.equal(t.linhas.find(l => l.service.id === 'B')!.celulas[1]!.faixa.amount, 115);
});

test('sem estrutura repetida usa ordinais e não marca âmbar', () => {
  const t = montarTabelaPrecos(separarPrincipais([svc('A'), svc('C'), faixa('A', 15), faixa('C', 10)]).principais);
  assert.deepEqual(t.colunas.map(c => c.titulo), ['1ª']);
  assert.equal(t.linhas[0].celulas[0]!.foraDoPadrao, false);
});

test('coluna da faixa nova é encontrada', () => {
  const s = [...base, faixa('A', 30), faixa('B', 30)];
  const t = montarTabelaPrecos(separarPrincipais(s).principais);
  assert.equal(indiceColuna(t, { de: 26, ate: 30 }), 3);
});

test('serviço com "manutenção" no nome vai para Revisar', () => {
  const r = separarPrincipais([svc('X', { description: 'Volume manutenção' }), svc('A')]);
  assert.equal(r.revisar.length, 1);
  assert.equal(r.principais.length, 1);
});

test('valor sem R$ e centavos só quando houver', () => {
  assert.equal(formatarValorCelula(90), '90');
  assert.equal(formatarValorCelula(92.5), '92,50');
});
