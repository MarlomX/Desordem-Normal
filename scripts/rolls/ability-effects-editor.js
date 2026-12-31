/**
 * Editor dos efeitos de uma habilidade: lógica pura (sem Foundry). A ficha do item só chama estas
 * funções e grava a lista que elas devolvem.
 *
 * Toda mudança devolve uma lista NOVA, já limpa por `normalizeEffects` (nunca altera a recebida).
 * Os ids de efeitos novos vêm de quem chama (no Foundry, `foundry.utils.randomID`), para que estas
 * funções continuem previsíveis nos testes.
 */
import { scenarioSkillKey, hiddenSkill } from '../config.js';
import {
  COST_KINDS,
  TRIGGERS,
  EFFECT_TYPES,
  defaultParams,
  effectItemType,
  itemEffectTypes,
  itemEffects,
  legacyEffects,
  normalizeEffects,
  ownEffects,
} from './ability-effects.js';

/** Máximo de efeitos numa habilidade. */
export const MAX_EFFECTS = 20;

/**
 * Tipos de efeito numa habilidade de criatura: os que não dependem de PD, pavor ou recursos de
 * personagem (dado extra, ação com aviso e companheiro), sempre sem custo.
 */
export const CREATURE_EFFECT_TYPES = Object.freeze(['dadoExtra', 'acaoNota', 'companheiro']);

/**
 * Campos que o editor esconde em um tipo de efeito conforme o tipo de item. Nos equipamentos, o
 * dado extra sempre vai para a seção «Itens» da janela pré-teste: o campo «grupo na janela»
 * (Habilidades ou Ações) não se aplica. Na arma, ele vale sempre no ataque com ela: os filtros de
 * perícia e de tipo de teste também não.
 */
const HIDDEN_FIELDS = Object.freeze({
  arma: Object.freeze({ dadoExtra: Object.freeze(['pericias', 'teste', 'grupo']) }),
  armadura: Object.freeze({ dadoExtra: Object.freeze(['grupo']) }),
  // No item, a ação com aviso sai pelo botão Usar: o rótulo de botão da habilidade não se aplica
  item: Object.freeze({
    dadoExtra: Object.freeze(['grupo']),
    acaoNota: Object.freeze(['rotulo']),
  }),
  escudo: Object.freeze({ dadoExtra: Object.freeze(['grupo']) }),
});

/** O campo `key` de um efeito `tipo` fica escondido neste tipo de item? */
function hiddenField(itemType, tipo, key) {
  return HIDDEN_FIELDS[itemType]?.[tipo]?.includes(key) ?? false;
}

/**
 * Campo escondido pelo valor de outro campo do mesmo efeito, nos tipos da aba Condição: no `passo`,
 * «Atributo» só aparece quando ele vale no dado do atributo, e «Perícia», quando vale numa perícia
 * só (no dado de qualquer perícia, nenhum dos dois); no `modificador`, o mesmo pelo campo `sobre`.
 * @param {{tipo: string, params: object}} effect Efeito já limpo.
 * @param {string} key Campo.
 */
export function hiddenByValue(effect, key) {
  // `passo` escolhe pelo `alvo`; `modificador`, pelo `sobre` (os dois com atributo / perícia)
  const chooser = { passo: 'alvo', modificador: 'sobre' }[effect.tipo];
  if (!chooser) return false;
  if (key === 'atributo') return effect.params[chooser] !== 'atributo';
  if (key === 'pericia') return effect.params[chooser] !== 'pericia';
  return false;
}

/**
 * Tipos de efeito que o editor oferece num item: os que o tipo de item aceita
 * (`itemEffectTypes`); num item de criatura, só os de `CREATURE_EFFECT_TYPES` entre esses.
 * @param {string} itemType `habilidade`, `arma`, `armadura` ou `item`.
 * @param {{creature?: boolean}} [options] O item é de uma criatura.
 * @returns {string[]}
 */
export function allowedEffectTypes(itemType, { creature = false } = {}) {
  const types = itemEffectTypes(itemType);
  return creature ? types.filter((tipo) => CREATURE_EFFECT_TYPES.includes(tipo)) : types;
}

/** Grupo de textos de cada campo de opções (`DESORDEM.Efeito.<grupo>.<valor>`). */
const CHOICE_GROUPS = Object.freeze({
  gatilho: 'Gatilhos',
  teste: 'Testes',
  grupo: 'Grupos',
  limite: 'Limites',
  resultado: 'Resultados',
  condicao: 'Condicoes',
  quando: 'QuandoAtaque',
  recursoCura: 'RecursosCura',
  ferramenta: 'Ferramentas',
  alcance: 'Alcances',
  alvo: 'Alvos',
  sobre: 'Sobre',
  recursoMax: 'RecursosMax',
});

