export type TowerId = 'archer' | 'cannon' | 'mage' | 'frost' | 'poison' | 'lightning' | 'sniper' | 'fire';
export type DamageType = 'physical' | 'magic' | 'true';
export type ProjectileKind =
  | 'arrow'
  | 'cannonball'
  | 'orb'
  | 'ice'
  | 'poison'
  | 'bolt'
  | 'bullet'
  | 'fireball'
  | 'cluster';

export interface TowerStats {
  damage: number;
  range: number;
  /** attacks per second */
  rate: number;
  splash?: number;
  slow?: number;
  slowDuration?: number;
  dot?: number;
  dotPct?: number;
  dotDuration?: number;
  chains?: number;
  pierce?: number;
  armorPen?: number;
  magicPen?: number;
  critChance?: number;
  critMult?: number;
  execute?: number;
  freezeChance?: number;
  stunChance?: number;
  cluster?: number;
  plague?: boolean;
}

export interface TowerLevel {
  name: string;
  /** Build cost for level 0, upgrade cost for higher levels. */
  cost: number;
  desc: string;
  stats: TowerStats;
}

export interface TowerDef {
  id: TowerId;
  name: string;
  short: string;
  description: string;
  special: string;
  damageType: DamageType;
  canHitAir: boolean;
  projectile: ProjectileKind | 'instant';
  projectileSpeed: number;
  color: number;
  hotkey: string;
  levels: TowerLevel[];
}

