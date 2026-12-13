// Venues, opponents, courses and the League.

export function makeCourse(venue, format = 'short') {
  const W = venue.W, L = venue.L;
  const cx = W * 0.25, cz = L * 0.3, mz = L * 0.171;
  // Physical hoops (north = -z)
  const hoops = [
    { x: -cx, z: cz },   // 0: SW  (hoop 1)
    { x: cx, z: cz },    // 1: SE  (hoop 2)
    { x: cx, z: -cz },   // 2: NE  (hoop 3)
    { x: -cx, z: -cz },  // 3: NW  (hoop 4)
    { x: 0, z: -mz },    // 4: centre north (hoop 5)
    { x: 0, z: mz },     // 5: centre south (hoop 6)
  ];
  const N = -1, S = 1;
  const first = [
    { hoop: 0, dir: N, name: '1' },
    { hoop: 1, dir: N, name: '2' },
    { hoop: 2, dir: S, name: '3' },
    { hoop: 3, dir: S, name: '4' },
    { hoop: 4, dir: S, name: '5' },
    { hoop: 5, dir: N, name: '6' },
  ];
  const back = [
    { hoop: 1, dir: S, name: '1-B' },
    { hoop: 0, dir: S, name: '2-B' },
    { hoop: 3, dir: N, name: '3-B' },
    { hoop: 2, dir: N, name: '4-B' },
    { hoop: 4, dir: N, name: 'PEN' },
    { hoop: 5, dir: S, name: 'ROV' },
  ];
  const seq = format === 'full' ? first.concat(back) : format === 'mini' ? first.slice(0, 3) : first;
  const yard = Math.min(0.9144, W * 0.04);
  return {
    W, L,
    hoops, seq,
    halfGap: venue.gap / 2,
    uprightR: 0.009,
    peg: { x: 0, z: 0, r: 0.019 },
    margin: Math.max(1.2, W * 0.05),
    yard,
    rollDecel: venue.decel,
    rollDrag: 0.035,
    undulation: venue.undulation,
    seed: venue.seed,
    start: { x: -cx, z: L / 2 - yard },
  };
}

