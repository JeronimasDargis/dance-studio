import type { SkillXp } from '../core/types';

export type HairStyle = 'bun' | 'crop' | 'ponytail' | 'curls' | 'bob' | 'plaits';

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

/** People who might join. They all start as complete beginners. */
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
];

const STARTERS = new Map(STUDENTS.map((s) => [s.id, s]));
const met = new Map<number, StudentProfile>();
const RECRUIT = /^recruit-(\d{1,6})$/;

/** The nth person to come looking for a place. The lists have different lengths, so names and looks pair up afresh each time round. */
export function recruit(n: number): StudentProfile {
  let profile = met.get(n);
  if (!profile) {
    const [name, note] = PEOPLE[n % PEOPLE.length];
    profile = { id: `recruit-${n}`, name, note, startingXp: { turn: 0, leap: 0, jump: 0, timing: 0 }, look: LOOKS[n % LOOKS.length] };
    met.set(n, profile);
  }
  return profile;
}

/** Finds anyone who is or could be on a team. The same person is always the same object. */
export function findProfile(id: string): StudentProfile | undefined {
  const number = RECRUIT.exec(id)?.[1];
  return STARTERS.get(id) ?? (number === undefined ? undefined : recruit(Number(number)));
}

export function getProfile(id: string): StudentProfile {
  const profile = findProfile(id);
  if (!profile) throw new Error(`Unknown student: ${id}`);
  return profile;
}
