import type { TowerId } from './towers';

// ---------------------------------------------------------------- Abilities
export type AbilityId = 'meteor' | 'heal' | 'freeze' | 'reinforce';

export interface AbilityDef {
  id: AbilityId;
  name: string;
  desc: string;
  cooldown: number;
  cost: number;
  targeted: boolean;
  hotkey: string;
  color: number;
}

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  meteor: {
    id: 'meteor', name: 'Meteor Strike', desc: 'Call down a meteor dealing 380 damage in a wide area.',
    cooldown: 40, cost: 60, targeted: true, hotkey: 'Q', color: 0xff7a1a,
  },
  heal: {
    id: 'heal', name: 'Healing Spell', desc: 'Restore 5 castle lives (up to your starting lives).',
    cooldown: 60, cost: 100, targeted: false, hotkey: 'W', color: 0x5eea8a,
  },
  freeze: {
    id: 'freeze', name: 'Freeze Spell', desc: 'Freeze every enemy for 4s (bosses 1.5s).',
    cooldown: 45, cost: 80, targeted: false, hotkey: 'E', color: 0x7dd3fc,
  },
  reinforce: {
    id: 'reinforce', name: 'Reinforcements', desc: 'Summon 3 soldiers on the road who block and fight for 15s.',
    cooldown: 25, cost: 40, targeted: true, hotkey: 'R', color: 0xfacc15,
  },
};

export const ABILITY_ORDER: AbilityId[] = ['meteor', 'heal', 'freeze', 'reinforce'];

export const METEOR = { radius: 105, damage: 380, delay: 0.85 };
export const HEAL_AMOUNT = 5;
export const FREEZE = { duration: 4, bossDuration: 1.5 };
export const REINFORCE = { count: 3, hp: 140, dps: 16, duration: 15, maxPathDistance: 90 };

// ---------------------------------------------------------------- Perks (spend stars)
export type PerkId = 'gold' | 'lives' | 'discount' | 'cooldown';

export interface PerkDef {
  id: PerkId;
  name: string;
  desc: string;
  costs: number[];
  perRank: number;
}

export const PERKS: Record<PerkId, PerkDef> = {
  gold: { id: 'gold', name: 'Royal Treasury', desc: '+40 starting gold per rank', costs: [1, 2, 3], perRank: 40 },
  lives: { id: 'lives', name: 'Stone Walls', desc: '+2 castle lives per rank', costs: [1, 2, 3], perRank: 2 },
  discount: { id: 'discount', name: 'Guild Masons', desc: '-5% tower & upgrade costs per rank', costs: [2, 3, 4], perRank: 0.05 },
  cooldown: { id: 'cooldown', name: 'Arcane Academy', desc: '-10% ability cooldowns per rank', costs: [1, 2, 3], perRank: 0.1 },
};

export const PERK_ORDER: PerkId[] = ['gold', 'lives', 'discount', 'cooldown'];

export type PerkLevels = Record<PerkId, number>;

export const NO_PERKS: PerkLevels = { gold: 0, lives: 0, discount: 0, cooldown: 0 };

// ---------------------------------------------------------------- Challenges
export interface ChallengeDef {
  id: string;
  name: string;
  desc: string;
  mapId: string;
  startingGold: number;
  lives: number;
  waveCount: number;
  allowedTowers?: TowerId[];
  maxTowers?: number;
  noSelling?: boolean;
  noAbilities?: boolean;
  reward: number; // xp
}

export const CHALLENGES: ChallengeDef[] = [
  {
    id: 'iron-budget', name: 'Iron Budget', mapId: 'green-valley',
    desc: 'Only 160 starting gold and no selling. Survive 15 waves.',
    startingGold: 160, lives: 20, waveCount: 15, noSelling: true, reward: 300,
  },
  {
    id: 'glass-castle', name: 'Glass Castle', mapId: 'green-valley',
    desc: 'A single life. Not one enemy may pass. 12 waves.',
    startingGold: 350, lives: 1, waveCount: 12, reward: 350,
  },
  {
    id: 'elementalist', name: 'Elementalist', mapId: 'dark-forest',
    desc: 'Only Mage, Frost, Lightning and Fire towers. 15 waves.',
    startingGold: 360, lives: 15, waveCount: 15, allowedTowers: ['mage', 'frost', 'lightning', 'fire'], reward: 400,
  },
  {
    id: 'six-towers', name: 'Six Pillars', mapId: 'frozen-mountains',
    desc: 'Build at most 6 towers. No special abilities. 15 waves.',
    startingGold: 500, lives: 20, waveCount: 15, maxTowers: 6, noAbilities: true, reward: 500,
  },
  {
    id: 'marksmen', name: 'Marksmen Only', mapId: 'volcanic-lands',
    desc: 'Only Archer and Sniper towers. 12 waves.',
    startingGold: 450, lives: 20, waveCount: 12, allowedTowers: ['archer', 'sniper'], reward: 500,
  },
];

// ---------------------------------------------------------------- Achievements
export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  xp: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_blood', name: 'First Blood', desc: 'Defeat your first enemy.', icon: 'sword', xp: 25 },
  { id: 'tower_master', name: 'Tower Master', desc: 'Upgrade a tower to its maximum level.', icon: 'tower', xp: 75 },
  { id: 'perfect_defense', name: 'Perfect Defense', desc: 'Win a map without losing a single life.', icon: 'shield', xp: 200 },
  { id: 'boss_slayer', name: 'Boss Slayer', desc: 'Defeat a boss.', icon: 'skull', xp: 150 },
  { id: 'wave_survivor', name: 'Wave Survivor', desc: 'Survive 20 waves in a single game.', icon: 'wave', xp: 120 },
  { id: 'economy_expert', name: 'Economy Expert', desc: 'Hold 2,000 gold at once.', icon: 'coin', xp: 100 },
  { id: 'no_escape', name: 'No Escape', desc: 'Defeat 1,000 enemies in total.', icon: 'cross', xp: 150 },
  { id: 'kingdom_guardian', name: 'Kingdom Guardian', desc: 'Complete 3 campaign maps.', icon: 'crown', xp: 200 },
  { id: 'endless_champion', name: 'Endless Champion', desc: 'Reach wave 30 in Endless Mode.', icon: 'infinity', xp: 300 },
  { id: 'campaign_hero', name: 'Campaign Hero', desc: 'Complete every campaign map.', icon: 'star', xp: 500 },
  { id: 'architect', name: 'Grand Architect', desc: 'Build all 8 tower types in one game.', icon: 'hammer', xp: 100 },
  { id: 'spellcaster', name: 'Spellcaster', desc: 'Use all 4 special abilities in one game.', icon: 'spark', xp: 80 },
];