/**
 * Efeitos que o editor mostra: os da lista do item ou, numa habilidade com a lista vazia, os
 * equivalentes à automação antiga (`legacy` verdadeiro; na primeira edição eles viram a lista do
 * item). Equipamentos não têm automação antiga.
 * @param {{efeitos?: object[], automacao?: string}} system
 * @param {string} [itemType='habilidade']
 * @returns {{effects: object[], legacy: boolean}}
 */
export function editorEffects(system, itemType = 'habilidade') {
  const own = normalizeEffects(system?.efeitos);
  if (own.length || itemType !== 'habilidade') return { effects: own, legacy: false };
  const effects = itemEffects(system);
  return { effects, legacy: effects.length > 0 };
}

/** Acrescenta um efeito do tipo, com os parâmetros padrão (até `MAX_EFFECTS`). */
export function addEffect(list, tipo, id) {
  if (!EFFECT_TYPES[tipo] || list.length >= MAX_EFFECTS) return normalizeEffects(list);
  return normalizeEffects([...list, { id, tipo, params: defaultParams(tipo) }]);
}

/** Tira o efeito da posição `index`. */
export function removeEffect(list, index) {
  return normalizeEffects(list.filter((_, i) => i !== index));
}

/** Move o efeito uma posição para cima (`delta` = -1) ou para baixo (+1). */
export function moveEffect(list, index, delta) {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) {
    return normalizeEffects(list);
  }
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return normalizeEffects(next);
}

/**
 * Muda um parâmetro de um efeito. `path` é o nome do parâmetro (`'dado'`) ou, no custo, o campo
 * dele (`'custo.valor'`). O valor pode vir cru do formulário: a limpeza do catálogo converte.
 */
export function setEffectParam(list, index, path, value) {
  const [key, sub] = path.split('.');
  return normalizeEffects(
    list.map((effect, i) => {
      if (i !== index) return effect;
      const params = { ...effect.params };
      params[key] = sub ? { ...params[key], [sub]: value } : value;
      return { ...effect, params };
    }),
  );
}

/** Liga ou desliga uma perícia na lista de perícias de um efeito (vazia = todas). */
export function toggleEffectSkill(list, index, skill, on) {
  const current = list[index]?.params?.pericias ?? [];
  const next = on ? [...current, skill] : current.filter((key) => key !== skill);
  return setEffectParam(list, index, 'pericias', next);
}

/** Efeitos equivalentes a um modelo (automação antiga), para preencher a lista. */
export function templateEffects(key) {
  return legacyEffects(key);
}

/**
 * O efeito tem uso automático nesta versão e neste tipo de item? Um tipo que o item não aceita
 * (`itemEffectTypes`) fica gravado, mas não vale.
 * @param {object} effect
 * @param {string} [itemType='habilidade']
 */
export function effectSupported(effect, itemType = 'habilidade') {
  if (!itemEffectTypes(itemType).includes(effect.tipo)) return false;
  const { params } = effect;
  switch (effect.tipo) {
    // Barras e botões da ficha (v0.20.4), janela pré-teste genérica (v0.20.5) e cartão do teste
    case 'recurso':
    case 'dadoExtra':
    case 'passoCondicional':
    case 'ajusteDados':
    case 'rerrolar':
    case 'defesaLivre':
    case 'passoCena':
    case 'acaoNota':
    case 'testeAcao':
    case 'companheiro':
    case 'interceptar':
    // Proficiência (trava do equipamento) e efeitos de ataque com arma (v0.21.1)
    case 'proficienciaMarcial':
    case 'bonusAtaque':
    case 'passoAtaque':
    case 'criticoAmpliado':
    // Armadura extra (v0.21.3): soma nos pontos da armadura vestida; redução do escudo (v0.21.4):
    // na janela Resolver dano do teste oposto
    case 'armaduraExtra':
    case 'reducaoEscudo':
    // Itens gerais (v0.21.6): ao usar (cura, passo no alvo) e passivo (ferramenta)
    case 'curar':
    case 'passoAlvo':
    case 'ferramenta':
    // Itens gerais (v0.21.8): dado bônus ao usar e munição nos ataques
    case 'concederDado':
    case 'municao':
    // Efeitos da aba Condição: passos e modificadores nos testes, dano emocional a mais, máximo
    case 'passo':
    case 'modificador':
    case 'danoEmocionalExtra':
    case 'perdaPDExtra':
    case 'reducaoMaximo':
      return true;
    case 'ganharRecurso':
      // Todos os gatilhos têm uso desde a v0.20.7 (ao se defender, início do combate)
      return TRIGGERS.includes(params.gatilho);
    default:
      return false;
  }
}

