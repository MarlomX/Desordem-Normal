// Cenário do mundo (Moderno ou Idade das Trevas): listas, equivalências e onde elas valem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  APTIDOES,
  CENARIOS,
  DEFAULT_SCENARIO,
  OFICIOS,
  PERICIAS,
  hiddenSkill,
  scenarioAptitudes,
  scenarioCrafts,
  scenarioHasCrafts,
  scenarioId,
  scenarioSkillKey,
  scenarioSkills,
  setScenario,
  skillChoices,
  skillMatches,
} from '../scripts/config.js';
import { opposedSkillChoices } from '../scripts/rolls/opposed-card.js';
import { conditionModifier } from '../scripts/rolls/effects.js';
import { effectText, tableDescriptionKey } from '../scripts/rolls/condition-tables.js';
import { armorSkillPenalties } from '../scripts/rolls/equipment.js';
import { editorRows, savedSkills } from '../scripts/rolls/ability-effects-editor.js';
import { blockLabel, skillOptionGroups } from '../scripts/journal/point/blocks.js';
import { buildEditBlocks } from '../scripts/journal/point/boards.js';
import { findGroupKey } from '../scripts/journal/point/investigation.js';

/** Tradução de verdade (pt-BR), para conferir os nomes que a tela mostra. */
const lang = JSON.parse(readFileSync(new URL('../lang/pt-BR.json', import.meta.url)));
const t = (key, data = {}) => {
  const text = key.split('.').reduce((node, part) => node?.[part], lang);
  if (typeof text !== 'string') return key;
  return text.replace(/\{(\w+)\}/g, (_, name) => data[name]);
};

/** Roda `fn` com o cenário `id` e volta ao padrão. */
function inScenario(id, fn) {
  setScenario(id);
  try {
    return fn();
  } finally {
    setScenario(DEFAULT_SCENARIO);
  }
}

test('o padrão é o Moderno, e um valor desconhecido volta para ele', () => {
  assert.equal(scenarioId(), 'moderno');
  assert.equal(inScenario('x', scenarioId), 'moderno');
});

test('Moderno: 19 perícias, seis áreas de Aptidão e nada de Ofício', () => {
  const skills = Object.keys(scenarioSkills());
  assert.equal(skills.length, 19);
  for (const key of ['carisma', 'maquinas', 'ocultismo', 'tecnologia']) {
    assert.ok(skills.includes(key), key);
  }
  for (const key of ['animais', 'bruxaria', 'persuasao']) {
    assert.ok(hiddenSkill(key), key);
  }
  assert.deepEqual(scenarioAptitudes(), [
    'artes',
    'atualidades',
    'burocracia',
    'exatas',
    'humanas',
    'tatica',
  ]);
  assert.deepEqual(scenarioCrafts(), []);
  assert.equal(scenarioHasCrafts(), false);
});

test('Idade das Trevas: as listas da 0.29.0', () => {
  inScenario('trevas', () => {
    assert.equal(Object.keys(scenarioSkills()).length, 18);
    assert.deepEqual(scenarioAptitudes(), [
      'artes',
      'erudicao',
      'folclore',
      'guerra',
      'nobreza',
      'religiao',
    ]);
    assert.deepEqual(scenarioCrafts(), ['alquimia', 'carpintaria', 'metalurgia']);
  });
});

test('a união dos cenários é o que a ficha guarda, e tudo tem nome nas duas línguas', () => {
  const all = (field) => new Set(Object.values(CENARIOS).flatMap((c) => c[field]));
  assert.deepEqual(all('pericias'), new Set(Object.keys(PERICIAS)));
  assert.deepEqual(all('aptidoes'), new Set(APTIDOES));
  assert.deepEqual(all('oficios'), new Set(OFICIOS));
  for (const key of Object.keys(PERICIAS)) assert.notEqual(t(`DESORDEM.Pericias.${key}`), '');
  for (const key of APTIDOES) {
    assert.notEqual(t(`DESORDEM.Aptidoes.${key}`), `DESORDEM.Aptidoes.${key}`);
  }
});

test('equivalência: só da perícia antiga para a nova, e só no Moderno', () => {
  assert.equal(scenarioSkillKey('persuasao'), 'carisma');
  assert.equal(scenarioSkillKey('bruxaria'), 'ocultismo');
  assert.equal(scenarioSkillKey('animais'), 'sobrevivencia');
  assert.ok(skillMatches('persuasao', 'carisma'));
  assert.ok(skillMatches('persuasao', 'persuasao'));
  assert.equal(skillMatches('carisma', 'persuasao'), false);
  assert.equal(skillMatches('', ''), false);
  inScenario('trevas', () => assert.equal(skillMatches('persuasao', 'carisma'), false));
});

