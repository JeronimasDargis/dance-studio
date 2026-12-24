import type { HairStyle, StudentProfile } from '../data/students';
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
  plaits: '<rect x="7.5" y="14" width="5" height="17" rx="2.5"/><rect x="27.5" y="14" width="5" height="17" rx="2.5"/>',
};

/** A small head and shoulders in the dancer's own colours. */
export function portrait({ skin, hair, hairStyle, top, band }: StudentProfile['look']): HTMLElement {
  const el = h('span', { class: 'portrait', 'aria-hidden': 'true' });
  el.innerHTML = `<svg viewBox="0 0 40 42" stroke="#141c2e" stroke-opacity=".28" stroke-width=".8">
    <g fill="${hair}">${BEHIND[hairStyle]}</g>
    <path d="M4 42c0-9 6-13 16-13s16 4 16 13z" fill="${top}"/>
    <rect x="17" y="24" width="6" height="7.5" rx="2.5" fill="${skin}" stroke="none"/>
    <circle cx="20" cy="17" r="9" fill="${skin}"/>
    <path d="M10.6 17.5a9.4 10 0 0 1 18.8 0c-2-4.5-5-6-9.4-6s-7.4 1.5-9.4 6z" fill="${hair}"/>
    ${band ? `<path d="M10.8 14.6q9.2-6 18.4 0" fill="none" stroke="${band}" stroke-opacity="1" stroke-width="2.4"/>` : ''}
    <g fill="#141c2e" stroke="none"><circle cx="16.8" cy="18.5" r="1.1"/><circle cx="23.2" cy="18.5" r="1.1"/></g>
  </svg>`;
  return el;
}
