export type EnemyId =
  | 'goblin'
  | 'orc'
  | 'knight'
  | 'skeleton'
  | 'wolf'
  | 'troll'
  | 'darkMage'
  | 'wyvern'
  | 'demon'
  | 'dragon'
  | 'trollWarlord'
  | 'lichKing';

export type EnemyAbility = 'heal' | 'summon' | 'stomp' | 'breath';

export interface EnemyDef {
  id: EnemyId;
  name: string;
  desc: string;
  hp: number;
  /** pixels per second */
  speed: number;
  /** 0..1 reduction of physical damage */
  armor: number;
  /** 0..1 reduction of magic damage */
  magicResist: number;
  reward: number;
  livesCost: number;
  /** collision/visual radius */
  size: number;
  /** relative strength used by the wave generator budget */
  threat: number;
  /** damage per second dealt to blocking soldiers */
  attack: number;
  flying?: boolean;
  boss?: boolean;
  /** fraction of max hp regenerated per second */
  regen?: number;
  ability?: EnemyAbility;
  abilityCooldown?: number;
  color: number;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  goblin: {
    id: 'goblin', name: 'Goblin Scout', desc: 'Quick and fragile raiders.',
    hp: 40, speed: 88, armor: 0, magicResist: 0, reward: 6, livesCost: 1, size: 11, threat: 6, attack: 6, color: 0x6dbb3c,
  },
  skeleton: {
    id: 'skeleton', name: 'Skeleton', desc: 'Restless dead. Basic infantry.',
    hp: 60, speed: 58, armor: 0.1, magicResist: 0, reward: 5, livesCost: 1, size: 12, threat: 7, attack: 8, color: 0xe8e2cf,
  },
  orc: {
    id: 'orc', name: 'Orc Warrior', desc: 'Sturdy brutes with axes.',
    hp: 125, speed: 50, armor: 0.15, magicResist: 0, reward: 12, livesCost: 1, size: 14, threat: 14, attack: 14, color: 0x4f8a3a,
  },
  wolf: {
    id: 'wolf', name: 'Wolf Rider', desc: 'Very fast cavalry. Hard to pin down.',
    hp: 75, speed: 118, armor: 0, magicResist: 0.1, reward: 10, livesCost: 1, size: 14, threat: 12, attack: 12, color: 0x8b7355,
  },
  knight: {
    id: 'knight', name: 'Armored Knight', desc: 'Heavy plate shrugs off arrows and shells. Use magic.',
    hp: 190, speed: 40, armor: 0.65, magicResist: 0, reward: 18, livesCost: 1, size: 14, threat: 22, attack: 18, color: 0x9aa7b8,
  },
  darkMage: {
    id: 'darkMage', name: 'Dark Mage', desc: 'Support caster that heals nearby allies.',
    hp: 150, speed: 45, armor: 0, magicResist: 0.35, reward: 20, livesCost: 1, size: 13, threat: 24, attack: 10, color: 0x6b2fa0,
    ability: 'heal', abilityCooldown: 4,
  },
  troll: {
    id: 'troll', name: 'Troll', desc: 'Huge, slow, and regenerates.',
    hp: 520, speed: 32, armor: 0.1, magicResist: 0.1, reward: 35, livesCost: 2, size: 20, threat: 50, attack: 30, color: 0x5d7a6b,
    regen: 0.01,
  },
  wyvern: {
    id: 'wyvern', name: 'Flying Wyvern', desc: 'Flies its own route. Only anti-air towers can hit it.',
    hp: 140, speed: 66, armor: 0.05, magicResist: 0.05, reward: 16, livesCost: 1, size: 15, threat: 20, attack: 0, color: 0x2f8f83,
    flying: true,
  },
  demon: {
    id: 'demon', name: 'Demon', desc: 'Resists both physical and magical damage. Poison works well.',
    hp: 420, speed: 50, armor: 0.45, magicResist: 0.5, reward: 40, livesCost: 3, size: 17, threat: 60, attack: 40, color: 0xb91c1c,
  },
  trollWarlord: {
    id: 'trollWarlord', name: 'Troll Warlord', desc: 'BOSS · Ground stomps stun nearby towers. Regenerates.',
    hp: 3200, speed: 26, armor: 0.25, magicResist: 0.2, reward: 300, livesCost: 10, size: 30, threat: 400, attack: 90, color: 0x3f6b4f,
    boss: true, regen: 0.004, ability: 'stomp', abilityCooldown: 9,
  },
  lichKing: {
    id: 'lichKing', name: 'Lich King', desc: 'BOSS · Raises skeleton hordes. Highly magic resistant.',
    hp: 3800, speed: 28, armor: 0.15, magicResist: 0.55, reward: 400, livesCost: 12, size: 28, threat: 500, attack: 70, color: 0x4c1d95,
    boss: true, ability: 'summon', abilityCooldown: 8,
  },
  dragon: {
    id: 'dragon', name: 'Ancient Dragon', desc: 'FINAL BOSS · Fire breath disables towers. Enrages at half health.',
    hp: 9000, speed: 24, armor: 0.4, magicResist: 0.4, reward: 800, livesCost: 20, size: 36, threat: 900, attack: 150, color: 0x9f1239,
    boss: true, ability: 'breath', abilityCooldown: 7,
  },
};

export const ENEMY_ORDER: EnemyId[] = [
  'goblin', 'skeleton', 'orc', 'wolf', 'knight', 'darkMage', 'troll', 'wyvern', 'demon', 'trollWarlord', 'lichKing', 'dragon',
];
