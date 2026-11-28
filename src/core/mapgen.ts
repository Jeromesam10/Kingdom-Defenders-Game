import type { MapDef, MapTheme } from './data/maps';
import type { Path } from './Path';
import { Rng } from './rng';
import { PlacementGrid } from './systems';

export type DecorKind =
  | 'tree'
  | 'pine'
  | 'snowpine'
  | 'deadtree'
  | 'rock'
  | 'boulder'
  | 'crystal'
  | 'flower'
  | 'bush'
  | 'mushroom'
  | 'lavarock'
  | 'bones'
  | 'grass'
  | 'icecrystal'
  | 'obsidian';

export interface Decor {
  x: number;
  y: number;
  kind: DecorKind;
  scale: number;
  blocking: boolean;
}

const BLOCKING: Record<MapTheme, DecorKind[]> = {
  grass: ['tree', 'tree', 'boulder', 'bush'],
  forest: ['pine', 'pine', 'tree', 'pine', 'boulder'],
  snow: ['snowpine', 'snowpine', 'boulder', 'icecrystal'],
  volcano: ['lavarock', 'deadtree', 'obsidian', 'boulder'],
  dragon: ['crystal', 'obsidian', 'deadtree', 'lavarock'],
};

const SCATTER: Record<MapTheme, DecorKind[]> = {
  grass: ['flower', 'flower', 'grass', 'grass', 'rock', 'bush', 'mushroom'],
  forest: ['mushroom', 'grass', 'grass', 'rock', 'bush', 'flower'],
  snow: ['rock', 'grass', 'icecrystal', 'rock'],
  volcano: ['rock', 'bones', 'rock', 'grass'],
  dragon: ['bones', 'rock', 'crystal', 'grass'],
};

const BORDER: Record<MapTheme, DecorKind[]> = {
  grass: ['tree', 'tree', 'bush', 'boulder'],
  forest: ['pine', 'pine', 'pine', 'tree'],
  snow: ['snowpine', 'snowpine', 'boulder'],
  volcano: ['deadtree', 'lavarock', 'obsidian'],
  dragon: ['obsidian', 'crystal', 'deadtree'],
};

/**
 * Deterministically generates decorations for a map. Some decorations block building
 * (trees, boulders, crystals) and are returned as blocked cells for the placement grid.
 */
export function generateDecor(map: MapDef, base: PlacementGrid, paths: Path[]): { blocked: Set<number>; decor: Decor[] } {
  const rng = new Rng(map.seed);
  const blocked = new Set<number>();
  const decor: Decor[] = [];

  const cells = base.buildableCells();
  for (const c of cells) {
    if (rng.chance(map.obstacleDensity)) {
      // keep at least some open space next to the road
      const center = PlacementGrid.center(c.cx, c.cy);
      const nearRoad = paths.some((p) => p.distanceTo(center) < 70);
      if (nearRoad && rng.chance(0.6)) continue;
      blocked.add(PlacementGrid.key(c.cx, c.cy));
      decor.push({
        x: center.x + rng.range(-4, 4),
        y: center.y + rng.range(-2, 6),
        kind: rng.pick(BLOCKING[map.theme]),
        scale: rng.range(0.85, 1.15),
        blocking: true,
      });
    }
  }

  const farFromRoad = (x: number, y: number, d: number) => paths.every((p) => p.distanceTo({ x, y }) > d);
  const farFromCastle = (x: number, y: number) => Math.abs(x - map.castle.x) > 95 || Math.abs(y - map.castle.y) > 90;

  // Non-blocking scatter (flowers, grass, pebbles) everywhere off the road.
  const scatterCount = map.theme === 'forest' ? 170 : 140;
  for (let i = 0; i < scatterCount; i++) {
    const x = rng.range(10, 1270);
    const y = rng.range(10, 710);
    if (!farFromRoad(x, y, 34) || !farFromCastle(x, y)) continue;
    const { cx, cy } = PlacementGrid.cellAt(x, y);
    if (blocked.has(PlacementGrid.key(cx, cy))) continue;
    if (map.pools?.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 6)) continue;
    decor.push({ x, y, kind: rng.pick(SCATTER[map.theme]), scale: rng.range(0.7, 1.2), blocking: false });
  }

  // Dense border foliage in the UI bands and screen edges (purely visual).
  for (let i = 0; i < 70; i++) {
    const top = rng.chance(0.5);
    const x = rng.range(0, 1280);
    const y = top ? rng.range(-10, 46) : rng.range(650, 735);
    if (!farFromRoad(x, y, 40) || !farFromCastle(x, y)) continue;
    if (map.river && map.river.points.some((p, idx, arr) => idx < arr.length - 1 && Math.abs(p.x - x) < 40)) continue;
    decor.push({ x, y, kind: rng.pick(BORDER[map.theme]), scale: rng.range(0.9, 1.35), blocking: false });
  }

  decor.sort((a, b) => a.y - b.y);
  return { blocked, decor };
}
