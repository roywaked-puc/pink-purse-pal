import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularQuitacao, simularQuitacao, textoMudancaQuitacao, type LinhaQuitacao } from './permutaQuitacao';
import { dinheiroPermuta } from './permutaExtrato';

const at = (id: string, data: string, valor: number): LinhaQuitacao => ({ id, origem: 'atendimento', tipo: 'atendimento', data: `${data}T12:00:00Z`, valor });
const lc = (id: string, tipo: string, data: string, valor: number, createdAt?: string): LinhaQuitacao => ({ id, origem: 'lancamento', tipo, data: `${data}T12:00:00Z`, valor, createdAt });
const baseA = [at('a1', '2026-10-28', 115), at('a2', '2026-11-14', 200), at('a3', '2026-12-01', 115), lc('d1', 'fui_atendida', '2026-11-05', -115), lc('d2', 'fui_atendida', '2026-11-20', -120)];

test('a) quita pelos mais antigos', () => {
  const { resultados: r, saldo } = calcularQuitacao(baseA);
  assert.equal(r.get('a1')!.estado, 'quitada');
  assert.equal(r.get('a1')!.quitadaEm, '2026-11-05T12:00:00Z');
  assert.equal(r.get('a2')!.estado, 'parcial');
  assert.equal(r.get('a2')!.valorQuitado, 120);
  assert.equal(r.get('a3')!.estado, 'em_aberto');
  assert.equal(saldo, 195);
});
test('b) simulação de fui_atendida R$150', () => {
  const { mudancas, saldo } = simularQuitacao(baseA, lc('novo', 'fui_atendida', '2026-12-05', -150));
  assert.equal(mudancas.length, 2);
  const [m2, m3] = mudancas;
  assert.equal(m2.linha.id, 'a2'); assert.equal(m2.depois.estado, 'quitada'); assert.equal(m2.aplicado, 80); assert.equal(m2.depois.quitadaEm, '2026-12-05T12:00:00Z');
  assert.equal(m3.linha.id, 'a3'); assert.equal(m3.depois.estado, 'parcial'); assert.equal(m3.aplicado, 70);
  assert.equal(saldo, 45);
  assert.equal(textoMudancaQuitacao(m2), `fecha ${dinheiroPermuta(80)}`);
  assert.equal(textoMudancaQuitacao(m3), `abate ${dinheiroPermuta(70)} · restam ${dinheiroPermuta(45)}`);
});
test('c) saldo inicial é quitado primeiro', () => {
  const { resultados: r } = calcularQuitacao([lc('s', 'saldo_inicial', '2026-09-01', 2115), at('a', '2026-12-01', 115), lc('f', 'fui_atendida', '2026-12-02', -150)]);
  assert.equal(r.get('s')!.estado, 'parcial'); assert.equal(r.get('s')!.valorQuitado, 150);
  assert.equal(r.get('a')!.estado, 'em_aberto');
});
test('d) direção invertida', () => {
  const { resultados: r, saldo } = calcularQuitacao([lc('f', 'fui_atendida', '2026-11-10', -300), at('a', '2026-11-20', 200)]);
  assert.equal(r.get('a')!.estado, 'quitada'); assert.equal(r.get('a')!.quitadaEm, '2026-11-20T12:00:00Z');
  assert.equal(r.get('f')!.estado, 'parcial'); assert.equal(r.get('f')!.valorQuitado, 200);
  assert.equal(saldo, -100);
});
test('e) acertos e ajustes pelo sinal', () => {
  const { resultados: r, pares } = calcularQuitacao([at('a', '2026-11-01', 100), lc('rec', 'acerto_recebido', '2026-11-02', -100), lc('pago', 'acerto_pago', '2026-11-03', 50), lc('aj', 'ajuste', '2026-11-04', -50), lc('aj2', 'ajuste', '2026-11-05', 30)]);
  assert.equal(r.get('a')!.estado, 'quitada'); assert.equal(r.get('pago')!.estado, 'quitada'); assert.equal(r.get('aj')!.estado, 'quitada');
  assert.equal(r.get('aj2')!.estado, 'em_aberto');
  assert.deepEqual(pares.map(p => [p.creditoId, p.debitoId]), [['a', 'rec'], ['pago', 'aj']]);
});
test('f) atendimento sem valor em permuta', () => {
  const { resultados: r } = calcularQuitacao([at('z', '2026-10-01', 0), at('a', '2026-11-01', 100), lc('f', 'fui_atendida', '2026-11-02', -100)]);
  assert.equal(r.get('z')!.estado, 'paga_em_dinheiro');
  assert.equal(r.get('a')!.estado, 'quitada');
});
test('g) mesma data segue created_at e depois id', () => {
  const linhas = [lc('b', 'saldo_inicial', '2026-11-01', 100, '2026-11-01T10:00:00Z'), lc('a', 'ajuste', '2026-11-01', 100, '2026-11-01T11:00:00Z'), lc('d', 'ajuste', '2026-11-01', 100), lc('c', 'ajuste', '2026-11-01', 100), lc('f', 'fui_atendida', '2026-11-02', -100)];
  assert.equal(calcularQuitacao(linhas).resultados.get('c')!.estado, 'quitada');
  assert.equal(calcularQuitacao(linhas.slice(0, 2).concat(linhas[4])).resultados.get('b')!.estado, 'quitada');
});
test('h) centavos fecham exatamente', () => {
  const { resultados: r, saldo } = calcularQuitacao([at('a', '2026-11-01', 0.1), at('b', '2026-11-02', 0.2), lc('f', 'fui_atendida', '2026-11-03', -0.3)]);
  assert.equal(r.get('b')!.estado, 'quitada'); assert.equal(saldo, 0);
});
