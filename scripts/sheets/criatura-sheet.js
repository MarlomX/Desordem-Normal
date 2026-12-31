/**
 * Ficha da criatura (ApplicationV2), em três abas: Ficha (atributos, perícias e efeitos), Ações
 * (ataques e habilidades especiais) e Notas (estratégia e descrição). Os elementos, o PV e a
 * redução de dano ficam no cabeçalho.
 *
 * Reaproveita da ficha de personagem os construtores de linhas (`context.js`), a janela pré-teste
 * e o ataque com arma. Não há PD, pavor, relações, lesões nem traumas.
 */
import { SYSTEM_ID, ATRIBUTOS, PERICIAS, skillNameKey, scenarioSkills } from '../config.js';
import { rollSkill, rollExtraSkill, testDicePreview } from '../rolls/chat.js';
import { ATTACK_DT } from '../rolls/opposed-rules.js';
import { attackWithWeapon } from '../rolls/equipment-chat.js';
import { useAbilityEffect } from '../rolls/abilities-chat.js';
import { endCreatureScene } from '../rolls/scene-macro.js';
import { weaponTestKind } from '../rolls/ability-effects.js';
import { weaponSkill } from '../rolls/equipment.js';
import { askRollChoices } from '../rolls/roll-dialog-chat.js';
import {
  addEffectFromItem,
  conditionEffectText,
  describeConditionEntry,
} from './condition-effects-ui.js';
import { stepIndicator } from '../rolls/steps.js';
import { addExtra, canAddExtra, removeExtra, updateExtra } from '../rolls/extras.js';
import {
  MAX_THREAT_SKILLS,
  buildElementRows,
  secondaryElementChoices,
  setPrimaryElement,
  toggleSecondaryElement,
} from '../rolls/threat.js';
import {
  addRowAttributes,
  buildAttributeRows,
  buildEffectRows,
  buildExtraRows,
  buildSkillRows,
  buildTabs,
  isResourceLow,
  nextOpenIds,
  resolveActiveTab,
  resourcePercent,
  stepResource,
} from './context.js';
import {
  CREATURE_TABS,
  buildAttackRows,
  buildCreatureAbilityRows,
  creatureStatusTags,
  creatureTabForItemType,
  visibleSkillRows,
} from './creature-context.js';
import { resolveRelativeFields } from './relative-input.js';
import { CREATURE_NOTES, buildNoteRows } from './notes.js';
import { t } from '../shared/i18n.js';
import {
  addEffect,
  attributeField,
  deleteItem,
  editEffect,
  editItem,
  enrichActorNote,
  pickEffect,
  proposeOpposedAction,
  removeEffectAction,
  stepSteps,
  toggleAbilities,
} from './actor-sheet-actions.js';

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

const TEMPLATES = `systems/${SYSTEM_ID}/templates/criatura`;

/** Campo da ficha que guarda as perícias próprias (grupo `pericia` das áreas extras). */
const EXTRA_FIELD = 'periciasExtras';