// ---------- Characters ----------
// look: {skin, hair, hairStyle, top, topStyle, trousers, hat, hatColor, beard, glasses, coat}
export const CHARACTERS = {
  player: {
    id: 'player', name: 'You', short: 'YOU', title: 'The Challenger',
    look: { skin: '#e8b48c', hair: '#3b2a1c', hairStyle: 'short', top: '#f4f1e6', vest: '#2f5fd0', trousers: '#f1eee4', hat: 'panama', hatColor: '#e9dcb0' },
  },
  pip: {
    id: 'pip', name: 'Rev. Pip Haversham', short: 'REV. PIP', title: 'The Vicar of Pemberton',
    bio: 'Plays every shot with a prayer. Most of them go unanswered.',
    look: { skin: '#f0c5a5', hair: '#d9d4cc', hairStyle: 'bald', top: '#1c1c22', collar: true, trousers: '#26262c', hat: null, glasses: '#c8c8c8' },
    skill: 0.15,
  },
  mabel: {
    id: 'mabel', name: 'Mabel Crumpet', short: 'MABEL', title: 'Village Fete Champion',
    bio: 'Seventy-eight years old. Undefeated at the 1994 Little Wickham fete.',
    look: { skin: '#f2c9b0', hair: '#e4e0ea', hairStyle: 'bun', top: '#c7a3d8', trousers: '#f1eee4', hat: 'sunhat', hatColor: '#f2e7c9', skirt: true },
    skill: 0.25,
  },
  nigel: {
    id: 'nigel', name: 'Nigel Spoon', short: 'NIGEL', title: 'Allotment Society Treasurer',
    bio: 'Measures every hoop with a pocket ruler. Twice.',
    look: { skin: '#e3ad86', hair: '#a85a2a', hairStyle: 'side', top: '#f4f1e6', vest: '#7a8a3a', trousers: '#f1eee4', hat: 'cap', hatColor: '#6b5a3a', glasses: '#333' },
    skill: 0.33,
  },
  barnaby: {
    id: 'barnaby', name: 'Col. Barnaby Thwaite', short: 'COLONEL', title: 'Retired, Allegedly',
    bio: 'Treats every roquet like a cavalry charge. Moustache insured for £40k.',
    look: { skin: '#e9a98a', hair: '#bcbcbc', hairStyle: 'short', top: '#f4f1e6', vest: '#8a1d2c', trousers: '#f1eee4', hat: 'panama', hatColor: '#efe4c0', moustache: '#d0d0d0' },
    skill: 0.45,
  },
  delphine: {
    id: 'delphine', name: 'Delphine Okoro', short: 'DELPHINE', title: 'The Saltmarsh Sniper',
    bio: 'Roquets from 30 yards. Does not smile until the peg-out.',
    look: { skin: '#7a4a2c', hair: '#1a1210', hairStyle: 'puff', top: '#f4f1e6', vest: '#1f7a6a', trousers: '#f1eee4', hat: null },
    skill: 0.55,
  },
  hugo: {
    id: 'hugo', name: "Hugo 'Hoopsmith' Vance", short: 'HUGO', title: 'The Hoopsmith',
    bio: 'Has never wired a hoop. Has never been invited to a party.',
    look: { skin: '#f1c19c', hair: '#e8c25a', hairStyle: 'swoop', top: '#f4f1e6', vest: '#d98a1f', trousers: '#f1eee4', hat: null },
    skill: 0.64,
  },
  sofia: {
    id: 'sofia', name: 'Sofia Marchetti', short: 'SOFIA', title: 'Il Martello',
    bio: 'Three-time Continental champion. Her split shots have split marriages.',
    look: { skin: '#d9a07a', hair: '#2a1a14', hairStyle: 'long', top: '#f4f1e6', vest: '#2a8a3a', trousers: '#f1eee4', hat: 'visor', hatColor: '#f4f1e6' },
    skill: 0.74,
  },
  dex: {
    id: 'dex', name: 'Dex Kowalski', short: 'DEX', title: 'The Floodlight Phantom',
    bio: 'Only plays after dark. Nobody knows his handicap. Nobody asks.',
    look: { skin: '#e6b08c', hair: '#151515', hairStyle: 'spiky', top: '#2a2a33', vest: null, trousers: '#1d1d24', hat: null, shades: true },
    skill: 0.84,
  },
  thomas: {
    id: 'thomas', name: 'Thomas Ivey', short: 'T. IVEY', title: 'The Commissioner',
    bio: 'Founder, owner and undisputed champion of the Pro Croquet League. Has not lost on his own lawn. Ever.',
    look: {
      skin: '#e6b294', hair: '#5a4130', hairStyle: 'ivey', hairSide: '#7d7268',
      top: '#141417', coat: true, shirt: '#2a2a2e', trousers: '#1b1b1f',
      beard: '#8a8078', beardDark: '#4a3a30', glasses: '#5a3420', rectGlasses: true, hat: null,
    },
    skill: 0.95,
    boss: true,
  },
};

// ---------- Venues ----------
// time: morning|noon|afternoon|overcast|golden|night|sunset
export const VENUES = {
  vicarage: { id: 'vicarage', name: 'Pemberton Vicarage', W: 14, L: 17.5, gap: 0.24, decel: 0.78, undulation: 0.03, seed: 1.3, time: 'morning', crowd: 6, building: 'church' },
  wickham: { id: 'wickham', name: 'Little Wickham Green', W: 15, L: 18.75, gap: 0.23, decel: 0.72, undulation: 0.025, seed: 4.1, time: 'noon', crowd: 10, building: 'pub' },
  foxglove: { id: 'foxglove', name: 'Foxglove Allotments', W: 16, L: 20, gap: 0.22, decel: 0.7, undulation: 0.04, seed: 2.2, time: 'overcast', crowd: 8, building: 'shed' },
  ashcombe: { id: 'ashcombe', name: 'Ashcombe Lawn Club', W: 20, L: 25, gap: 0.18, decel: 0.62, undulation: 0.02, seed: 7.7, time: 'afternoon', crowd: 18, building: 'clubhouse' },
  saltmarsh: { id: 'saltmarsh', name: 'Saltmarsh C.C.', W: 21, L: 26.25, gap: 0.17, decel: 0.58, undulation: 0.03, seed: 3.3, time: 'overcast', crowd: 16, building: 'clubhouse' },
  kestrel: { id: 'kestrel', name: 'Kestrel Park', W: 22, L: 27.5, gap: 0.16, decel: 0.55, undulation: 0.02, seed: 5.5, time: 'golden', crowd: 22, building: 'pavilion' },
  larkspur: { id: 'larkspur', name: 'Royal Larkspur', W: 25.6, L: 32, gap: 0.14, decel: 0.5, undulation: 0.012, seed: 9.1, time: 'afternoon', crowd: 34, building: 'pavilion' },
  gilded: { id: 'gilded', name: 'The Gilded Mallet', W: 25.6, L: 32, gap: 0.135, decel: 0.48, undulation: 0.015, seed: 6.6, time: 'night', crowd: 34, building: 'clubhouse' },
  ivey: { id: 'ivey', name: 'Ivey Estate', W: 25.6, L: 32, gap: 0.13, decel: 0.46, undulation: 0.018, seed: 8.8, time: 'sunset', crowd: 40, building: 'manor' },
};