// ---------- Textos ----------

/**
 * Resumo em texto de um efeito («+d8 em Crime ou Furtividade — custa 3 PD»).
 * @param {object} effect
 * @param {object} labels
 * @param {(key: string, data?: object) => string} labels.t Tradução (`game.i18n`).
 * @param {(key: string) => string} labels.skill Nome de uma perícia.
 * @param {string} [labels.itemType='habilidade'] Tipo do item (na arma, o dado extra é «no ataque
 *   com esta arma»).
 */
export function describeEffect(effect, { t, skill, itemType = 'habilidade' }) {
  const p = effect.params;
  const key = (name) => `DESORDEM.Efeito.Resumo.${name}`;
  const cost = costText(p.custo, t);
  const limit = p.limite === 'rodadaCombate' ? t(key('PorRodada')) : '';
  const skills = (list) => (list.length ? list.map(skill).join(', ') : t(key('QualquerPericia')));
  switch (effect.tipo) {
    case 'recurso':
      return t(key('recurso'), {
        nome: p.nome || p.chave || '?',
        chave: p.chave || '?',
        maximo: p.maximo,
        esvazia: p.esvazia ? t(key('Esvazia')) : '',
      });
    case 'ganharRecurso':
      return t(key('ganharRecurso'), {
        quantidade: p.quantidade,
        recurso: p.recurso || '?',
        quando: t(key(`Quando.${p.gatilho}`)),
      });
    case 'dadoExtra':
      if (itemType === 'arma') return t(key('dadoExtraArma'), { dado: p.dado, custo: cost });
      return t(key('dadoExtra'), {
        dado: p.dado,
        pericias: skills(p.pericias),
        teste: p.teste === 'qualquer' ? '' : ` (${t(`DESORDEM.Efeito.Testes.${p.teste}`)})`,
        custo: cost,
      });
    case 'ajusteDados':
      return t(key('ajusteDados'), { recurso: p.recurso || '?' });
    case 'rerrolar':
      return t(key('rerrolar'), { custo: cost, limite: limit });
    case 'passoCena':
      return t(key('passoCena'), {
        passos: p.passos,
        atributo: p.atributo
          ? t(`DESORDEM.Atributos.${p.atributo}`)
          : t('DESORDEM.Efeito.AEscolha').toLowerCase(),
        custo: cost,
      });
    case 'acaoNota':
      return t(key('acaoNota'), { custo: cost, texto: p.texto ? `: ${p.texto}` : '' });
    case 'testeAcao':
      return t(key('testeAcao'), {
        pericia: skill(p.pericia),
        dt: p.dt,
        custo: cost,
        resultado:
          p.resultado === 'curarPV'
            ? t(key('Cura')) + (p.umaVezPorAlvo ? t(key('UmaVez')) : '')
            : t(key('Dados'), { dado: p.dado, margem: p.margem }),
      });
    case 'companheiro':
      return t(key('companheiro'), {
        dado: p.dado,
        teste: t(`DESORDEM.Efeito.Testes.${p.teste}`),
      });
    case 'defesaLivre':
      return t(key('defesaLivre'), { pericia: skill(p.pericia), limite: limit });
    case 'passoCondicional':
      return t(key('passoCondicional'), {
        passos: p.passos,
        atributo:
          !p.atributo || p.atributo === 'todos'
            ? t('DESORDEM.Efeito.TodosAtributos')
            : t(`DESORDEM.Atributos.${p.atributo}`),
        condicao: t(`DESORDEM.Efeito.Condicoes.${p.condicao}`),
      });
    case 'interceptar':
      return t(key('interceptar'), { custo: cost, limite: limit });
    case 'proficienciaMarcial':
      return t(key('proficienciaMarcial'));
    case 'bonusAtaque':
      return t(key('bonusAtaque'), { valor: p.valor });
    case 'passoAtaque':
      return t(key('passoAtaque'), {
        passos: p.passos,
        quando: t(`DESORDEM.Efeito.QuandoAtaque.${p.quando}`).toLowerCase(),
      });
    case 'criticoAmpliado':
      return t(key('criticoAmpliado'), { minimo: p.minimo });
    case 'reducaoEscudo':
      return t(key('reducaoEscudo'), { soma: p.somaMinima });
    case 'armaduraExtra':
      return t(key('armaduraExtra'), { pontos: p.pontos });
    case 'curar':
      return t(key('curar'), {
        formula: p.formula,
        recurso: t(`DESORDEM.Efeito.RecursosCura.${p.recursoCura}`),
      });
    case 'passoAlvo':
      return t(key('passoAlvo'), {
        atributo: t(`DESORDEM.Atributos.${p.atributo}`),
        passos: p.passos > 0 ? `+${p.passos}` : String(p.passos),
      });
    case 'ferramenta':
      return t(key('ferramenta'), { ferramenta: t(`DESORDEM.Efeito.Ferramentas.${p.ferramenta}`) });
    case 'concederDado':
      return t(key('concederDado'), { dado: p.dado });
    case 'municao':
      return t(key('municao'), {
        alcance: t(`DESORDEM.Efeito.Alcances.${p.alcance}`),
        passos: p.passos,
        dano: p.dano,
      });
    case 'passo':
      return t(key('passo'), {
        // Com sinal (+1, −2), para ver de cara se o dado sobe ou desce
        passos: p.passos > 0 ? `+${p.passos}` : String(p.passos),
        alvo: stepTargetText(p, { t, skill }),
        teste: p.teste === 'qualquer' ? '' : ` (${t(`DESORDEM.Efeito.Testes.${p.teste}`)})`,
      });
    case 'modificador':
      return t(key('modificador'), {
        mod: p.mod > 0 ? `+${p.mod}` : String(p.mod),
        alvo: modifierTargetText(p, { t, skill }),
      });
    case 'danoEmocionalExtra':
      return t(key('danoEmocionalExtra'), { extra: p.extra });
    case 'perdaPDExtra':
      return t(key('perdaPDExtra'), { extra: p.extra });
    case 'reducaoMaximo':
      return t(key('reducaoMaximo'), {
        reducao: p.reducao,
        recurso: t(`DESORDEM.Efeito.RecursosMax.${p.recursoMax}`),
      });
    default:
      return '';
  }
}

