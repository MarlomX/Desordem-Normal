// DT padrão do Gamma (10) e as regras que continuam com DT própria.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DT } from '../scripts/rolls/test.js';
import { normalizeDt } from '../scripts/rolls/roll-dialog.js';
import { ATTACK_DT } from '../scripts/rolls/opposed-rules.js';
import { injuryDT } from '../scripts/rolls/injury.js';
import { traumaDT } from '../scripts/rolls/emotional.js';
import { FIRST_AID_DT } from '../scripts/rolls/first-aid.js';
import { newChallenge } from '../scripts/rolls/challenge/model.js';

test('teste comum sem DT informada usa 10', () => {
  assert.equal(DEFAULT_DT, 10);
  assert.equal(normalizeDt(undefined), 10);
});

test('ataque, lesão, trauma e primeiros socorros continuam em 7', () => {
  assert.deepEqual([ATTACK_DT, injuryDT(0), traumaDT(0), FIRST_AID_DT], [7, 7, 7, 7]);
});

test('desafios novos: 10, e a escalada com cautelosa 10 e rápida 13', () => {
  for (const tipo of ['estendido', 'arrombar', 'alcancar', 'sustentar']) {
    assert.equal(newChallenge('d', 'x', tipo).dt, 10, tipo);
  }
  const climb = newChallenge('d', 'x', 'escalar');
  assert.deepEqual([climb.dtCautelosa, climb.dtRapida], [10, 13]);
});
