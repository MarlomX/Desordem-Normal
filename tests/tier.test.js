// Bônus de patamar no d20 das tabelas de lesão e de trauma.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tableTierBonus } from '../scripts/rolls/tier.js';
import { pickLesion } from '../scripts/rolls/injury.js';
import { buildTableResultContext } from '../scripts/rolls/presenter.js';

test('bônus por nível: 1–2 +0, 3–5 +1, 6–8 +2, 9–10 +3', () => {
  assert.deepEqual([1, 2, 3, 5, 6, 8, 9, 10, 12].map(tableTierBonus), [0, 0, 1, 1, 2, 2, 3, 3, 3]);
  assert.equal(tableTierBonus(undefined), 0);
});

test('o bônus muda a faixa e o cartão recebe a conta', () => {
  assert.equal(pickLesion(4 + tableTierBonus(3)).entry.key, 'morteLenta');
  assert.equal(pickLesion(19 + tableTierBonus(9)).entry.key, 'surtoAdrenalina');
  const context = buildTableResultContext({
    kind: 'lesion',
    entry: { key: 'morteLenta' },
    rolls: [4],
    bonus: 1,
    total: 5,
  });
  assert.deepEqual([context.bonus, context.total], [1, 5]);
});
