// Emberfall Tactics — data tables: unit classes, terrain, and the three chapters.
// Everything here is plain data; the rules that read it live in board.js and state.js.

export const COLS = 12;
export const ROWS = 8;

// Terrain keyed by the single character used in each chapter's map rows.
// cost: movement points to enter (Infinity = impassable).
// cover: hit-chance penalty for a defender standing here. def: flat damage soaked.
// hit: hit-chance bonus for an attacker standing here. blocksSight: stops ranged lines.
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, cover: 0, def: 0, hit: 0, color: '#7fa653', dark: '#6d9247' },
  'f': { name: 'Pinewood', cost: 2, cover: 25, def: 1, hit: 0, color: '#4d7a44', dark: '#40673a' },
  'h': { name: 'High ground', cost: 2, cover: 10, def: 0, hit: 15, color: '#a89a5e', dark: '#94854e' },
  '~': { name: 'River', cost: Infinity, cover: 0, def: 0, hit: 0, color: '#3d7ea6', dark: '#336d8f' },
  '=': { name: 'Bridge', cost: 1, cover: 0, def: 0, hit: 0, color: '#9a7648', dark: '#84643c' },
  '#': { name: 'Ruin wall', cost: Infinity, cover: 0, def: 0, hit: 0, blocksSight: true, color: '#6b6f7a', dark: '#585c66' },
  '+': { name: 'Shrine', cost: 1, cover: 10, def: 0, hit: 0, heal: 4, color: '#c9b458', dark: '#b09e45' },
  '*': { name: 'Ember vent', cost: 1, cover: 0, def: 0, hit: 10, burn: 3, color: '#8a5a3c', dark: '#744a30' },
};

// Player classes. range is [min, max] in Manhattan tiles. ability is the special action.
export const CLASSES = {
  warden: {
    name: 'Warden', title: 'Shield of the Vale', glyph: 'W', hp: 27, move: 4, range: [1, 1],
    dmg: 9, hit: 90, crit: 5, speed: 5, color: '#3e6fb0', trim: '#d9e6f5',
    weapon: 'Oathblade', ability: 'shieldwall',
    blurb: 'Armoured front line. Shield Wall guards every adjacent ally.',
  },
  ranger: {
    name: 'Ranger', title: 'Longbow of the Pines', glyph: 'R', hp: 19, move: 4, range: [2, 3],
    dmg: 8, hit: 85, crit: 15, speed: 8, color: '#4d8a4f', trim: '#e4f2d8',
    weapon: 'Yew longbow', ability: 'piercing',
    blurb: 'Shoots over the front line. Piercing Shot ignores cover.',
  },
  lancer: {
    name: 'Lancer', title: 'Rider of the Ford', glyph: 'L', hp: 23, move: 6, range: [1, 1],
    dmg: 8, hit: 88, crit: 10, speed: 9, color: '#b07a2e', trim: '#f7e8c8',
    weapon: 'Ash lance', ability: 'charge',
    blurb: 'Fastest feet on the field. Moving 3+ tiles adds +4 charge damage.',
  },
  pyre: {
    name: 'Pyromancer', title: 'Keeper of Embers', glyph: 'P', hp: 17, move: 3, range: [1, 2],
    dmg: 10, hit: 82, crit: 10, speed: 6, color: '#b04a32', trim: '#fbe0d2',
    weapon: 'Ember staff', ability: 'nova',
    blurb: 'Fragile, devastating. Ember Nova burns a whole cross of tiles.',
  },
  cleric: {
    name: 'Cleric', title: 'Voice of the Shrine', glyph: 'C', hp: 20, move: 4, range: [1, 2],
    dmg: 6, hit: 85, crit: 5, speed: 7, color: '#8a6fb8', trim: '#eee6fb',
    weapon: 'Dawn mace', ability: 'mend', heal: 10,
    blurb: 'Mends allies for 10 HP, or smites the hollow with light.',
  },
};

// Enemy kinds. The hollow things that rang the Sunken Bell.
export const ENEMIES = {
  husk: {
    name: 'Husk', glyph: 'h', hp: 16, move: 4, range: [1, 1], dmg: 7, hit: 80, crit: 5,
    speed: 4, color: '#5c5a6e', trim: '#c9c4d8', weapon: 'Rusty cleaver',
    blurb: 'A drowned villager, still holding its tools.',
  },
  spitter: {
    name: 'Spitter', glyph: 's', hp: 14, move: 3, range: [2, 3], dmg: 7, hit: 80, crit: 10,
    speed: 6, color: '#6e7a3c', trim: '#e6ecc4', weapon: 'Bile spit',
    blurb: 'Lobs burning bile from behind the husks.',
  },
  brute: {
    name: 'Brute', glyph: 'B', hp: 30, move: 3, range: [1, 1], dmg: 11, hit: 78, crit: 5,
    speed: 3, color: '#7a3c3c', trim: '#f2d2c4', weapon: 'Bell clapper',
    blurb: 'Slow, enormous, and very hard to move.',
  },
  acolyte: {
    name: 'Acolyte', glyph: 'a', hp: 15, move: 4, range: [1, 2], dmg: 6, hit: 82, crit: 5,
    speed: 7, color: '#4c3c6e', trim: '#d8ccf2', weapon: 'Tolling chant', heal: 8,
    blurb: 'Mends the hollow and curses the living.',
  },
  bellkeeper: {
    name: 'The Bellkeeper', glyph: 'K', hp: 42, move: 3, range: [1, 2], dmg: 12, hit: 84,
    crit: 10, speed: 5, color: '#2e2a3e', trim: '#f2d98c', weapon: 'Final toll', boss: true,
    blurb: 'It rang the bell. It intends to ring it again.',
  },
};