test('modificador e penalidade em Persuasão valem em Carisma no Moderno', () => {
  const effects = [
    {
      id: 'a',
      efeitos: [
        {
          id: 'm',
          tipo: 'modificador',
          params: { sobre: 'pericia', pericia: 'persuasao', mod: -2 },
        },
      ],
    },
  ];
  const vest = {
    name: 'Manto',
    type: 'armadura',
    system: {
      vestida: true,
      penalidadePassos: 1,
      penalidadePericias: ['persuasao', 'carisma'],
    },
  };
  assert.equal(conditionModifier(effects, { skillKey: 'carisma' }), -2);
  assert.equal(armorSkillPenalties([vest]).carisma.steps, 1);
  inScenario('trevas', () => {
    assert.equal(conditionModifier(effects, { skillKey: 'carisma' }), 0);
    assert.equal(conditionModifier(effects, { skillKey: 'persuasao' }), -2);
    assert.equal(armorSkillPenalties([vest]).persuasao.steps, 1);
  });
});

test('o texto das lesões e traumas cita a perícia do cenário', () => {
  for (const chave of ['lesao:cicatrizAssustadora', 'trauma:retracaoDefensiva']) {
    const text = () => effectText({ chave, nome: '', descricao: '' }, t).descricao;
    assert.match(text(), /Carisma/);
    assert.match(inScenario('trevas', text), /Persuasão/);
  }
  assert.equal(tableDescriptionKey('X', 'outra'), 'X.outra.Descricao');
});

test('seletores: a perícia salva de outro cenário continua na lista, com aviso', () => {
  const label = (list, key) => list.find((c) => c.key === key)?.label;
  assert.equal(label(skillChoices([], t), 'persuasao'), undefined);
  const list = skillChoices(['persuasao', 'luta', ''], t);
  assert.equal(list.length, 20);
  assert.equal(label(list, 'persuasao'), 'Persuasão (vale como Carisma)');
  assert.equal(
    label(skillChoices(['persuasao'], t, { equivalence: false }), 'persuasao'),
    'Persuasão (outro cenário)',
  );
  inScenario('trevas', () => {
    assert.equal(
      label(skillChoices(['tecnologia'], t), 'tecnologia'),
      'Tecnologia (outro cenário)',
    );
  });
});

test('editor de efeitos: só o campo que salvou a perícia escondida a oferece', () => {
  const effects = [
    { id: 'a', tipo: 'passo', params: { alvo: 'pericia', pericia: 'persuasao', passos: 1 } },
    { id: 'b', tipo: 'passo', params: { alvo: 'pericia', pericia: 'luta', passos: 1 } },
  ];
  const skills = skillChoices(savedSkills(effects), t);
  const choices = (openId) =>
    editorRows(effects, { t, skills, openId, itemType: 'efeito' })
      .find((row) => row.id === openId)
      .fields.find((field) => field.key === 'pericia')
      .choices.map((choice) => choice.value);
  assert.ok(choices('a').includes('persuasao'));
  assert.equal(choices('b').includes('persuasao'), false);
});

test('teste oposto no Moderno: sem Ofício, nem os extras', () => {
  const labels = { skill: (k) => k, aptitude: (k) => k, craft: (k) => k, extra: (g, n) => n };
  const system = {
    aptidoes: {},
    oficios: {},
    aptidoesExtras: [{ id: 'a', nome: 'Heráldica' }],
    oficiosExtras: [{ id: 'o', nome: 'Couro' }],
  };
  const keys = () => opposedSkillChoices(system, labels).map((c) => c.key);
  assert.ok(keys().includes('tatica') && keys().includes('aptidao:a'));
  assert.equal(keys().includes('oficio:o'), false);
  assert.equal(keys().includes('metalurgia'), false);
  inScenario('trevas', () => assert.ok(keys().includes('oficio:o')));
});

test('pontos de interesse no Moderno: nomes novos, reconhecimento e opções', () => {
  const block = { id: 'b', pericias: ['persuasao', 'carisma'], rotulo: '', linhas: [] };
  assert.equal(blockLabel(block, t), 'Carisma');
  assert.equal(findGroupKey([block], 'Carisma', t), 'carisma');
  const groups = skillOptionGroups(
    {
      skills: Object.keys(scenarioSkills()),
      aptitudes: scenarioAptitudes(),
      crafts: scenarioCrafts(),
    },
    t,
  );
  assert.equal(groups.length, 2);
  const [edit] = buildEditBlocks([{ ...block, pericias: ['persuasao'] }], { t, groups });
  assert.equal(
    edit.groups[0].options.some((option) => option.key === 'carisma'),
    false,
  );
});
