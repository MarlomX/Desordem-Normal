/**
 * Opção do mundo «Cenário» (v0.30.0): Moderno ou Idade das Trevas. Só o mestre muda (configurações
 * do sistema). As listas de cada cenário ficam em `config.js`; aqui só se lê a opção e se
 * redesenham as janelas abertas quando ela muda (em todos os clientes).
 */
import { SYSTEM_ID, CENARIOS, DEFAULT_SCENARIO, setScenario } from '../config.js';

export const SCENARIO_SETTING = 'cenario';

/** Redesenha as janelas do sistema (e os diários, que mostram os pontos de interesse) abertas. */
function rerenderApps() {
  for (const app of foundry.applications.instances.values()) {
    if (!app.rendered) continue;
    const ours = app.options?.classes?.includes(SYSTEM_ID);
    const journal = app.document?.documentName === 'JournalEntry';
    if (ours || journal) app.render();
  }
}

/** Registra a opção e os ganchos (chamar uma vez, no `init`). */
export function registerScenario() {
  game.settings.register(SYSTEM_ID, SCENARIO_SETTING, {
    name: 'DESORDEM.Cenario.Nome',
    hint: 'DESORDEM.Cenario.Dica',
    scope: 'world',
    config: true,
    type: String,
    choices: Object.fromEntries(
      Object.keys(CENARIOS).map((id) => [id, `DESORDEM.Cenario.Opcoes.${id}`]),
    ),
    default: DEFAULT_SCENARIO,
    onChange: (value) => {
      setScenario(value);
      rerenderApps();
    },
  });
  // As opções do mundo já podem ser lidas no `setup`, antes de qualquer ficha ser desenhada
  Hooks.once('setup', () => setScenario(game.settings.get(SYSTEM_ID, SCENARIO_SETTING)));
}
