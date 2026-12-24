import type { SkillXp } from '../core/types';

export type HairStyle = 'bun' | 'crop' | 'ponytail' | 'curls' | 'bob' | 'plaits' | 'long' | 'afro';

export interface StudentProfile {
  id: string;
  name: string;
  note: string;
  startingXp: SkillXp;
  look: {
    skin: string;
    hair: string;
    hairStyle: HairStyle;
    top: string;
    legs: string;
    shoes: string;
    /** Colour of a short skirt, if they wear one. */
    skirt?: string;
    /** Colour of a headband, if they wear one. */
    band?: string;
    /** Overall height, where 1 is average. */
    height: number;
  };
}

// Starting experience: 0 is level 1, 28 is level 2, 64 is level 3, 108 is level 4.
/** The four a new studio opens with. */
export const STUDENTS: readonly StudentProfile[] = [
  {
    id: 'amara',
    name: 'Amara',
    note: 'Springy, but gets dizzy',
    startingXp: { turn: 28, leap: 64, jump: 108, timing: 28 },
    look: { skin: '#7a4a2e', hair: '#1d1410', hairStyle: 'curls', top: '#f2b632', legs: '#2b2140', shoes: '#f2b632', height: 1 },
  },
  {
    id: 'felix',
    name: 'Felix',
    note: 'Tall, with a big stride',
    startingXp: { turn: 28, leap: 108, jump: 40, timing: 0 },
    look: { skin: '#f0c3a0', hair: '#b5502a', hairStyle: 'crop', top: '#2f8f83', legs: '#1f2a3a', shoes: '#e9e4dc', height: 1.06 },
  },
  {
    id: 'mei',
    name: 'Mei',
    note: 'Spins all day long',
    startingXp: { turn: 108, leap: 28, jump: 64, timing: 36 },
    look: { skin: '#edc49b', hair: '#17171f', hairStyle: 'bun', top: '#e2506b', legs: '#f1c9cf', shoes: '#e2506b', skirt: '#f08aa0', height: 0.95 },
  },
  {
    id: 'rowan',
    name: 'Rowan',
    note: 'Steady all-rounder',
    startingXp: { turn: 64, leap: 50, jump: 50, timing: 64 },
    look: { skin: '#d79f78', hair: '#e3c37a', hairStyle: 'ponytail', top: '#5a78e0', legs: '#30364f', shoes: '#c9d4ff', height: 1.02 },
  },
];

/** People who might join, all complete beginners. Add to the end: saves count on the order. */
const PEOPLE: readonly (readonly [name: string, note: string])[] = [
  ['Noor', 'Practises in the kitchen'],
  ['Callum', 'Two left feet, for now'],
  ['Ines', 'Counts out loud'],
  ['Kofi', 'Never stops smiling'],
  ['Beth', 'Came to watch, stayed to dance'],
  ['Ravi', 'Learns by falling over'],
  ['Zuri', 'First to arrive, last to leave'],
  ['Tomas', 'Quietly determined'],
  ['Hana', 'Wants a solo already'],
  ['Declan', 'Used to play football'],
  ['Yusuf', 'Hums along to everything'],
  ['Greta', 'Brings the snacks'],
  ['Mateo', 'All arms and legs'],
  ['Priya', 'Has read every book on it'],
  ['Olu', 'Bounces when nervous'],
  ['Saskia', 'Fearless, mostly'],
  ['Emrys', 'Dances on the bus'],
  ['Lin', 'Watches, then copies'],
  ['Dalia', 'Laughs at every stumble'],
  ['Jonah', 'Still finding the beat'],
  ['Wren', 'Small steps, big plans'],
  ['Samir', 'Ironed their leggings'],
  ['Aoife', 'Signed up on a dare'],
  ['Bruno', 'Claps on one and three'],
  ['Farah', 'Never misses a rehearsal'],
  ['Hugo', 'Big jumps, bigger landings'],
  ['Imani', 'Has a playlist for everything'],
  ['Keiko', 'Folds the towels just so'],
  ['Otis', 'Naps between classes'],
  ['Elena', 'Knows every musical by heart'],
  ['Jasper', 'Says sorry to the floor'],
  ['Chidi', 'Asks very good questions'],
  ['Gwen', 'Stretches at the bus stop'],
  ['Marek', 'Fixed the studio door'],
  ['Nadia', 'Calm in a crisis'],
  ['Leila', 'Taps their feet at dinner'],
];

