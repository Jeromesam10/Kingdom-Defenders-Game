import type { Vec } from '../math';
import type { EnemyId } from './enemies';

export type MapTheme = 'grass' | 'forest' | 'snow' | 'volcano' | 'dragon';

export interface Circle {
  x: number;
  y: number;
  r: number;
}

export interface MapDef {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  difficulty: 'Beginner' | 'Medium' | 'Hard' | 'Advanced' | 'Expert';
  difficultyStars: number;
  theme: MapTheme;
  description: string;
  /** One or more ground routes. Each ends at the castle gate. */
  paths: Vec[][];
  /** Route used by flying enemies. */
  airPath: Vec[];
  castle: Vec;
  startingGold: number;
  lives: number;
  waveCount: number;
  /** Enemies introduced in order for the wave generator. */
  enemyPool: EnemyId[];
  airPool: EnemyId[];
  miniBoss?: EnemyId;
  boss: EnemyId;
  difficultyMult: number;
  /** A river / lava flow that blocks building. */
  river?: { points: Vec[]; width: number };
  /** Lakes / lava pools that block building. */
  pools?: Circle[];
  /** Fraction of buildable cells covered by blocking rocks/trees. */
  obstacleDensity: number;
  seed: number;
  /** Position on the level-select world map. */
  node: Vec;
}

