import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reajustarPreco, calcularReajuste } from './tabelaPrecos';
import type { Service } from '@/types';

test('8% arredondando para R$ 5', () => {
  assert.equal(reajustarPreco(85, 8, 5), 90);
  assert.equal(reajustarPreco(100, 8, 5), 110);
  assert.equal(reajustarPreco(45, 8, 5), 50);
});
test('8% arredondando para R$ 1', () => assert.equal(reajustarPreco(85, 8, 1), 92));

test('desmarcar avulsos tira eles da conta; vazio não muda nada', () => {
  const s = (id: string, amount: number): Service => ({ id, description: `S${id}`, amount, duration: 60 } as Service);
  const lista = [s('a', 85), s('b', 45)];
  assert.equal(calcularReajuste(lista, 8, 5, { colocacoes: true, faixas: true, avulsos: true }).size, 2);
  assert.equal(calcularReajuste(lista, 8, 5, { colocacoes: true, faixas: true, avulsos: false }).size, 0);
  assert.equal(calcularReajuste(lista, null, 5, { colocacoes: true, faixas: true, avulsos: true }).size, 0);
});