export const ABILITIES = {
  shieldwall: { name: 'Shield Wall', cooldown: 3, text: 'Adjacent allies take 4 less damage until your next turn.' },
  piercing: { name: 'Piercing Shot', cooldown: 3, text: 'A shot that ignores cover and terrain defence, +2 damage.' },
  charge: { name: 'Charge', cooldown: 0, text: 'Passive: moving 3+ tiles before striking adds +4 damage.' },
  nova: { name: 'Ember Nova', cooldown: 3, text: 'Burn every enemy on a target tile and its neighbours for 7.' },
  mend: { name: 'Mend', cooldown: 0, text: 'Restore 10 HP to an ally within 2 tiles.' },
};

// The party: name, class, and where each chapter places them is in the chapter data.
export const PARTY = [
  { id: 'bram', name: 'Bram', cls: 'warden' },
  { id: 'sylvi', name: 'Sylvi', cls: 'ranger' },
  { id: 'tomas', name: 'Tomas', cls: 'lancer' },
  { id: 'mira', name: 'Mira', cls: 'pyre' },
  { id: 'odette', name: 'Odette', cls: 'cleric' },
];

// Three chapters, each a 12x8 map. Player starts west, the hollow hold the east.
// par: the turn count a clean clear aims for (feeds the rank).
export const CHAPTERS = [
  {
    name: 'Chapter 1 — The Ford at Dusk',
    objective: 'Defeat every hollow thing east of the river.',
    par: 7,
    map: [
      '....ff..f...',
      '.f...~~..h..',
      '....f~~.f...',
      '..h..==..#..',
      '.....==..f..',
      '.f...~~.....',
      '....h~~..f..',
      '...+.ff..h..',
    ],
    partyAt: [[1, 3], [0, 2], [1, 5], [0, 4], [0, 6]],
    foes: [
      { kind: 'husk', at: [8, 2] }, { kind: 'husk', at: [9, 4] },
      { kind: 'spitter', at: [10, 3] }, { kind: 'husk', at: [8, 5] },
      { kind: 'acolyte', at: [10, 5] },
    ],
  },
  {
    name: 'Chapter 2 — Ruins of the Tollhouse',
    objective: 'Break the tollhouse guard. Mind the ember vents.',
    par: 8,
    map: [
      '.ff..#...f..',
      '....#..h....',
      '.h..#.*..f..',
      '....##......',
      '..f.....*#..',
      '.....h..#...',
      '.f..*...#.f.',
      '...+....h...',
    ],
    partyAt: [[1, 3], [0, 2], [1, 5], [0, 4], [0, 6]],
    foes: [
      { kind: 'husk', at: [7, 2] }, { kind: 'brute', at: [8, 4] },
      { kind: 'spitter', at: [10, 2] }, { kind: 'spitter', at: [10, 6] },
      { kind: 'husk', at: [7, 5] }, { kind: 'acolyte', at: [9, 4] },
    ],
  },
  {
    name: 'Chapter 3 — The Sunken Bell',
    objective: 'Silence the Bellkeeper before the final toll.',
    par: 9,
    map: [
      '..f...~~.f..',
      '....h.~~....',
      '.#....==..h.',
      '...f..==.#..',
      '..h...~~....',
      '....*.~~.f..',
      '.f....==....',
      '...+..~~..h.',
    ],
    partyAt: [[1, 3], [0, 2], [1, 5], [0, 4], [0, 6]],
    foes: [
      { kind: 'husk', at: [8, 1] }, { kind: 'brute', at: [8, 4] },
      { kind: 'spitter', at: [10, 2] }, { kind: 'acolyte', at: [10, 5] },
      { kind: 'husk', at: [8, 6] }, { kind: 'bellkeeper', at: [10, 3] },
    ],
  },
];

export const TUTORIAL = [
  'Click a hero — blue tiles are where they can move.',
  'Click a blue tile to move, then click a red-ringed foe to strike.',
  'Hover any foe to preview damage, hit chance and the counterattack.',
  'Forest and high ground protect you. Bridges are chokepoints — hold them.',
  'Every hero acts once, then press END TURN (or E) and the hollow reply.',
  'Abilities (Q) recharge over turns. Odette mends; Mira burns whole crosses.',
  'Press D to see every tile the enemy threatens next turn.',
];