export const MAPS: MapDef[] = [
  {
    id: 'green-valley',
    index: 0,
    name: 'Green Valley',
    subtitle: 'The Border Meadows',
    difficulty: 'Beginner',
    difficultyStars: 1,
    theme: 'grass',
    description: 'Goblin raiders pour through the peaceful meadows. Hold the winding road and protect Highkeep.',
    paths: [
      [
        { x: -40, y: 180 }, { x: 260, y: 180 }, { x: 260, y: 440 }, { x: 560, y: 440 },
        { x: 560, y: 200 }, { x: 860, y: 200 }, { x: 860, y: 480 }, { x: 1130, y: 480 },
      ],
    ],
    airPath: [{ x: -40, y: 360 }, { x: 600, y: 320 }, { x: 1130, y: 470 }],
    castle: { x: 1190, y: 470 },
    startingGold: 300,
    lives: 20,
    waveCount: 20,
    enemyPool: ['goblin', 'skeleton', 'orc', 'wolf', 'knight'],
    airPool: ['wyvern'],
    miniBoss: 'troll',
    boss: 'trollWarlord',
    difficultyMult: 0.85,
    river: { points: [{ x: 700, y: 40 }, { x: 720, y: 300 }, { x: 680, y: 560 }, { x: 720, y: 760 }], width: 46 },
    pools: [{ x: 120, y: 520, r: 60 }],
    obstacleDensity: 0.06,
    seed: 1101,
    node: { x: 230, y: 470 },
  },
  {
    id: 'dark-forest',
    index: 1,
    name: 'Dark Forest',
    subtitle: 'Whispering Woods',
    difficulty: 'Medium',
    difficultyStars: 2,
    theme: 'forest',
    description: 'Dense trees leave few places to build. The road twists back on itself again and again.',
    paths: [
      [
        { x: -40, y: 560 }, { x: 200, y: 560 }, { x: 200, y: 140 }, { x: 420, y: 140 }, { x: 420, y: 520 },
        { x: 660, y: 520 }, { x: 660, y: 140 }, { x: 900, y: 140 }, { x: 900, y: 400 }, { x: 1130, y: 400 },
      ],
    ],
    airPath: [{ x: -40, y: 120 }, { x: 640, y: 330 }, { x: 1130, y: 390 }],
    castle: { x: 1190, y: 390 },
    startingGold: 320,
    lives: 20,
    waveCount: 20,
    enemyPool: ['goblin', 'skeleton', 'wolf', 'orc', 'darkMage', 'knight', 'troll'],
    airPool: ['wyvern'],
    miniBoss: 'troll',
    boss: 'lichKing',
    difficultyMult: 1.0,
    pools: [{ x: 1040, y: 580, r: 50 }],
    obstacleDensity: 0.16,
    seed: 2202,
    node: { x: 470, y: 330 },
  },
  {
    id: 'frozen-mountains',
    index: 2,
    name: 'Frozen Mountains',
    subtitle: 'The Icebound Pass',
    difficulty: 'Hard',
    difficultyStars: 3,
    theme: 'snow',
    description: 'Two mountain passes converge before the citadel. Split your defenses wisely.',
    paths: [
      [
        { x: -40, y: 140 }, { x: 300, y: 140 }, { x: 300, y: 330 }, { x: 640, y: 330 }, { x: 820, y: 330 },
        { x: 820, y: 560 }, { x: 1000, y: 560 }, { x: 1000, y: 220 }, { x: 1130, y: 220 },
      ],
      [
        { x: -40, y: 560 }, { x: 240, y: 560 }, { x: 240, y: 460 }, { x: 520, y: 460 }, { x: 520, y: 330 },
        { x: 640, y: 330 }, { x: 820, y: 330 }, { x: 820, y: 560 }, { x: 1000, y: 560 }, { x: 1000, y: 220 }, { x: 1130, y: 220 },
      ],
    ],
    airPath: [{ x: -40, y: 340 }, { x: 640, y: 160 }, { x: 1130, y: 220 }],
    castle: { x: 1190, y: 215 },
    startingGold: 400,
    lives: 20,
    waveCount: 20,
    enemyPool: ['skeleton', 'wolf', 'orc', 'knight', 'darkMage', 'troll', 'demon'],
    airPool: ['wyvern'],
    miniBoss: 'troll',
    boss: 'lichKing',
    difficultyMult: 0.9,
    pools: [{ x: 660, y: 560, r: 62 }, { x: 120, y: 350, r: 46 }],
    obstacleDensity: 0.08,
    seed: 3303,
    node: { x: 770, y: 200 },
  },
  {
    id: 'volcanic-lands',
    index: 3,
    name: 'Volcanic Lands',
    subtitle: 'The Ashen Wastes',
    difficulty: 'Advanced',
    difficultyStars: 4,
    theme: 'volcano',
    description: 'Rivers of lava scar the land. Demons march along a long serpentine road.',
    paths: [
      [
        { x: 1320, y: 120 }, { x: 300, y: 120 }, { x: 300, y: 300 }, { x: 1000, y: 300 },
        { x: 1000, y: 480 }, { x: 170, y: 480 },
      ],
    ],
    airPath: [{ x: 1320, y: 420 }, { x: 640, y: 560 }, { x: 170, y: 480 }],
    castle: { x: 105, y: 470 },
    startingGold: 450,
    lives: 20,
    waveCount: 20,
    enemyPool: ['orc', 'wolf', 'knight', 'darkMage', 'troll', 'demon'],
    airPool: ['wyvern'],
    miniBoss: 'lichKing',
    boss: 'trollWarlord',
    difficultyMult: 1.35,
    river: { points: [{ x: 1180, y: 760 }, { x: 1150, y: 560 }, { x: 1200, y: 360 }, { x: 1160, y: 180 }, { x: 1210, y: -40 }], width: 40 },
    pools: [{ x: 640, y: 590, r: 55 }, { x: 140, y: 230, r: 52 }],
    obstacleDensity: 0.07,
    seed: 4404,
    node: { x: 1000, y: 420 },
  },
  {
    id: 'dragon-kingdom',
    index: 4,
    name: 'Dragon Kingdom',
    subtitle: 'Throne of Ash',
    difficulty: 'Expert',
    difficultyStars: 5,
    theme: 'dragon',
    description: 'The Ancient Dragon awakens. Two armies converge on your last fortress. This is the final stand.',
    paths: [
      [
        { x: -40, y: 130 }, { x: 360, y: 130 }, { x: 360, y: 330 }, { x: 150, y: 330 }, { x: 150, y: 560 },
        { x: 560, y: 560 }, { x: 560, y: 420 }, { x: 900, y: 420 }, { x: 900, y: 580 }, { x: 1135, y: 580 },
      ],
      [
        { x: 920, y: -40 }, { x: 920, y: 170 }, { x: 640, y: 170 }, { x: 640, y: 290 }, { x: 1040, y: 290 },
        { x: 1040, y: 580 }, { x: 1135, y: 580 },
      ],
    ],
    airPath: [{ x: -40, y: 420 }, { x: 600, y: 250 }, { x: 1135, y: 565 }],
    castle: { x: 1195, y: 570 },
    startingGold: 650,
    lives: 20,
    waveCount: 20,
    enemyPool: ['orc', 'wolf', 'knight', 'darkMage', 'troll', 'demon', 'skeleton'],
    airPool: ['wyvern'],
    miniBoss: 'trollWarlord',
    boss: 'dragon',
    difficultyMult: 1.1,
    pools: [{ x: 1150, y: 200, r: 60 }, { x: 330, y: 450, r: 40 }],
    obstacleDensity: 0.07,
    seed: 5505,
    node: { x: 1130, y: 160 },
  },
];

export function getMap(id: string): MapDef {
  const m = MAPS.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown map ${id}`);
  return m;
}