/**
 * Dado que um `passo` muda, em texto: «Físico», «qualquer atributo», «qualquer perícia» ou o nome
 * da perícia escolhida («?» se nenhuma foi escolhida ainda).
 */
function stepTargetText(params, { t, skill }) {
  if (params.alvo === 'pericias') return t('DESORDEM.Efeito.Resumo.QualquerPericia');
  if (params.alvo === 'pericia') return params.pericia ? skill(params.pericia) : '?';
  return params.atributo === 'todos'
    ? t('DESORDEM.Efeito.TodosAtributos')
    : t(`DESORDEM.Atributos.${params.atributo}`);
}

/**
 * Testes de um `modificador`, em texto: «com Mente», «com qualquer atributo» ou «de Acrobacia»
 * («?» se nenhuma perícia foi escolhida).
 */
function modifierTargetText(params, { t, skill }) {
  if (params.sobre === 'pericia') {
    return t('DESORDEM.Efeito.Resumo.DePericia', {
      pericia: params.pericia ? skill(params.pericia) : '?',
    });
  }
  return t('DESORDEM.Efeito.Resumo.ComAtributo', {
    atributo:
      params.atributo === 'todos'
        ? t('DESORDEM.Efeito.Resumo.QualquerAtributo')
        : t(`DESORDEM.Atributos.${params.atributo}`),
  });
}

/**
 * Resumo de todos os efeitos de um equipamento, um por linha (dica da linha do item na ficha).
 * Só os tipos que o item aceita entram (`ownEffects`). Vazio = sem efeitos.
 * @param {{type: string, system: object}} item
 * @param {object} labels Os mesmos de `describeEffect` (`t`, `skill`).
 */
export function itemEffectsText(item, { t, skill }) {
  return ownEffects(item)
    .map((effect) => describeEffect(effect, { t, skill, itemType: effectItemType(item) }))
    .filter(Boolean)
    .join('\n');
}

/** « — custa 3 PD» (vazio sem custo). */
function costText(cost, t) {
  if (!cost || cost.tipo === 'nenhum' || cost.valor === 0) return '';
  const amount = t(`DESORDEM.Efeito.Resumo.Custo.${cost.tipo}`, {
    valor: cost.valor,
    recurso: cost.recurso || '?',
  });
  return t('DESORDEM.Efeito.Resumo.ComCusto', { custo: amount });
}

// ---------- Modelo de exibição ----------

/** Perícias citadas pelos efeitos (campos de uma perícia e listas), sem vazios. */
export function savedSkills(effects) {
  return effects
    .flatMap(({ params }) => [params?.pericia, ...(params?.pericias ?? [])])
    .filter(Boolean);
}

