import { player } from '../music/player';
import { h } from './dom';

export function muteButton(): HTMLElement {
  const button = h('button', {
    class: 'quiet',
    on: {
      click: () => {
        player.setMuted(!player.muted);
        draw();
      },
    },
  });
  const draw = () => (button.textContent = player.muted ? 'Unmute music' : 'Mute music');
  draw();
  return button;
}

export function volumeSlider(): HTMLElement {
  const slider = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(player.volume * 100), on: { input: () => player.setVolume(Number(slider.value) / 100) } });
  return h('label', { class: 'volume' }, h('span', {}, 'Volume'), slider);
}