export const TIERS = [
  {
    id: 'garden', name: 'Garden Party Circuit', blurb: 'Small lawns. Generous hoops. Lemon drizzle.',
    events: [
      { venue: 'vicarage', opp: 'pip', goal: { type: 'margin', n: 2, text: 'Win by 2+ hoops' }, goal2: { type: 'longhoop', n: 3, text: 'Run a hoop from 3m+' } },
      { venue: 'wickham', opp: 'mabel', goal: { type: 'roquets', n: 2, text: 'Make 2 roquets' }, goal2: { type: 'turns', n: 14, text: 'Win in under 14 turns' } },
      { venue: 'foxglove', opp: 'nigel', goal: { type: 'longhoop', n: 4, text: 'Run a hoop from 4m+' }, goal2: { type: 'margin', n: 3, text: 'Win by 3+ hoops' } },
    ],
  },
  {
    id: 'county', name: 'County League', blurb: 'Proper lawns. Tighter hoops. Sharper elbows.',
    events: [
      { venue: 'ashcombe', opp: 'barnaby', goal: { type: 'roquets', n: 2, text: 'Make 2 roquets' }, goal2: { type: 'break', n: 2, text: 'Run 2 hoops in one turn' } },
      { venue: 'saltmarsh', opp: 'delphine', goal: { type: 'longroquet', n: 7, text: 'Roquet from 7m+' }, goal2: { type: 'margin', n: 3, text: 'Win by 3+ hoops' } },
      { venue: 'kestrel', opp: 'hugo', goal: { type: 'longhoop', n: 5, text: 'Run a hoop from 5m+' }, goal2: { type: 'break', n: 2, text: 'Run 2 hoops in one turn' } },
    ],
  },
  {
    id: 'pro', name: 'Pro Championship', blurb: 'Full-size lawns. Championship hoops. Television.',
    events: [
      { venue: 'larkspur', opp: 'sofia', goal: { type: 'break', n: 2, text: 'Run 2 hoops in one turn' }, goal2: { type: 'longroquet', n: 10, text: 'Roquet from 10m+' } },
      { venue: 'gilded', opp: 'dex', goal: { type: 'margin', n: 3, text: 'Win by 3+ hoops' }, goal2: { type: 'longhoop', n: 6, text: 'Run a hoop from 6m+' } },
      { venue: 'ivey', opp: 'thomas', goal: { type: 'break', n: 3, text: 'Run 3 hoops in one turn' }, goal2: { type: 'margin', n: 2, text: 'Win by 2+ hoops' }, final: true },
    ],
  },
];

export const BALL_COLORS = {
  blue: { name: 'Blue', hex: '#2456c9', dark: '#13306f' },
  red: { name: 'Red', hex: '#c62a22', dark: '#6e1410' },
  black: { name: 'Black', hex: '#1b1b1e', dark: '#000000' },
  yellow: { name: 'Yellow', hex: '#e8c21e', dark: '#7a6408' },
};

export const COMMENTARY = {
  hoop: ['SPLENDID!', 'JOLLY GOOD!', 'THROUGH!', 'LOVELY HOOP!', 'CRISP!', 'TEXTBOOK!'],
  longhoop: ['WHAT A HOOP!', 'FROM DISTANCE!', 'OUTRAGEOUS!', 'SENSATIONAL!'],
  roquet: ['ROQUET!', 'CONTACT!', 'BULLSEYE!'],
  longroquet: ['SNIPED!', 'LONG ROQUET!', 'HAWKEYE!'],
  miss: ['BAD LUCK.', 'OH DEAR.', 'NOT QUITE.', 'HARD CHEESE.'],
  rattle: ['RATTLED OUT!', 'WIRED!', 'SO CLOSE!'],
  off: ['OUT OF BOUNDS', 'OFF THE LAWN'],
  pegout: ['PEGGED OUT!'],
};

export function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
