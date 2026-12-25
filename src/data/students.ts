import type { SkillXp } from '../core/types';

export type HairStyle = 'bun' | 'crop' | 'ponytail' | 'curls' | 'bob' | 'plaits' | 'long' | 'afro' | 'quiff' | 'bowl' | 'puffs';

/** What someone dances in. Everyone keeps theirs for good. Nobody wears shoes: it is socks or bare feet. */
export type Uniform = (
  | { for: 'boy'; top: 'shirt'; legs: 'trousers' | 'shorts'; colour: 'black' | 'grey' }
  | { for: 'girl'; top: 'leotard' | 'crop'; legs: 'leggings' | 'shorts'; colour: 'black' }
) & { socks: boolean };

type Feet = 'socks' | 'bare';
const boy = (colour: 'black' | 'grey', legs: 'trousers' | 'shorts', feet: Feet): Uniform => ({ for: 'boy', top: 'shirt', legs, colour, socks: feet === 'socks' });
const girl = (top: 'leotard' | 'crop', legs: 'leggings' | 'shorts', feet: Feet): Uniform => ({ for: 'girl', top, legs, colour: 'black', socks: feet === 'socks' });

export interface StudentProfile {
  id: string;
  name: string;
  note: string;
  startingXp: SkillXp;
  look: {
    skin: string;
    hair: string;
    hairStyle: HairStyle;
    /** Colour of a headband, if they wear one. */
    band?: string;
    /** Overall height, where 1 is average. */
    height: number;
  };
  uniform: Uniform;
}

// Starting experience: 0 is level 1, 28 is level 2, 64 is level 3, 108 is level 4.
/** The four a new studio opens with. */
export const STUDENTS: readonly StudentProfile[] = [
  {
    id: 'amara',
    name: 'Amara',
    note: 'Springy, but gets dizzy',
    startingXp: { turn: 28, leap: 64, jump: 108, timing: 28 },
    look: { skin: '#7a4a2e', hair: '#1d1410', hairStyle: 'curls', height: 1 },
    uniform: girl('leotard', 'leggings', 'bare'),
  },
  {
    id: 'felix',
    name: 'Felix',
    note: 'Tall, with a big stride',
    startingXp: { turn: 28, leap: 108, jump: 40, timing: 0 },
    look: { skin: '#f0c3a0', hair: '#b5502a', hairStyle: 'crop', height: 1.06 },
    uniform: boy('black', 'trousers', 'socks'),
  },
  {
    id: 'mei',
    name: 'Mei',
    note: 'Spins all day long',
    startingXp: { turn: 108, leap: 28, jump: 64, timing: 36 },
    look: { skin: '#edc49b', hair: '#17171f', hairStyle: 'bun', height: 0.95 },
    uniform: girl('crop', 'shorts', 'socks'),
  },
  {
    id: 'rowan',
    name: 'Rowan',
    note: 'Steady all-rounder',
    startingXp: { turn: 64, leap: 50, jump: 50, timing: 64 },
    look: { skin: '#d79f78', hair: '#e3c37a', hairStyle: 'ponytail', height: 1.02 },
    uniform: boy('grey', 'shorts', 'bare'),
  },
];

