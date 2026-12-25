import { SKILLS, skillFor, type MoveRules, type Skill } from './types';

/** Lower case, no accents or punctuation, and doubled letters made single, so "Pirouettte" and "jummps" still read. */
const tidy = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z\s]+/g, ' ').replace(/([a-z])\1+/g, '$1').trim();
const wordsOf = (text: string) => tidy(text).split(/\s+/).filter(Boolean);

const WORDS: Record<Skill, string> = {
  turn: 'turn turns turning turned trun truns spin spins spinning spun twirl twirls twirling rotate rotation rotations spotting pirouete piroette pirouet pique chaine chaines chaine fouette fouettes foute fouete soutenu illusion arabesque seconde',
  leap: 'leap leaps leaping leapt leaped leep leeps leeping laep laeps split splits jete jetes jette grand-jete switch-leap chasse sissonne calypso hitch-kick stag',
  jump: 'jump jumps jumping jumped jupm jmup jup hop hops hopping bounce bounces bouncing saute echappe changement entrechat toe-touch',
  timing: 'timing timings rhythm rhythms rythm rythem tempo beat beats music musicality count counts counting sync late early rushing rushed rush dragging behind ahead unison step steps footwork stepping on-time in-time out-of-time off-time keep-time keeping-time the-time shimmy grapevine charleston',
};
/** Everyday words that are a slip of the finger away from a word above. */
const NOT_THESE = new Set(wordsOf('nearly yearly pearly tiring trying taming turner burning learning leaning leading heaping laps lamps jumbo jumper bumping dumping pumping spine spinal later lately counter county country courts musical tempt tempts temper steep steeps hope hopes hoping splat split-second stage muse earl hear tuning tuns stops steppe'));
/** Said of something that went well, unless the same part of the note also asks for more. */
const PRAISE = new Set(wordsOf('good great lovely nice brilliant perfect excellent beautiful amazing fantastic wonderful gorgeous strong clean super superb love loved well proud'));
const ASKS = new Set(wordsOf('work improve improving need needs practise practice more better fix careful watch not isnt wasnt arent werent dont try but could should must wobble wobbly wobbled stumble stumbled fall fell falling focus tighten sharper higher lower slower faster less weak bad poor struggle struggled struggling'));

interface Phrase {
  words: string[];
  skill: Skill;
}

/** How many single-letter slips apart two words are, counting two swapped letters as one. Stops caring after `most`. */
function slips(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

const swapped = (a: string, b: string) => a.length === b.length && [...a].sort().join() === [...b].sort().join() && slips(a, b, 1) === 1;

/** How nearly a typed word matches one we know: 0 is exactly, more is worse, and Infinity is not at all. Short words must be nearly right, because so many others are close to them. */
function near(typed: string, known: string): number {
  if (typed === known) return 0;
  if (NOT_THESE.has(typed)) return Infinity;
  if (known.length < 4) return Infinity;
  if (known.length < 6) return swapped(typed, known) ? 1 : Infinity;
  const most = known.length >= 8 ? 2 : 1;
  const n = slips(typed, known, most);
  return n <= most && typed[0] === known[0] ? n : Infinity;
}

/**
 * Makes a reader that finds which skills a note is about, in the order they come up: from skill words, the names of
 * moves, and common misspellings of both. It only looks at the words, here in the browser. The player sees what it
 * found and has the last word.
 */
export function noteReader(moves: readonly Pick<MoveRules, 'name' | 'type'>[]): (text: string) => Skill[] {
  const phrases: Phrase[] = [
    ...moves.map((m) => ({ words: wordsOf(m.name), skill: skillFor(m.type) })),
    ...SKILLS.flatMap((skill) => WORDS[skill].split(' ').map((w) => ({ words: wordsOf(w.replaceAll('-', ' ')), skill }))),
  ].sort((a, b) => b.words.length - a.words.length);

  const readPart = (words: string[]): Skill[] => {
    const found: Skill[] = [];
    for (let at = 0; at < words.length; ) {
      let best: { phrase: Phrase; off: number } | undefined;
      for (const phrase of phrases) {
        if (best && phrase.words.length < best.phrase.words.length) break;
        const off = phrase.words.reduce((sum, w, i) => sum + (words[at + i] === undefined ? Infinity : near(words[at + i], w)), 0);
        if (off < (best?.off ?? Infinity)) best = { phrase, off };
      }
      if (best) found.push(best.phrase.skill);
      at += best?.phrase.words.length ?? 1;
    }
    return found;
  };
  return (text) => {
    const parts = text.split(/[.,;:!?\n]+|\bbut\b|\bthough\b|\bhowever\b/i).map(wordsOf);
    const asked = parts.filter((words) => !words.some((w) => PRAISE.has(w)) || words.some((w) => ASKS.has(w)));
    return [...new Set(asked.flatMap(readPart))];
  };
}
