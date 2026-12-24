import type { Competition } from '../core/types';

export interface Venue extends Competition {
  /** Colours of the lit backdrop: top, then horizon. */
  backdrop: readonly [string, string];
}

/** In order. Each opens once the team has any medal at the one before. */
export const COMPETITIONS: readonly Venue[] = [
  {
    id: 'village',
    name: 'Village Hall Showcase',
    blurb: 'Folding chairs, squash and a kind panel.',
    entryFee: 0,
    targets: { bronze: 340, silver: 460, gold: 580 },
    prizes: { entry: 40, bronze: 90, silver: 130, gold: 180 },
    xpFactor: 1,
    backdrop: ['#5b83b8', '#f6dcae'],
  },
  {
    id: 'town',
    name: 'Town Dance Festival',
    blurb: 'A proper stage and a panel that takes notes.',
    entryFee: 30,
    targets: { bronze: 540, silver: 660, gold: 780 },
    prizes: { entry: 50, bronze: 200, silver: 280, gold: 380 },
    xpFactor: 1.3,
    backdrop: ['#2f7f8c', '#f3d9a0'],
  },
  {
    id: 'regional',
    name: 'Regional Championships',
    blurb: 'Clean landings matter here.',
    entryFee: 60,
    targets: { bronze: 760, silver: 900, gold: 1040 },
    prizes: { entry: 70, bronze: 360, silver: 500, gold: 660 },
    xpFactor: 1.6,
    backdrop: ['#5a4bb0', '#f7b8a4'],
  },
  {
    id: 'national',
    name: 'National Finals',
    blurb: 'The best studios in the country.',
    entryFee: 120,
    targets: { bronze: 1000, silver: 1150, gold: 1300 },
    prizes: { entry: 110, bronze: 600, silver: 800, gold: 1050 },
    xpFactor: 1.9,
    backdrop: ['#22458f', '#f0a0b8'],
  },
  {
    id: 'grand-prix',
    name: 'International Grand Prix',
    blurb: 'Only the hardest routines, danced cleanly, win here.',
    entryFee: 200,
    targets: { bronze: 1240, silver: 1400, gold: 1550 },
    prizes: { entry: 150, bronze: 900, silver: 1200, gold: 1600 },
    xpFactor: 2.2,
    backdrop: ['#3a1f6e', '#ffb36b'],
  },
];