const LOOKS: readonly StudentProfile['look'][] = [
  { skin: '#c68a5e', hair: '#2a1a14', hairStyle: 'plaits', top: '#f07f2e', legs: '#3b2a4a', shoes: '#f07f2e', height: 0.97 },
  { skin: '#f3cdb0', hair: '#8a4b22', hairStyle: 'crop', top: '#8b52cf', legs: '#26263a', shoes: '#e9e4dc', height: 1.05 },
  { skin: '#5a3522', hair: '#15100e', hairStyle: 'bun', top: '#8cc63f', legs: '#22402f', shoes: '#8cc63f', height: 0.99 },
  { skin: '#e6b48c', hair: '#3a2417', hairStyle: 'bob', top: '#f4f1e8', legs: '#4a5670', shoes: '#f4f1e8', skirt: '#c9d2e0', height: 0.94 },
  { skin: '#8d5a3b', hair: '#1a1412', hairStyle: 'curls', top: '#2b2f3c', legs: '#8a93a6', shoes: '#2b2f3c', height: 1.03 },
  { skin: '#f6d6bd', hair: '#d9552b', hairStyle: 'ponytail', top: '#58c4ea', legs: '#1f3c5a', shoes: '#58c4ea', height: 0.98 },
  { skin: '#6f4329', hair: '#201512', hairStyle: 'crop', top: '#b0202e', legs: '#2a2024', shoes: '#e9e4dc', height: 1.07 },
  { skin: '#f0c9a2', hair: '#121218', hairStyle: 'bob', top: '#f3a6c4', legs: '#5c3350', shoes: '#f3a6c4', skirt: '#f7c8da', height: 0.93 },
  { skin: '#d9a47c', hair: '#6b6f78', hairStyle: 'plaits', top: '#1f5c3a', legs: '#c9b99a', shoes: '#1f5c3a', height: 1.01 },
  { skin: '#9a6440', hair: '#241812', hairStyle: 'ponytail', top: '#c9a27a', legs: '#4b3326', shoes: '#c9a27a', height: 0.96 },
  { skin: '#f4d2b8', hair: '#f0d58c', hairStyle: 'bun', top: '#1d3f8f', legs: '#e6e2f2', shoes: '#1d3f8f', height: 1 },
  { skin: '#4d2e1e', hair: '#0f0c0b', hairStyle: 'plaits', top: '#9ee0c4', legs: '#2d5a55', shoes: '#9ee0c4', height: 1.04 },
  { skin: '#e8bb95', hair: '#4a2c1a', hairStyle: 'long', top: '#2a2fd6', legs: '#c7cbe8', shoes: '#2a2fd6', height: 1.02 },
  { skin: '#5f3a26', hair: '#120e0d', hairStyle: 'afro', top: '#ece23a', legs: '#3a3f52', shoes: '#ece23a', height: 1 },
  { skin: '#f5d3bb', hair: '#a8492a', hairStyle: 'plaits', top: '#2c8a35', legs: '#e2d9c4', shoes: '#2c8a35', height: 0.96 },
  { skin: '#a9714a', hair: '#1b1310', hairStyle: 'bob', top: '#e0249f', legs: '#2f2036', shoes: '#e0249f', band: '#ffffff', height: 0.98 },
  { skin: '#f2c8a6', hair: '#d8b45c', hairStyle: 'crop', top: '#85879a', legs: '#2b2d38', shoes: '#f4f1e8', height: 1.06 },
  { skin: '#7d4c31', hair: '#17110f', hairStyle: 'ponytail', top: '#20dcc4', legs: '#1c4a4a', shoes: '#20dcc4', band: '#20dcc4', height: 0.95 },
  { skin: '#efc19a', hair: '#5b3420', hairStyle: 'curls', top: '#f03a2a', legs: '#33222a', shoes: '#e9e4dc', height: 1.04 },
  { skin: '#c58b62', hair: '#231611', hairStyle: 'long', top: '#efe9a0', legs: '#6d5a2e', shoes: '#efe9a0', skirt: '#d8cf74', height: 0.97 },
  { skin: '#51301f', hair: '#0e0b0a', hairStyle: 'crop', top: '#a012b8', legs: '#b9a7c4', shoes: '#a012b8', band: '#f2b632', height: 1.08 },
  { skin: '#f7dcc6', hair: '#7d8590', hairStyle: 'bun', top: '#1f7fb0', legs: '#17344a', shoes: '#1f7fb0', height: 0.94 },
  { skin: '#d59d75', hair: '#2a1912', hairStyle: 'afro', top: '#6a4320', legs: '#d9c7ac', shoes: '#6a4320', band: '#f07f2e', height: 1.03 },
  { skin: '#f1c6a5', hair: '#c8402a', hairStyle: 'bob', top: '#b9a9f0', legs: '#3d3560', shoes: '#b9a9f0', height: 0.99 },
  { skin: '#8a5636', hair: '#1c1310', hairStyle: 'long', top: '#3fd44a', legs: '#22402f', shoes: '#3fd44a', band: '#ffffff', height: 1.01 },
  { skin: '#f6d8c0', hair: '#e9cf8a', hairStyle: 'plaits', top: '#6d1f4c', legs: '#cbb0bd', shoes: '#6d1f4c', skirt: '#9a3f72', height: 0.95 },
  { skin: '#66402a', hair: '#151010', hairStyle: 'bob', top: '#ff8f7a', legs: '#4a2b33', shoes: '#ff8f7a', height: 1 },
  { skin: '#ecbf98', hair: '#33363f', hairStyle: 'crop', top: '#7a7a24', legs: '#c8c3a0', shoes: '#e9e4dc', band: '#b0202e', height: 1.07 },
  { skin: '#b77f58', hair: '#201410', hairStyle: 'bun', top: '#e98ad8', legs: '#57305a', shoes: '#e98ad8', skirt: '#f3b6e8', band: '#ffffff', height: 0.93 },
  { skin: '#f3cbad', hair: '#6e3b1e', hairStyle: 'ponytail', top: '#4c5f86', legs: '#dfe3ec', shoes: '#4c5f86', band: '#e2506b', height: 1.05 },
  { skin: '#744629', hair: '#18110e', hairStyle: 'curls', top: '#a8625f', legs: '#2e2328', shoes: '#a8625f', band: '#9ee0c4', height: 0.98 },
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
    const [name, note] = PEOPLE[n % names];
    profile = { id, name, note, startingXp: { turn: 0, leap: 0, jump: 0, timing: 0 }, look: LOOKS[n % looks] };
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
