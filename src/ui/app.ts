import type { GameState } from '../core/progression';
import type { Stage } from '../stage/stage';

export type ScreenName = 'studio' | 'choreography' | 'competitions';

/** What every screen is given. */
export interface App {
  readonly state: GameState;
  /** Replaces the game state and saves it. */
  update(next: GameState): void;
  readonly stage: Stage;
  /** Calls back every frame, with seconds since the last one, until the screen changes. */
  animate(frame: (seconds: number) => void): void;
  show(screen: ScreenName): void;
  /** Opens the register for the active group's next rehearsal. */
  rehearse(): void;
  /** Starts the rehearsal, once the register is right. */
  startRehearsal(): void;
  compete(competitionIndex: number): void;
}

export interface Screen {
  element: HTMLElement;
  /** Runs once the element is in the page. */
  start?(): void;
  /** Runs when the screen is left. */
  stop?(): void;
}