export default class CriaturaSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  /** Aba aberta de cada criatura (id do ator -> id da aba); vale até recarregar a página. */
  static #activeTabs = new Map();

  /** Criaturas com todas as perícias à mostra (ids); sem estar aqui, só as treinadas aparecem. */
  static #showAllSkills = new Set();

  /** Habilidades abertas de cada criatura (id do ator -> ids dos itens). */
  static #openAbilities = new Map();

  static DEFAULT_OPTIONS = {
    classes: ['desordem-normal', 'criatura'],
    position: { width: 640, height: 720 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      setTab: CriaturaSheet.#onSetTab,
      proposeOpposed: proposeOpposedAction,
      rollSkill: CriaturaSheet.#onRollSkill,
      rollExtraSkill: CriaturaSheet.#onRollExtraSkill,
      toggleAllSkills: CriaturaSheet.#onToggleAllSkills,
      addExtra: CriaturaSheet.#onAddExtra,
      removeExtra: CriaturaSheet.#onRemoveExtra,
      adjustResource: CriaturaSheet.#onAdjustResource,
      stepSteps: stepSteps,
      addEffect: addEffect,
      editEffect: editEffect,
      pickEffect: pickEffect,
      removeEffect: removeEffectAction,
      createItem: CriaturaSheet.#onCreateItem,
      editItem: editItem,
      deleteItem: deleteItem,
      useEffect: CriaturaSheet.#onUseEffect,
      attackWeapon: CriaturaSheet.#onAttackWeapon,
      toggleAbilities: toggleAbilities,
      toggleElementPicker: CriaturaSheet.#onToggleElementPicker,
      addSecondaryElement: CriaturaSheet.#onSecondaryElement,
      removeSecondaryElement: CriaturaSheet.#onSecondaryElement,
      newScene: CriaturaSheet.#onNewScene,
    },
    // Itens podem ser arrastados da barra lateral ou de outra ficha para esta
    dragDrop: [{ dragSelector: '[data-item-id]', dropSelector: null }],
  };

  /** Cabeçalho e navegação ficam fixos; cada aba é uma parte que rola sozinha. */
  static PARTS = {
    cabecalho: { template: `${TEMPLATES}/cabecalho.hbs` },
    abas: { template: `systems/${SYSTEM_ID}/templates/actor/ficha-abas.hbs` },
    ficha: { template: `${TEMPLATES}/ficha.hbs`, scrollable: [''] },
    acoes: { template: `${TEMPLATES}/acoes.hbs`, scrollable: [''] },
    notas: { template: `${TEMPLATES}/notas.hbs`, scrollable: [''] },
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const { system } = actor;
    const activeTab = resolveActiveTab(CriaturaSheet.#activeTabs.get(actor.id), CREATURE_TABS);
    const tabs = buildTabs(activeTab, (id) => t(`DESORDEM.Criatura.Abas.${id}`), CREATURE_TABS);
    const showAll = CriaturaSheet.#showAllSkills.has(actor.id);

    // Passos temporários (manuais + efeitos) de cada atributo e do dado geral das perícias
    const data = actor.toObject().system;
    const attrStepOf = (key) => stepIndicator({ steps: data.passos, effects: data.efeitos, key });
    const skillStep = stepIndicator({ steps: data.passos, effects: [], key: 'pericias' });
    // Nomes usados na dica com a origem de cada passo («Manual −1 · Ímpeto +1»)
    const stepLabels = {
      manual: t('DESORDEM.Ficha.Passos.Manual'),
      unnamed: t('DESORDEM.Ficha.Passos.SemNome'),
    };
    const attrFieldOptions = {
      stepLabels,
      attrLabel: (key) => t(`DESORDEM.Atributos.${key}`),
      defaultLabel: (key) =>
        t('DESORDEM.Ficha.AtributoPadrao', { atributo: t(`DESORDEM.Atributos.${key}`) }),
      attributeDice: system.atributos,
      attrStepOf,
    };
    const skills = buildSkillRows(system.pericias, scenarioSkills(), {
      ...attrFieldOptions,
      skillLabel: (key) => t(`DESORDEM.Pericias.${key}`),
      skillStep,
      attrChoices: system.atributosPericias,
    });
    const items = actor.items.map((item) => ({
      id: item.id,
      name: item.name,
      img: item.img,
      type: item.type,
      system: item.system,
    }));

    // Aba Notas: estratégia e descrição, com o editor rico (v0.23.2)
    const notes = await buildNoteRows(CREATURE_NOTES, system, {
      t,
      enrich: (html) => enrichActorNote(this.document, html),
      fields: system.schema.fields,
    });

    return {
      ...context,
      notes,
      actor,
      system,
      editable: this.isEditable,
      sheetTabs: tabs.list,
      tabState: tabs.state,
      pvPercent: resourcePercent(system.pv.value, system.pv.max),
      pvLow: isResourceLow(system.pv.value, system.pv.max),
      // Máximo abaixo da base (efeito de redução): o cabeçalho mostra os dois
      pvReduced: system.pv.max < system.pv.base,
      statusTags: creatureStatusTags(system, (key) => t(`DESORDEM.Criatura.Estado.${key}`)),
      elements: buildElementRows(system.elementos, (key) => t(`DESORDEM.Elementos.${key}`)),
      secondary: secondaryElementChoices(system.elementos, (key) => t(`DESORDEM.Elementos.${key}`)),
      attributes: buildAttributeRows(
        system.atributos,
        ATRIBUTOS,
        (key) => t(`DESORDEM.Atributos.${key}`),
        attrStepOf,
        stepLabels,
      ),
      skillStep,
      skills: visibleSkillRows(skills, showAll),
      showAllSkills: showAll,
      hiddenSkills: skills.length - visibleSkillRows(skills, false).length,
      extraSkills: addRowAttributes(
        buildExtraRows(system.periciasExtras, 'pericia', {
          emptyLabel: t('DESORDEM.Ficha.ExtraSemNome.pericia'),
          skillStep,
        }),
        { ...attrFieldOptions, chosenOf: (row) => row.atributo },
      ),
      canAddExtraSkill: canAddExtra(system.periciasExtras, MAX_THREAT_SKILLS),
      maxExtraSkills: MAX_THREAT_SKILLS,
      // Efeitos da aba Condição, em linhas compactas (a edição é na janela do efeito)
      effects: buildEffectRows(system.efeitos, {
        describe: describeConditionEntry,
        text: conditionEffectText,
        durationLabel: (key) => t(`DESORDEM.Efeito.Duracao.${key}`),
        editable: this.isEditable,
      }),
      attacks: buildAttackRows(items, {
        kindLabel: (kind) => t(`DESORDEM.Item.Tipo.${kind}`),
        skillLabel: (key) => t(`DESORDEM.Pericias.${key}`),
        diceOf: (skillKey) => testDicePreview(actor, skillKey),
        editable: this.isEditable,
      }),
      abilities: buildCreatureAbilityRows(items, {
        openIds: CriaturaSheet.#openAbilities.get(actor.id) ?? [],
        editable: this.isEditable,
        t: (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key)),
        skill: (key) => (PERICIAS[key] ? t(skillNameKey(key)) : key),
        // O companheiro animal está ferido nesta cena (caixa marcada na habilidade)
        hurtCompanion: Boolean(system.cena?.animalFerido),
      }),
    };
  }

  /**
   * Antes de gravar o formulário, faz a conta dos campos marcados com `data-relativo` (valor e
   * base do PV): `-2` subtrai do valor gravado, `+3` soma. Veja `scripts/sheets/relative-input.js`.
   */
  _processFormData(event, form, formData) {
    resolveRelativeFields(form, formData.object, this.document._source);
    return super._processFormData(event, form, formData);
  }

  /** Liga os campos sem `name` (fora do formulário): atributo-base, perícias próprias, efeitos, elementos. */
  async _onRender(context, options) {
    await super._onRender(context, options);
    const bind = (selector, handler) => {
      for (const field of this.element.querySelectorAll(selector)) {
        field.addEventListener('change', (event) => handler.call(this, event.currentTarget));
      }
    };
    bind('[data-attr-campo]', attributeField);
    bind('[data-extra-campo]', this.#onExtraField);
    bind('[data-elemento-principal]', this.#onPrimaryElement);
    for (const details of this.element.querySelectorAll('details[data-habilidade]')) {
      details.addEventListener('toggle', () => this.#rememberAbility(details));
    }
  }

  /**
   * A criatura só recebe armas (ataques) e habilidades; outros itens arrastados são recusados.
   * Um Item de efeito é copiado para a lista de efeitos.
   * Depois de aceitar, abre a aba de ações.
   */
  async _onDropItem(event, item) {
    // Item de efeito da aba Condição: vira uma cópia na lista de efeitos da criatura
    if (item?.type === 'efeito') {
      if (this.isEditable) await addEffectFromItem(this.document, item);
      return false;
    }
    const tab = creatureTabForItemType(item?.type);
    if (!tab) {
      ui.notifications.warn(t('DESORDEM.Criatura.ItemRecusado'));
      return false;
    }
    const result = await super._onDropItem?.(event, item);
    this.#setTab(tab);
    return result;
  }

  /**
   * Abre a janela pré-teste e rola com a escolha (Shift+clique rola direto). A criatura não tem
   * pavor nem habilidades automáticas: a janela mostra só os dados, a DT e os dados bônus.
   */
  async #rollWithChoices(event, config, run) {
    const options = await askRollChoices(this.document, { ...config, shift: event?.shiftKey });
    if (options) await run(options);
  }

  /** Mostra a aba pedida e a lembra; troca só as classes, sem renderizar a ficha de novo. */
  #setTab(requested) {
    const tab = resolveActiveTab(requested, CREATURE_TABS);
    CriaturaSheet.#activeTabs.set(this.document.id, tab);
    for (const panel of this.element.querySelectorAll('[data-tab-panel]')) {
      panel.classList.toggle('is-active', panel.dataset.tabPanel === tab);
    }
    for (const button of this.element.querySelectorAll('[data-action="setTab"]')) {
      const active = button.dataset.tab === tab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    }
  }

  /** Guarda se uma habilidade está aberta, para ela continuar assim depois de renderizar. */
  #rememberAbility(details) {
    const id = details.dataset.habilidade;
    const current = CriaturaSheet.#openAbilities.get(this.document.id) ?? [];
    CriaturaSheet.#openAbilities.set(this.document.id, nextOpenIds(current, id, details.open));
  }

  /** Edição do nome ou do dado de uma perícia própria. */
  async #onExtraField(field) {
    const { id, extraCampo } = field.dataset;
    const value = extraCampo === 'dado' ? Number(field.value) : field.value;
    const list = this.document.toObject().system[EXTRA_FIELD];
    await this.document.update({
      [`system.${EXTRA_FIELD}`]: updateExtra(list, id, { [extraCampo]: value }),
    });
  }

  /** Escolha do elemento principal (deixa de ser secundário, se era). */
  async #onPrimaryElement(field) {
    const next = setPrimaryElement(this.document.toObject().system.elementos, field.value);
    await this.document.update({ 'system.elementos': next });
  }

  /**
   * Botão «+» dos elementos secundários: mostra ou esconde as opções (só troca a classe, sem
   * redesenhar a ficha).
   */
  static #onToggleElementPicker(event, target) {
    const options = target.parentElement?.querySelector('[data-elemento-opcoes]');
    if (!options) return;
    const open = options.classList.toggle('is-oculta') === false;
    target.setAttribute('aria-expanded', String(open));
  }

  /** Acrescenta (opção do «+») ou tira (× da etiqueta) um elemento secundário. */
  static async #onSecondaryElement(event, target) {
    const next = toggleSecondaryElement(
      this.document.toObject().system.elementos,
      target.dataset.elemento,
    );
    await this.document.update({ 'system.elementos': next });
  }

  /** Clique em uma aba. */
  static #onSetTab(event, target) {
    this.#setTab(target.dataset.tab);
  }

  /** Clique no nome de uma perícia do livro: janela pré-teste e teste no chat. */
  static async #onRollSkill(event, target) {
    const skillKey = target.dataset.skill;
    await this.#rollWithChoices(event, { skillKey }, (options) =>
      rollSkill(this.document, skillKey, options),
    );
  }

  /** Clique no dado de uma perícia própria. */
  static async #onRollExtraSkill(event, target) {
    const skillKey = target.dataset.skill;
    await this.#rollWithChoices(event, { skillKey }, (options) =>
      rollExtraSkill(this.document, skillKey, options),
    );
  }

  /** Mostra todas as perícias do livro ou só as treinadas (d6 ou mais). */
  static #onToggleAllSkills() {
    const id = this.document.id;
    if (CriaturaSheet.#showAllSkills.has(id)) CriaturaSheet.#showAllSkills.delete(id);
    else CriaturaSheet.#showAllSkills.add(id);
    this.render({ parts: ['ficha'] });
  }

  /** Cria uma perícia própria (d4, sem nome), se ainda couber (máximo 10). */
  static async #onAddExtra() {
    const list = this.document.toObject().system[EXTRA_FIELD];
    if (!canAddExtra(list, MAX_THREAT_SKILLS)) return;
    const next = addExtra(list, { id: foundry.utils.randomID() }, MAX_THREAT_SKILLS);
    await this.document.update({ [`system.${EXTRA_FIELD}`]: next });
  }

  /** Remove uma perícia própria, depois de confirmar (o dado dela se perde). */
  static async #onRemoveExtra(event, target) {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: t('DESORDEM.Ficha.RemoverExtra.pericia') },
      content: `<p>${t('DESORDEM.Ficha.ConfirmarRemoverExtra')}</p>`,
      rejectClose: false,
      modal: true,
    });
    if (confirmed !== true) return;
    const list = this.document.toObject().system[EXTRA_FIELD];
    await this.document.update({
      [`system.${EXTRA_FIELD}`]: removeExtra(list, target.dataset.id),
    });
  }

  /** Botões −/+ do PV: edição crua (a criatura não faz teste de lesão). */
  static async #onAdjustResource(event, target) {
    const value = stepResource(this.document.system.pv, Number(target.dataset.delta));
    await this.document.update({ 'system.pv.value': value });
  }

  /** Botão de um efeito de habilidade (ação com aviso): avisa no chat. */
  static async #onUseEffect(event, target) {
    await useAbilityEffect(this.document, target.dataset.itemId, target.dataset.efeitoId);
  }

  /** Cria um ataque (arma natural) ou uma habilidade e abre a ficha do item. */
  static async #onCreateItem(event, target) {
    const { type } = target.dataset;
    if (!creatureTabForItemType(type)) return;
    const name = t(
      type === 'arma' ? 'DESORDEM.Criatura.NovoAtaque' : 'DESORDEM.Item.Novo.habilidade',
    );
    const data = { name, type, ...(type === 'arma' ? { system: { categoria: 'natural' } } : {}) };
    const [item] = await this.document.createEmbeddedDocuments('Item', [data]);
    item?.sheet.render(true);
  }

  /** Ataca: teste da perícia do ataque (DT 7) e, se acertar, cartão com o dano e o botão. */
  static async #onAttackWeapon(event, target) {
    const weapon = this.document.items.get(target.dataset.itemId);
    if (!weapon) return;
    await this.#rollWithChoices(
      event,
      {
        skillKey: weaponSkill(weapon.system),
        testKind: weaponTestKind(weapon.system),
        // Os efeitos da arma (dado extra) entram na janela só neste ataque
        weaponId: weapon.id,
        // A janela abre na DT de ataque, e não na DT padrão dos testes comuns
        dt: ATTACK_DT,
      },
      (options) => attackWithWeapon(this.document, weapon, options),
    );
  }

  /** Botão «Nova cena» (v0.23.3): passos a 0 e sem os efeitos de cena, depois de confirmar. */
  static async #onNewScene() {
    await endCreatureScene(this.document);
  }
}