/** People who might join, all complete beginners. Add to the end: saves count on the order. */
const PEOPLE: readonly (readonly [name: string, note: string, uniform: Uniform])[] = [
  ['Noor', 'Practises in the kitchen', girl('leotard', 'shorts', 'socks')],
  ['Callum', 'Two left feet, for now', boy('black', 'shorts', 'socks')],
  ['Ines', 'Counts out loud', girl('crop', 'leggings', 'bare')],
  ['Kofi', 'Never stops smiling', boy('grey', 'trousers', 'bare')],
  ['Beth', 'Came to watch, stayed to dance', girl('leotard', 'shorts', 'bare')],
  ['Ravi', 'Learns by falling over', boy('grey', 'shorts', 'socks')],
  ['Zuri', 'First to arrive, last to leave', girl('crop', 'leggings', 'socks')],
  ['Tomas', 'Quietly determined', boy('black', 'trousers', 'bare')],
  ['Hana', 'Wants a solo already', girl('leotard', 'leggings', 'socks')],
  ['Declan', 'Used to play football', boy('grey', 'trousers', 'socks')],
  ['Yusuf', 'Hums along to everything', boy('black', 'shorts', 'bare')],
  ['Greta', 'Brings the snacks', girl('crop', 'shorts', 'bare')],
  ['Mateo', 'All arms and legs', boy('grey', 'trousers', 'socks')],
  ['Priya', 'Has read every book on it', girl('leotard', 'shorts', 'bare')],
  ['Olu', 'Bounces when nervous', boy('black', 'shorts', 'bare')],
  ['Saskia', 'Fearless, mostly', girl('crop', 'leggings', 'socks')],
  ['Emrys', 'Dances on the bus', boy('black', 'trousers', 'socks')],
  ['Lin', 'Watches, then copies', girl('leotard', 'leggings', 'bare')],
  ['Dalia', 'Laughs at every stumble', girl('crop', 'shorts', 'socks')],
  ['Jonah', 'Still finding the beat', boy('grey', 'shorts', 'socks')],
  ['Wren', 'Small steps, big plans', girl('leotard', 'shorts', 'socks')],
  ['Samir', 'Ironed their shirt twice', boy('grey', 'trousers', 'bare')],
  ['Aoife', 'Signed up on a dare', girl('crop', 'leggings', 'bare')],
  ['Bruno', 'Claps on one and three', boy('black', 'shorts', 'socks')],
  ['Farah', 'Never misses a rehearsal', girl('leotard', 'leggings', 'socks')],
  ['Hugo', 'Big jumps, bigger landings', boy('black', 'trousers', 'bare')],
  ['Imani', 'Has a playlist for everything', girl('crop', 'shorts', 'bare')],
  ['Keiko', 'Folds the towels just so', girl('leotard', 'shorts', 'bare')],
  ['Otis', 'Naps between classes', boy('grey', 'shorts', 'bare')],
  ['Elena', 'Knows every musical by heart', girl('crop', 'leggings', 'socks')],
  ['Jasper', 'Says sorry to the floor', boy('grey', 'trousers', 'socks')],
  ['Chidi', 'Asks very good questions', boy('black', 'shorts', 'bare')],
  ['Gwen', 'Stretches at the bus stop', girl('leotard', 'leggings', 'bare')],
  ['Marek', 'Fixed the studio door', boy('black', 'trousers', 'socks')],
  ['Nadia', 'Calm in a crisis', girl('crop', 'shorts', 'socks')],
  ['Leila', 'Taps their feet at dinner', girl('leotard', 'shorts', 'socks')],
];

