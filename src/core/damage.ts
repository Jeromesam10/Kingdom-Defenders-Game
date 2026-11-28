import type { DamageType } from './data/towers';

/**
 * Applies armor / magic resistance. Penetration values reduce the effective resistance.
 * Always returns at least 1 damage for any positive hit so nothing is fully immune.
 */
export function computeDamage(
  base: number,
  type: DamageType,
  armor: number,
  magicResist: number,
  armorPen = 0,
  magicPen = 0,
): number {
  if (base <= 0) return 0;
  let mult = 1;
  if (type === 'physical') mult = 1 - armor * (1 - armorPen);
  else if (type === 'magic') mult = 1 - magicResist * (1 - magicPen);
  return Math.max(1, base * mult);
}