/**
 * Linhas do editor, prontas para o template: tipo, resumo, aviso de «sem uso automático» e, na
 * linha aberta, os campos com o controle certo de cada um.
 * @param {object[]} effects Lista do item (ou a da automação antiga).
 * @param {object} options
 * @param {(key: string, data?: object) => string} options.t
 * @param {{key: string, label: string}[]} options.skills Perícias, já em ordem alfabética.
 * @param {string|null} options.openId Efeito aberto para edição.
 * @param {boolean} [options.creature=false] Item de criatura: o custo só tem «sem custo».
 * @param {string} [options.itemType='habilidade'] Tipo do item (campos escondidos, resumo e
 *   aviso de «sem uso» dependem dele).
 */
export function editorRows(
  effects,
  { t, skills, openId, creature = false, itemType = 'habilidade' },
) {
  // O resumo usa o nome do cenário (Persuasão -> «Carisma» no Moderno)
  const skillLabel = (key) =>
    skills.find((s) => s.key === scenarioSkillKey(key))?.label ??
    skills.find((s) => s.key === key)?.label ??
    key;
  return effects.map((effect, index) => ({
    index,
    id: effect.id,
    tipo: effect.tipo,
    tipoLabel: t(`DESORDEM.Efeito.Tipos.${effect.tipo}`),
    summary: describeEffect(effect, { t, skill: skillLabel, itemType }),
    supported: effectSupported(effect, itemType),
    open: effect.id === openId,
    first: index === 0,
    last: index === effects.length - 1,
    fields:
      effect.id === openId ? effectFields(effect, index, { t, skills, creature, itemType }) : [],
  }));
}

/** Campos de um efeito aberto (um por parâmetro, na ordem do catálogo, sem os escondidos). */
function effectFields(effect, index, { t, skills, creature = false, itemType = 'habilidade' }) {
  const option = (value, label, current) => ({
    value: String(value),
    label,
    selected: value === current,
  });
  const entries = Object.entries(EFFECT_TYPES[effect.tipo]).filter(
    ([key]) => !hiddenField(itemType, effect.tipo, key) && !hiddenByValue(effect, key),
  );
  return entries.map(([key, field]) => {
    const value = effect.params[key];
    // Perícias de outro cenário entram só no campo que as tem salvas
    const own = [value].flat();
    const offered = skills.filter((skill) => own.includes(skill.key) || !hiddenSkill(skill.key));
    const base = {
      index,
      key,
      label: t(`DESORDEM.Efeito.Campos.${key}`),
      value,
      [`is${field.kind[0].toUpperCase()}${field.kind.slice(1)}`]: true,
    };
    switch (field.kind) {
      case 'int':
        return { ...base, min: field.min, max: field.max };
      case 'die':
        return { ...base, choices: field.choices.map((d) => option(d, `d${d}`, value)) };
      case 'choice':
        return {
          ...base,
          choices: field.choices.map((choice) =>
            option(choice, choiceLabel(key, choice, t), value),
          ),
        };
      case 'skill':
        return { ...base, choices: offered.map((s) => option(s.key, s.label, value)) };
      case 'skills':
        return {
          ...base,
          skills: offered.map((s) => ({ ...s, checked: value.includes(s.key) })),
        };
      case 'cost':
        return {
          ...base,
          kinds: (creature ? ['nenhum'] : COST_KINDS).map((kind) =>
            option(kind, t(`DESORDEM.Efeito.Custos.${kind}`), value.tipo),
          ),
          paid: value.tipo !== 'nenhum',
          byResource: value.tipo === 'recurso',
        };
      default:
        return base;
    }
  });
}

/** Texto de uma opção de um campo de opções. */
function choiceLabel(key, choice, t) {
  if (key === 'atributo') {
    if (choice === 'todos') return t('DESORDEM.Efeito.TodosAtributos');
    return choice ? t(`DESORDEM.Atributos.${choice}`) : t('DESORDEM.Efeito.AEscolha');
  }
  return t(`DESORDEM.Efeito.${CHOICE_GROUPS[key]}.${choice}`);
}

/**
 * Chaves de recurso já usadas (para a lista de sugestões dos campos de recurso).
 * @param {object[]} lists Listas de efeitos (a da habilidade e as do personagem).
 */
export function resourceKeys(...lists) {
  const keys = new Set();
  for (const entry of lists.flat()) {
    const { tipo, params } = entry;
    if (tipo === 'recurso' && params.chave) keys.add(params.chave);
    if (params?.recurso) keys.add(params.recurso);
    if (params?.custo?.recurso) keys.add(params.custo.recurso);
  }
  return [...keys].sort();
}