/** Everyone wears black, so nobody here may share both hair and skin with anyone else. A test compares them. */
const LOOKS: readonly StudentProfile['look'][] = [
  { skin: '#c68a5e', hair: '#2a1a14', hairStyle: 'plaits', height: 0.97 },
  { skin: '#f3cdb0', hair: '#5a331c', hairStyle: 'quiff', height: 1.05 },
  { skin: '#5a3522', hair: '#15100e', hairStyle: 'bun', height: 0.99 },
  { skin: '#e6b48c', hair: '#3a2417', hairStyle: 'bob', height: 0.94 },
  { skin: '#8d5a3b', hair: '#1a1412', hairStyle: 'puffs', height: 1.03 },
  { skin: '#f6d6bd', hair: '#d9552b', hairStyle: 'ponytail', height: 0.98 },
  { skin: '#6f4329', hair: '#201512', hairStyle: 'crop', height: 1.07 },
  { skin: '#f0c9a2', hair: '#121218', hairStyle: 'bowl', height: 0.93 },
  { skin: '#d9a47c', hair: '#6b6f78', hairStyle: 'plaits', height: 1.01 },
  { skin: '#9a6440', hair: '#241812', hairStyle: 'ponytail', height: 0.96 },
  { skin: '#f4d2b8', hair: '#f0d58c', hairStyle: 'bun', height: 1 },
  { skin: '#4d2e1e', hair: '#0f0c0b', hairStyle: 'plaits', height: 1.04 },
  { skin: '#e8bb95', hair: '#4a2c1a', hairStyle: 'long', height: 1.02 },
  { skin: '#5f3a26', hair: '#120e0d', hairStyle: 'afro', height: 1 },
  { skin: '#f5d3bb', hair: '#a8492a', hairStyle: 'plaits', height: 0.96 },
  { skin: '#a9714a', hair: '#1b1310', hairStyle: 'bob', band: '#ffffff', height: 0.98 },
  { skin: '#f2c8a6', hair: '#d8b45c', hairStyle: 'crop', height: 1.06 },
  { skin: '#7d4c31', hair: '#17110f', hairStyle: 'ponytail', band: '#20dcc4', height: 0.95 },
  { skin: '#efc19a', hair: '#5b3420', hairStyle: 'curls', height: 1.04 },
  { skin: '#c58b62', hair: '#231611', hairStyle: 'long', height: 0.97 },
  { skin: '#51301f', hair: '#0e0b0a', hairStyle: 'crop', band: '#f2b632', height: 1.08 },
  { skin: '#f7dcc6', hair: '#7d8590', hairStyle: 'bun', height: 0.94 },
  { skin: '#d59d75', hair: '#2a1912', hairStyle: 'afro', band: '#f07f2e', height: 1.03 },
  { skin: '#f1c6a5', hair: '#c8402a', hairStyle: 'bob', height: 0.99 },
  { skin: '#8a5636', hair: '#1c1310', hairStyle: 'long', band: '#ffffff', height: 1.01 },
  { skin: '#f6d8c0', hair: '#e9cf8a', hairStyle: 'plaits', height: 0.95 },
  { skin: '#66402a', hair: '#151010', hairStyle: 'bob', height: 1 },
  { skin: '#ecbf98', hair: '#33363f', hairStyle: 'crop', band: '#b0202e', height: 1.07 },
  { skin: '#b77f58', hair: '#201410', hairStyle: 'bun', band: '#ffffff', height: 0.93 },
  { skin: '#f3cbad', hair: '#6e3b1e', hairStyle: 'ponytail', band: '#e2506b', height: 1.05 },
  { skin: '#744629', hair: '#18110e', hairStyle: 'curls', band: '#9ee0c4', height: 0.98 },
];

const STARTERS = new Map(STUDENTS.map((s) => [s.id, s]));
const met = new Map<string, StudentProfile>();
const HIRED = /^(recruit|dancer)-(\d{1,6})$/;
/** How many names and looks there were when hires were called "recruit". Those people keep the name and look they had. */
const FIRST_LISTS = [23, 12] as const;

/** The nth person to come looking for a place. The lists have different lengths, so names and looks pair up afresh each time round. */
export const recruit = (n: number): StudentProfile => meet(`dancer-${n}`, n, PEOPLE.length, LOOKS.length);

function meet(id: string, n: number, names: number, looks: number): StudentProfile {
  let profile = met.get(id);
  if (!profile) {
    const [name, note, uniform] = PEOPLE[n % names];
    profile = { id, name, note, startingXp: { turn: 0, leap: 0, jump: 0, timing: 0 }, look: LOOKS[n % looks], uniform };
    met.set(id, profile);
  }
  return profile;
}

/** Finds anyone who is or could be on a team. The same person is always the same object. */
export function findProfile(id: string): StudentProfile | undefined {
  const [, kind, number] = HIRED.exec(id) ?? [];
  if (kind === undefined) return STARTERS.get(id);
  return kind === 'dancer' ? recruit(Number(number)) : meet(id, Number(number), ...FIRST_LISTS);
}

export function getProfile(id: string): StudentProfile {
  const profile = findProfile(id);
  if (!profile) throw new Error(`Unknown student: ${id}`);
  return profile;
}