export const TOWERS: Record<TowerId, TowerDef> = {
  archer: {
    id: 'archer',
    name: 'Archer Tower',
    short: 'Archer',
    description: 'Fast volleys of arrows. Reliable against ordinary foes and fliers.',
    special: 'Hits air',
    damageType: 'physical',
    canHitAir: true,
    projectile: 'arrow',
    projectileSpeed: 620,
    color: 0x6fbf4a,
    hotkey: '1',
    levels: [
      { name: 'Archer Post', cost: 70, desc: 'Basic archers.', stats: { damage: 9, range: 140, rate: 1.6 } },
      { name: 'Rapid Fire', cost: 90, desc: 'Archers fire much faster.', stats: { damage: 11, range: 145, rate: 2.4 } },
      { name: 'Longbow', cost: 130, desc: 'Greatly extended range.', stats: { damage: 15, range: 185, rate: 2.5 } },
      {
        name: 'Piercing Arrows',
        cost: 200,
        desc: 'Arrows pierce through 2 extra enemies and ignore half of armor.',
        stats: { damage: 22, range: 190, rate: 2.6, pierce: 2, armorPen: 0.5 },
      },
    ],
  },
  cannon: {
    id: 'cannon',
    name: 'Cannon Tower',
    short: 'Cannon',
    description: 'Lobs explosive shells that damage everything in the blast.',
    special: 'Area damage · ground only',
    damageType: 'physical',
    canHitAir: false,
    projectile: 'cannonball',
    projectileSpeed: 380,
    color: 0x8a8f99,
    hotkey: '2',
    levels: [
      { name: 'Bombard', cost: 110, desc: 'Explosive shells.', stats: { damage: 30, range: 125, rate: 0.55, splash: 55 } },
      { name: 'Heavy Explosives', cost: 140, desc: 'Much heavier payload.', stats: { damage: 50, range: 128, rate: 0.55, splash: 58 } },
      { name: 'Larger Blast Radius', cost: 180, desc: 'Blast radius greatly increased.', stats: { damage: 62, range: 132, rate: 0.58, splash: 80 } },
      {
        name: 'Cluster Bomb',
        cost: 260,
        desc: 'Shells burst into 3 secondary bomblets.',
        stats: { damage: 80, range: 138, rate: 0.6, splash: 82, cluster: 3 },
      },
    ],
  },
  mage: {
    id: 'mage',
    name: 'Mage Tower',
    short: 'Mage',
    description: 'Arcane bolts that bypass armor. Ideal against knights.',
    special: 'Magic damage · hits air',
    damageType: 'magic',
    canHitAir: true,
    projectile: 'orb',
    projectileSpeed: 460,
    color: 0x8b5cf6,
    hotkey: '3',
    levels: [
      { name: 'Apprentice Spire', cost: 120, desc: 'Arcane bolts.', stats: { damage: 26, range: 130, rate: 0.9 } },
      { name: 'Arcane Power', cost: 150, desc: 'Bolts hit far harder.', stats: { damage: 42, range: 135, rate: 0.95 } },
      {
        name: 'Magical Penetration',
        cost: 190,
        desc: 'Ignores 60% of magic resistance.',
        stats: { damage: 55, range: 140, rate: 1.0, magicPen: 0.6 },
      },
      {
        name: 'Chain Spell',
        cost: 270,
        desc: 'Bolts leap to 2 more enemies.',
        stats: { damage: 72, range: 145, rate: 1.05, magicPen: 0.6, chains: 2 },
      },
    ],
  },
  frost: {
    id: 'frost',
    name: 'Frost Tower',
    short: 'Frost',
    description: 'Ice shards that slow enemies to a crawl.',
    special: 'Slows · hits air',
    damageType: 'magic',
    canHitAir: true,
    projectile: 'ice',
    projectileSpeed: 480,
    color: 0x66d9ff,
    hotkey: '4',
    levels: [
      { name: 'Ice Totem', cost: 90, desc: 'Slows by 35%.', stats: { damage: 4, range: 120, rate: 1.1, slow: 0.35, slowDuration: 1.5 } },
      { name: 'Deep Freeze', cost: 110, desc: 'Slows by 50%.', stats: { damage: 6, range: 125, rate: 1.15, slow: 0.5, slowDuration: 1.8 } },
      {
        name: 'Extended Slow',
        cost: 140,
        desc: 'Slow lasts 3 seconds, more range.',
        stats: { damage: 8, range: 138, rate: 1.2, slow: 0.5, slowDuration: 3 },
      },
      {
        name: 'Frozen Explosion',
        cost: 210,
        desc: 'Shards shatter in an area; 15% chance to freeze solid.',
        stats: { damage: 12, range: 142, rate: 1.25, slow: 0.55, slowDuration: 3, splash: 60, freezeChance: 0.15 },
      },
    ],
  },
  poison: {
    id: 'poison',
    name: 'Poison Tower',
    short: 'Poison',
    description: 'Venom that eats away at the toughest monsters over time.',
    special: 'Damage over time · ground only',
    damageType: 'true',
    canHitAir: false,
    projectile: 'poison',
    projectileSpeed: 400,
    color: 0x7ddc3b,
    hotkey: '5',
    levels: [
      {
        name: 'Venom Vat',
        cost: 100,
        desc: 'Poison deals 8/s plus 0.5% max HP/s.',
        stats: { damage: 5, range: 125, rate: 0.8, dot: 8, dotPct: 0.005, dotDuration: 4 },
      },
      {
        name: 'Toxic Brew',
        cost: 120,
        desc: 'Stronger venom: 14/s.',
        stats: { damage: 7, range: 128, rate: 0.85, dot: 14, dotPct: 0.006, dotDuration: 4 },
      },
      {
        name: 'Lingering Venom',
        cost: 160,
        desc: 'Lasts 6s and deals 1% max HP/s.',
        stats: { damage: 9, range: 134, rate: 0.9, dot: 16, dotPct: 0.01, dotDuration: 6 },
      },
      {
        name: 'Plague',
        cost: 240,
        desc: 'Poisoned enemies spread the plague when they die.',
        stats: { damage: 12, range: 138, rate: 0.95, dot: 22, dotPct: 0.012, dotDuration: 6, plague: true },
      },
    ],
  },
  lightning: {
    id: 'lightning',
    name: 'Lightning Tower',
    short: 'Storm',
    description: 'Lightning that arcs between clustered enemies.',
    special: 'Chain hits · hits air',
    damageType: 'magic',
    canHitAir: true,
    projectile: 'instant',
    projectileSpeed: 0,
    color: 0xffe066,
    hotkey: '6',
    levels: [
      { name: 'Tesla Coil', cost: 150, desc: 'Arcs to 2 extra enemies.', stats: { damage: 22, range: 125, rate: 0.8, chains: 2 } },
      { name: 'Overcharge', cost: 170, desc: 'More voltage.', stats: { damage: 32, range: 128, rate: 0.85, chains: 2 } },
      { name: 'Arc Conductor', cost: 220, desc: 'Arcs to 4 extra enemies.', stats: { damage: 36, range: 134, rate: 0.9, chains: 4 } },
      {
        name: 'Thunderstorm',
        cost: 300,
        desc: '20% chance to stun every enemy struck.',
        stats: { damage: 45, range: 140, rate: 0.95, chains: 5, stunChance: 0.2 },
      },
    ],
  },
  sniper: {
    id: 'sniper',
    name: 'Sniper Tower',
    short: 'Sniper',
    description: 'Marksmen with enormous range and devastating single shots.',
    special: 'Huge range · hits air',
    damageType: 'physical',
    canHitAir: true,
    projectile: 'bullet',
    projectileSpeed: 1500,
    color: 0xc2410c,
    hotkey: '7',
    levels: [
      { name: 'Marksman Nest', cost: 140, desc: 'Long range, armor piercing.', stats: { damage: 70, range: 280, rate: 0.35, armorPen: 0.3 } },
      { name: 'Steady Aim', cost: 160, desc: 'Much higher damage.', stats: { damage: 110, range: 290, rate: 0.36, armorPen: 0.35 } },
      { name: 'Eagle Eye', cost: 200, desc: 'Covers nearly the whole map.', stats: { damage: 120, range: 360, rate: 0.42, armorPen: 0.4 } },
      {
        name: 'Headshot',
        cost: 280,
        desc: '25% chance of triple damage; executes non-bosses under 15% HP.',
        stats: { damage: 150, range: 370, rate: 0.45, armorPen: 0.45, critChance: 0.25, critMult: 3, execute: 0.15 },
      },
    ],
  },
  fire: {
    id: 'fire',
    name: 'Fire Tower',
    short: 'Fire',
    description: 'Fireballs that set whole groups ablaze.',
    special: 'Burning area · ground only',
    damageType: 'magic',
    canHitAir: false,
    projectile: 'fireball',
    projectileSpeed: 360,
    color: 0xff6b2c,
    hotkey: '8',
    levels: [
      {
        name: 'Brazier',
        cost: 120,
        desc: 'Fireballs ignite enemies (10/s).',
        stats: { damage: 10, range: 115, rate: 0.7, splash: 45, dot: 10, dotDuration: 3 },
      },
      {
        name: 'Hotter Flames',
        cost: 140,
        desc: 'Burn deals 18/s.',
        stats: { damage: 14, range: 118, rate: 0.72, splash: 48, dot: 18, dotDuration: 3 },
      },
      {
        name: 'Inferno',
        cost: 180,
        desc: 'Much larger blaze.',
        stats: { damage: 16, range: 125, rate: 0.75, splash: 66, dot: 20, dotDuration: 3.5 },
      },
      {
        name: 'Dragonfire',
        cost: 260,
        desc: 'Searing burn of 32/s for 4s.',
        stats: { damage: 20, range: 130, rate: 0.8, splash: 70, dot: 32, dotDuration: 4 },
      },
    ],
  },
};

export const TOWER_ORDER: TowerId[] = ['archer', 'cannon', 'mage', 'frost', 'poison', 'lightning', 'sniper', 'fire'];

export const MAX_TOWER_LEVEL = 3; // levels are 0..3 (base + 3 upgrades)

/** Fraction of invested gold refunded when selling. */
export const SELL_REFUND = 0.7;
