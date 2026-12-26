export const SYSTEM_ID = 'desordem-normal';

export const ATRIBUTOS = ['fisico', 'mente', 'emocao'];

// Perícia -> atributo-base
export const PERICIAS = {
  acrobacia: 'fisico',
  animais: 'emocao',
  atletismo: 'fisico',
  bruxaria: 'mente',
  carisma: 'emocao',
  crime: 'fisico',
  disciplina: 'emocao',
  enganacao: 'emocao',
  furtividade: 'fisico',
  intimidar: 'emocao',
  intuicao: 'emocao',
  inspecionar: 'mente',
  luta: 'fisico',
  maquinas: 'mente',
  medicina: 'mente',
  ocultismo: 'mente',
  percepcao: 'mente',
  persuasao: 'emocao',
  pontaria: 'fisico',
  sobrevivencia: 'mente',
  tecnologia: 'mente',
  vigor: 'fisico',
};

// Aptidão (atributo-base: mente) possui áreas próprias
export const APTIDOES = [
  'artes',
  'atualidades',
  'burocracia',
  'erudicao',
  'exatas',
  'folclore',
  'guerra',
  'humanas',
  'nobreza',
  'religiao',
  'tatica',
];

// Ofício (atributo-base: mente) também possui áreas próprias; cada uma tem seu dado
export const OFICIOS = ['alquimia', 'carpintaria', 'metalurgia'];

// Elementos do paranormal: toda criatura tem um principal e pode ter secundários
export const ELEMENTOS = ['morte', 'sangue', 'energia', 'conhecimento', 'medo'];

/*
 * Cenários (v0.30.0). `PERICIAS`, `APTIDOES` e `OFICIOS` acima são a união de todos: a ficha
 * guarda todos os dados, e o cenário do mundo só escolhe o que é mostrado e oferecido. Trocar de
 * cenário não converte nem apaga nada. Para montar uma lista visível, use as funções abaixo.
 */

/** Perícias que existem nos dois cenários. */
const SHARED_SKILLS = [
  'acrobacia',
  'atletismo',
  'crime',
  'disciplina',
  'enganacao',
  'furtividade',
  'inspecionar',
  'intimidar',
  'intuicao',
  'luta',
  'medicina',
  'percepcao',
  'pontaria',
  'sobrevivencia',
  'vigor',
];

/**
 * O que cada cenário mostra. `equivalencias`: perícia de outro cenário citada por um efeito ou um
 * ponto de interesse -> a perícia deste cenário que responde por ela.
 */
export const CENARIOS = Object.freeze({
  moderno: Object.freeze({
    pericias: Object.freeze([...SHARED_SKILLS, 'carisma', 'maquinas', 'ocultismo', 'tecnologia']),
    aptidoes: Object.freeze(['artes', 'atualidades', 'burocracia', 'exatas', 'humanas', 'tatica']),
    oficios: Object.freeze([]),
    equivalencias: Object.freeze({
      persuasao: 'carisma',
      bruxaria: 'ocultismo',
      animais: 'sobrevivencia',
    }),
  }),
  trevas: Object.freeze({
    pericias: Object.freeze([...SHARED_SKILLS, 'animais', 'bruxaria', 'persuasao']),
    aptidoes: Object.freeze(['artes', 'erudicao', 'folclore', 'guerra', 'nobreza', 'religiao']),
    oficios: Object.freeze([...OFICIOS]),
    equivalencias: Object.freeze({}),
  }),
});

export const DEFAULT_SCENARIO = 'moderno';

// Cenário em uso neste cliente; quem escreve é `shared/scenario-setting.js` (opção do mundo)
let activeScenario = DEFAULT_SCENARIO;

/** Troca o cenário em uso. Um valor desconhecido vira o padrão. */
export function setScenario(id) {
  activeScenario = Object.hasOwn(CENARIOS, id) ? id : DEFAULT_SCENARIO;
  return activeScenario;
}

/** Id do cenário em uso. */
export const scenarioId = () => activeScenario;

/** Perícias do cenário, como mapa perícia -> atributo-base (o formato de `PERICIAS`). */
export function scenarioSkills() {
  return Object.fromEntries(CENARIOS[activeScenario].pericias.map((key) => [key, PERICIAS[key]]));
}

/** Áreas de Aptidão do cenário, na ordem de exibição. */
export const scenarioAptitudes = () => [...CENARIOS[activeScenario].aptidoes];

/** Áreas de Ofício do cenário (vazio quando o cenário não tem Ofício). */
export const scenarioCrafts = () => [...CENARIOS[activeScenario].oficios];

/** O cenário tem Ofício? Sem ele, as áreas extras de Ofício também ficam escondidas. */
export const scenarioHasCrafts = () => CENARIOS[activeScenario].oficios.length > 0;

/** A perícia que, no cenário em uso, responde por `key` (ela mesma, se não houver outra). */
export function scenarioSkillKey(key) {
  return CENARIOS[activeScenario].equivalencias[key] ?? key;
}

/**
 * Um efeito que cita a perícia `reference` vale num teste da perícia `tested`? Vale se forem a
 * mesma ou se `tested` responder por `reference` no cenário (Persuasão -> Carisma no Moderno). O
 * caminho inverso não vale.
 */
export function skillMatches(reference, tested) {
  if (!reference || !tested) return false;
  return reference === tested || scenarioSkillKey(reference) === tested;
}

/** Nome (chave de idioma) de uma perícia citada por um texto ou efeito, já pelo cenário. */
export const skillNameKey = (key) => `DESORDEM.Pericias.${scenarioSkillKey(key)}`;

/**
 * Opções de um seletor ou de caixas de perícias: as do cenário, em ordem alfabética, mais as já
 * salvas que o cenário não tem (para continuarem marcadas em vez de sumirem). O rótulo delas
 * avisa: «Persuasão (vale como Carisma)» ou «Bruxaria (outro cenário)».
 * @param {string[]} saved Chaves já gravadas no campo.
 * @param {(key: string, data?: object) => string} t Tradução.
 * @param {object} [options]
 * @param {boolean} [options.equivalence=true] `false` quando o campo rola a própria perícia salva
 *   (perícia da arma): aí a equivalência não se aplica.
 * @returns {{key: string, label: string}[]}
 */
export function skillChoices(saved, t, { equivalence = true } = {}) {
  const name = (key) => t(`DESORDEM.Pericias.${key}`);
  const visible = CENARIOS[activeScenario].pericias;
  const list = visible
    .map((key) => ({ key, label: name(key) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  for (const key of new Set(saved)) {
    if (!Object.hasOwn(PERICIAS, key) || visible.includes(key)) continue;
    const target = equivalence ? scenarioSkillKey(key) : key;
    const label =
      target === key
        ? t('DESORDEM.Cenario.OutroCenario', { pericia: name(key) })
        : t('DESORDEM.Cenario.ValeComo', { pericia: name(key), outra: name(target) });
    list.push({ key, label });
  }
  return list;
}

/** `key` é uma perícia do livro que o cenário em uso não mostra? */
export function hiddenSkill(key) {
  return Object.hasOwn(PERICIAS, key) && !CENARIOS[activeScenario].pericias.includes(key);
}
