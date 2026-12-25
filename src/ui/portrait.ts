import type { HairStyle, StudentProfile, Uniform } from '../data/students';
import { h } from './dom';

/** Hair that shows behind the head. */
const BEHIND: Record<HairStyle, string> = {
  crop: '',
  curls: '<circle cx="20" cy="14.5" r="12"/>',
  bun: '<circle cx="20" cy="4.5" r="4.5"/>',
  ponytail: '<path d="M26 9c8 0 9 9 6 18-3-3-6-9-8-12z"/>',
  bob: '<rect x="9.5" y="8" width="21" height="19" rx="7"/>',
  long: '<path d="M9 17a11 11 0 0 1 22 0v16H9z"/>',
  afro: '<circle cx="20" cy="14" r="14"/>',
  quiff: '',
  bowl: '<rect x="9.8" y="7" width="20.4" height="14" rx="7"/>',
  puffs: '<circle cx="9.5" cy="8.5" r="6.2"/><circle cx="30.5" cy="8.5" r="6.2"/>',
  plaits: '<rect x="7.5" y="14" width="5" height="17" rx="2.5"/><rect x="27.5" y="14" width="5" height="17" rx="2.5"/>',
};

/** Hair that falls over the forehead or stands up from it. The rest have a plain hairline. */
const HAIRLINE = 'M10.6 17.5a9.4 10 0 0 1 18.8 0c-2-4.5-5-6-9.4-6s-7.4 1.5-9.4 6z';
const FRONT: Partial<Record<HairStyle, string>> = {
  quiff: 'M10.6 17.5C9.5 9 12 4 19 3.2c6.5-.8 11 1.3 11.5 4.8.2 2.2-.6 6-1.1 9.5-1.2-4-3-6-9.4-6s-7.4 1.5-9.4 6z',
  bowl: 'M10.2 18.5C9.2 10 13 6.5 20 6.5s10.8 3.5 9.8 12c-.7-1.8-1-3.2-1.2-4.2H11.4c-.2 1-.5 2.4-1.2 4.2z',
};

const SHOULDERS = 'M4 42c0-9 6-13 16-13s16 4 16 13z';
/** The neckline of each top, cut out of the shoulders. */
const TOPS: Record<Uniform['top'], string> = {
  shirt: `<path d="${SHOULDERS}" fill="CLOTH"/><path d="M15 29.3q5 4.5 10 0" fill="SKIN" stroke="none"/>`,
  crop: `<path d="${SHOULDERS}" fill="CLOTH"/><path d="M12 30q8 11 16 0l-4-2h-8z" fill="SKIN" stroke="none"/>`,
  leotard: `<path d="${SHOULDERS}" fill="SKIN"/><path d="M9.5 42V38q1.5-3.5 1.5-8l2.6-.7q0 6.7 6.4 6.7t6.4-6.7l2.6.7q0 4.5 1.5 8v4z" fill="CLOTH"/>`,
};

/** A small head and shoulders, in uniform. */
export function portrait({ look: { skin, hair, hairStyle, band }, uniform }: StudentProfile): HTMLElement {
  const el = h('span', { class: 'portrait', 'aria-hidden': 'true' });
  el.innerHTML = `<svg viewBox="0 0 40 42" stroke="#141c2e" stroke-opacity=".28" stroke-width=".8">
    <g fill="${hair}">${BEHIND[hairStyle]}</g>
    ${TOPS[uniform.top].replaceAll('CLOTH', '#262932').replaceAll('SKIN', skin)}
    <rect x="17" y="24" width="6" height="7.5" rx="2.5" fill="${skin}" stroke="none"/>
    <circle cx="20" cy="17" r="9" fill="${skin}"/>
    <path d="${FRONT[hairStyle] ?? HAIRLINE}" fill="${hair}"/>
    ${band ? `<path d="M10.8 14.6q9.2-6 18.4 0" fill="none" stroke="${band}" stroke-opacity="1" stroke-width="2.4"/>` : ''}
    <g fill="#141c2e" stroke="none"><circle cx="16.8" cy="18.5" r="1.1"/><circle cx="23.2" cy="18.5" r="1.1"/></g>
  </svg>`;
  return el;
}
