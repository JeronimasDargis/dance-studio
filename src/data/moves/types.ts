import type { MoveRules } from '../../core/types';
import type { MoveAnimation } from '../../dance/clip';

export interface MoveDefinition extends MoveRules {
  /** One plain sentence for the choreography menu. */
  description: string;
  animation: MoveAnimation;
}
