import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularQuitacao, simularQuitacao, textoMudancaQuitacao, montarQuitacaoComSaldoAnterior, type LinhaQuitacao, type TransacaoAntigaPermuta } from './permutaQuitacao';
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

const extratoSaldo = (valor: number) => [{ client_id: 'paty', date: '2026-09-10T12:00:00Z', origem: 'lancamento', tipo: 'saldo_inicial', descricao: null, valor, appointment_id: null, permuta_lancamento_id: 'saldo' }];
const paty = () => {
  const valores = [200, 100, 250, ...Array(13).fill(125)];
  const referencias: Record<string, { data: string; descricao: string }> = {};
  const transacoes: TransacaoAntigaPermuta[] = [{ id: 'saida', data: '2026-01-01T12:00:00Z', valor: -60, descricao: 'Saída da Paty' }];
  valores.forEach((valor, i) => {
    const id = `atendimento-${i + 1}`;
    const data = i === 0 ? '2026-02-04T12:00:00Z' : i === 1 ? '2026-02-27T12:00:00Z' : `2026-${String(3 + Math.floor((i - 2) / 4)).padStart(2, '0')}-${String(1 + (i - 2) * 2).padStart(2, '0')}T12:00:00Z`;
    referencias[id] = { data, descricao: `Serviço ${i + 1}` };
    if (i === 0) {
      transacoes.push({ id: 'e1a', data, appointmentId: id, valor: 40 }, { id: 'e1b', data, appointmentId: id, valor: 160 });
    } else transacoes.push({ id: `e${i + 1}`, data, appointmentId: id, valor });
  });
  return { ...montarQuitacaoComSaldoAnterior(extratoSaldo(2115), [{ id: 'saldo', contaLegadaId: 'conta-paty' }], { 'conta-paty': transacoes }, referencias), transacoes };
};

test('quebra a) Paty fecha R$ 2.115 e a saída antiga abate 04/02', () => {
  const montado = paty();
  const { resultados: r, saldo } = calcularQuitacao(montado.linhas);
  assert.equal(montado.transacoes.filter(t => t.valor > 0).length, 17);
  assert.equal(montado.transacoes.filter(t => t.valor < 0).length, 1);
  assert.equal(montado.quebras[0].quantidadeAtendimentos, 16);
  assert.equal(montado.quebras[0].diferenca, 0);
  assert.equal(r.get('atendimento-1')!.estado, 'parcial');
  assert.equal(r.get('atendimento-1')!.valorQuitado, 60);
  assert.equal(r.get('atendimento-1')!.valorEmAberto, 140);
  assert.equal(r.get('atendimento-1')!.quitadoPor[0].tipo, 'saida_antiga');
  assert.equal(montado.quebras[0].itens.filter(i => i.origem === 'atendimento').slice(1).every(i => r.get(i.id)!.estado === 'em_aberto'), true);
  assert.equal(saldo, 2115);
});

test('quebra b) Paty + Fui atendida de R$ 215 fecha 04/02 e abate 27/02', () => {
  const montado = paty();
  const { mudancas, saldo } = simularQuitacao(montado.linhas, lc('novo', 'fui_atendida', '2026-09-11', -215));
  const primeiro = mudancas.find(m => m.linha.id === 'atendimento-1')!;
  const segundo = mudancas.find(m => m.linha.id === 'atendimento-2')!;
  assert.equal(primeiro.aplicado, 140);
  assert.equal(primeiro.depois.estado, 'quitada');
  assert.equal(textoMudancaQuitacao(primeiro), `fecha ${dinheiroPermuta(140)}`);
  assert.equal(segundo.aplicado, 75);
  assert.equal(segundo.depois.valorEmAberto, 25);
  assert.equal(saldo, 1900);
});

test('quebra c) Tatiane mantém R$ 145 das saídas antigas em aberto', () => {
  const transacoes: TransacaoAntigaPermuta[] = [{ id: 'e', data: '2026-01-01T12:00:00Z', appointmentId: 'a', valor: 100 }, { id: 's', data: '2026-01-02T12:00:00Z', valor: -245 }];
  const montado = montarQuitacaoComSaldoAnterior(extratoSaldo(-145), [{ id: 'saldo', contaLegadaId: 'tati' }], { tati: transacoes });
  const { resultados: r, saldo } = calcularQuitacao(montado.linhas);
  assert.equal(montado.quebras[0].diferenca, 0);
  assert.equal(r.get('saida-antiga-s')!.valorEmAberto, 145);
  assert.equal(saldo, -145);
});

test('quebra d) duas entradas do mesmo atendimento viram um item', () => {
  const montado = paty();
  const item = montado.linhas.find(l => l.id === 'atendimento-1')!;
  assert.equal(item.valor, 200);
  assert.equal(montado.linhas.filter(l => l.id === 'atendimento-1').length, 1);
});

test('quebra e) diferença positiva preserva o saldo inicial', () => {
  const transacoes: TransacaoAntigaPermuta[] = [{ id: 'e1', data: '2026-01-01T12:00:00Z', valor: 200 }, { id: 'e2', data: '2026-01-02T12:00:00Z', valor: 250 }];
  const montado = montarQuitacaoComSaldoAnterior(extratoSaldo(500), [{ id: 'saldo', contaLegadaId: 'conta' }], { conta: transacoes });
  const diferenca = montado.linhas.find(l => l.tipo === 'diferenca_saldo_anterior')!;
  assert.equal(diferenca.valor, 50);
  assert.equal(diferenca.descricao, 'Diferença do saldo anterior');
  assert.equal(calcularQuitacao(montado.linhas).saldo, 500);
});

test('quebra f) sem conta legada o saldo inicial continua como item único', () => {
  const montado = montarQuitacaoComSaldoAnterior(extratoSaldo(500), [{ id: 'saldo', contaLegadaId: null }], {});
  assert.equal(montado.quebras.length, 0);
  assert.equal(montado.linhas.length, 1);
  assert.equal(montado.linhas[0].tipo, 'saldo_inicial');
  assert.equal(calcularQuitacao(montado.linhas).resultados.get('saldo')!.valorEmAberto, 500);
});
