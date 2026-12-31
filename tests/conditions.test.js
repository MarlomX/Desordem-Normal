// Condições do Gamma e o PD a mais do alquebrado (0.31.2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBAT_CONDITIONS, presetOf, tableEffect } from '../scripts/rolls/condition-tables.js';
import { conditionStepMods, emotionalExtra, pdLossExtra } from '../scripts/rolls/effects.js';
import { bagUpdates, canPay, costShortfall, payUpdates } from '../scripts/rolls/ability-effects.js';
import { resolveFearOptions } from '../scripts/rolls/fear.js';
import { applyPenaltyTo, createPenaltyFlag } from '../scripts/rolls/chase.js';
import { testResources } from '../scripts/rolls/threat.js';

const condition = (key) =>
  tableEffect(
    'cond',
    COMBAT_CONDITIONS.find((e) => e.key === key),
    key,
  );

const steps = (key, attrKey, skillKey, testKind) =>
  conditionStepMods([condition(key)], { attrKey, skillKey, testKind }).reduce(
    (sum, mod) => sum + mod.steps,
    0,
  );

test('cego, lento e ofuscado mudam só os testes citados', () => {
  assert.equal(steps('cego', 'mente', 'percepcao'), -2);
  assert.equal(steps('cego', 'fisico', 'pontaria', 'ataqueDistancia'), -2);
  assert.equal(steps('cego', 'emocao', 'disciplina'), 0);
  assert.equal(steps('lento', 'fisico', 'luta'), -2);
  assert.equal(steps('lento', 'fisico', 'vigor'), 0);
  assert.equal(steps('ofuscado', 'mente', 'percepcao'), -1);
  assert.equal(steps('caido', 'fisico', 'luta', 'ataqueCorpo'), -1);
  assert.equal(steps('caido', 'fisico', 'atletismo'), 0);
});

test('enfraquecido e debilitado: um e dois passos no atributo', () => {
  assert.equal(steps('enfraquecidoMente', 'mente', 'medicina'), -1);
  assert.equal(steps('debilitadoMente', 'mente', 'medicina'), -2);
  assert.equal(steps('debilitadoMente', 'fisico', 'luta'), 0);
});

test('condições que saíram do compêndio continuam abrindo nas fichas antigas', () => {
  for (const key of ['desequilibrado', 'imovel', 'sobrecarregado']) {
    assert.ok(presetOf(`cond:${key}`), key);
  }
});

test('alquebrado: +1 em cada perda de PD, sem acumular duas cópias', () => {
  const effects = [condition('alquebrado'), condition('alquebrado')];
  assert.equal(pdLossExtra(effects), 1);
  assert.equal(emotionalExtra(effects), 1);
  assert.equal(testResources({ pd: { value: 10 }, efeitos: effects }).pdExtra, 1);
});

test('alquebrado: custo de habilidade em PD', () => {
  const wallet = { pd: 3, pv: 5, recursos: {}, pdExtra: 1 };
  const cost = { tipo: 'pd', valor: 2 };
  assert.equal(canPay(cost, wallet), true);
  assert.deepEqual(payUpdates(cost, wallet), { 'system.pd.value': 0 });
  assert.equal(canPay(cost, { ...wallet, pd: 2 }), false);
  const bag = { pd: 2, pv: 0, recursos: {} };
  assert.deepEqual(bagUpdates(bag, wallet), { 'system.pd.value': 0 });
  assert.deepEqual(costShortfall(bag, { ...wallet, pd: 2 }), ['pd']);
  // Sem gasto de PD não há extra
  assert.deepEqual(costShortfall({ pd: 0, pv: 1, recursos: {} }, { ...wallet, pd: 0 }), []);
});

test('alquebrado: controlar e abraçar o pavor custam 1 a mais cada', () => {
  const fear = { fearDie: 8, pd: 20, pdExtra: 1 };
  assert.equal(resolveFearOptions({ ...fear, control: true }).pdCost, 2);
  assert.equal(resolveFearOptions({ ...fear, control: true, embrace: true }).pdCost, 8);
  assert.equal(resolveFearOptions(fear).pdCost, 0);
});

test('alquebrado: penalidade de PD perde 1 a mais; a de PV não', () => {
  const pd = createPenaltyFlag({ valor: 2, tipo: 'pd', alvos: ['a'] });
  const pv = createPenaltyFlag({ valor: 2, tipo: 'pv', alvos: ['a'] });
  assert.equal(applyPenaltyTo(pd, 'a', 10, 1).next, 7);
  assert.equal(applyPenaltyTo(pv, 'a', 10, 1).next, 8);
});
