/**
 * Patamar do personagem pelo nível e o bônus que ele dá no d20 das tabelas de lesão e de trauma.
 * Lógica pura, sem dependência do Foundry.
 */

/** Maior nível de cada patamar, do iniciante (bônus 0) ao lenda (bônus +3). */
const TIER_MAX_LEVELS = Object.freeze([2, 5, 8, 10]);

/**
 * Bônus somado ao d20 das tabelas: níveis 1–2 +0, 3–5 +1, 6–8 +2, 9–10 +3. Sem nível (criaturas)
 * vale 0; acima de 10 conta como 10.
 * @param {number} [level]
 */
export function tableTierBonus(level) {
  const value = Number(level);
  if (!Number.isFinite(value)) return 0;
  const tier = TIER_MAX_LEVELS.findIndex((max) => value <= max);
  return tier === -1 ? TIER_MAX_LEVELS.length - 1 : tier;
}
