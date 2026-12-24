import type { SkillXp } from '../core/types';

export type HairStyle = 'bun' | 'crop' | 'ponytail' | 'curls';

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
