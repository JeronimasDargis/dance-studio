# Dance Studio

A browser game. You own a dance studio that opens with four students and can grow to fifteen. Sort them into groups that compete on their own, choose who stands where, put moves in order to make a routine, pick a pose to finish on, take the register and rehearse it until everyone knows it, watch the group dance it together, enter competitions, and spend the prize money on training so they make fewer mistakes and keep better time.

Everything runs in the browser. There is no server, and progress is saved in the browser's local storage.

## Run it

You need Node 22 or later.

```sh
npm install
npm run dev
```

Then open the address it prints, usually http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests |
| `npm run typecheck` | Type check |
| `npm run build` | Type check, then build into `dist/` |
| `npm run preview` | Serve the built game |
| `npm run balance` | Simulate thousands of performances and print the difficulty curve. Add `-- routines`, `-- game`, `-- stuck`, `-- steps`, `-- team`, `-- groups`, `-- studio` or `-- rehearsals` for one part |

## How scoring works

The rules are pure functions in `src/core`, with a seeded random source, so the same seed always gives the same performance.

1. **Points.** A clean move is worth `10 + 5 × difficulty` per dancer. Difficulty runs from 1 to 10.
2. **Repeats.** The second time a move appears in a routine it is worth 60%, and after that 30%.
3. **Mistakes.** Each dancer rolls separately for each move. A move is comfortable at skill level `2 × difficulty`. At that level a dancer has about a 78% chance of a clean go. Below it the chance drops quickly and falls become likelier. No one is ever better than 98%.
4. **What a mistake costs.** A wobble keeps 70% of the points, a stumble 35%, a fall nothing.
5. **Timing.** Each dancer also rolls for how early or late they are on each move. A beginner can be up to half a beat out, a level 20 dancer about a hundredth of a second. Within a tenth of a beat costs nothing; half a beat out costs 40% of the move's points. Timing has its own dice, so the roll never decides who wobbles or falls.
6. **Knowing the dance.** Someone who has not learned a move dances it as if they were four levels worse, and 0.8 to 0.95 of a beat late (see [Learning a dance](#learning-a-dance)). Whoever knows the dance is not affected.
7. **Group size.** The score is the average dancer's points times a size bonus (see below). Only the group that performs counts. Four dancers is exactly ×4, the sum of their points.
8. **Medals.** The score is compared with the competition's bronze, silver and gold scores. Any medal opens the next competition.

Only medals pay. Without one a team earns no money, but everyone still gains experience, and the first competition is free to enter, so no studio can get stuck.

After a competition every dancer who performed earns `(2 + difficulty) × competition factor` experience for each move, in that move's skill, and a third of the total in timing. Steps put all of theirs into timing. A fall earns half. Prize money buys training classes, each worth 60 experience in one skill for one student. Skills go from level 1 to 20.

Rehearsals are free and earn no money or experience. They teach the dance, and the player can write [coaching notes](#coaching-notes) after each one. They use different dice from competitions, so a good rehearsal is not a promise.

To change the balance, edit `src/core/scoring.ts`, `src/core/timing.ts`, `src/core/progression.ts` and `src/data/competitions.ts`, then run `npm run balance`.

### Group size and hiring

| Dancers | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Size bonus | ×2.8 | ×3.1 | ×3.45 | ×4 | ×4.17 | ×4.37 | ×4.56 | ×4.74 | ×4.91 | ×5.06 | ×5.2 | ×5.33 | ×5.45 | ×5.56 | ×5.66 |

The size is that of the group that performs, never of the whole studio.

Above four, the bonus grows more slowly than the team, so a beginner pulls the score down until they are nearly as good as the rest. A team that has hardly trained and dances the easiest moves is the exception, because a beginner is nearly as good as they are. Below four the bonus falls quickly, so losing the weakest dancer costs points unless they have been left far behind. It stays high enough for one beginner to win the first medal, so nobody gets stuck.

A hire costs £40 for each dancer already in the studio, so the fifth costs £160, the tenth £360 and the fifteenth £560. Going from four to ten costs £1,560 in all, and from ten to fifteen another £2,400, against about £17,000 in prizes on the way to winning the final. The price looks only at the size of the studio, so letting someone go and hiring again always loses money and skill.

The figures from here to the end of the README are for a player who trains but writes no coaching notes, unless they say otherwise. They win the final after about 38 competitions with four dancers, and 36 to 41 if they grow to seven, ten or fifteen, depending on when they start hiring. Growing costs points in the middle of the game and gives a higher top score at the end. `npm run balance -- team` prints the figures.

Fully trained, four dancers can expect about 1,870 points with their best routine, ten about 2,360 and fifteen about 2,640. Hiring from the eighth competition, it takes about 42 competitions to fill a studio of fifteen and 37 to win the final, so the last few dancers are for going on afterwards. `npm run balance -- studio` prints the figures.

## The team

A studio opens with four dancers. It can employ up to fifteen, each hire a complete beginner who costs more than the last, and let any but the last one go. Leaving is for good: no refund, and the same person never comes back.

The limit is one setting, `MAX_STUDIO` in `src/core/groups.ts`, and any group can hold as many. A save with more dancers than the limit keeps them all and cannot hire until it is below it. If you raise it, check that `src/data/students.ts` still has enough names and looks, and add to the size bonuses in `src/core/scoring.ts`.

`src/core/team.ts` holds the rules and `src/data/students.ts` the people. Names and looks come from two lists of different lengths, so they pair up differently each time round, and nobody joins who shares a name or a look with the studio. `src/dance/formation.ts` says where each group size stands: two rows up to six dancers, three from seven and four from eleven. Tests dance every size through random routines full of mistakes to check that nobody collides or leaves the stage.

### The uniform

Everyone wears black, everywhere they appear.

| | Top | Legs | Feet |
| --- | --- | --- | --- |
| Boys | Black shirt | Trousers or shorts, in black or grey | White socks or bare |
| Girls | Black leotard or black crop top | Black leggings or black shorts | White socks or bare |

That makes sixteen combinations. Each person has one for good, set beside their name in `src/data/students.ts`, and the first fifteen in a new studio are all different. The save only holds who is in the studio, so older saves load with the same people in uniform. When you add a name, give it a uniform with `boy(...)` or `girl(...)`.

With everyone in black, people are told apart by hair, skin, height and uniform. A test checks that no two looks are too alike, so a new look needs its own hairstyle or clearly different colours.

`src/stage/figure.ts` cuts the clothes from the shape of the body, and draws skin only where it shows, so nothing pokes through. `src/stage/cloth.ts` gives black cloth a soft light along its edges, which keeps arms and legs readable against each other and a dark floor. `src/ui/portrait.ts` draws the portraits. See anyone in any move at `/gallery.html?move=toe-touch&dancer=5`: 0 to 3 are the first four, then everyone who might join, in order.

### Groups

There is always a main group, and beside it the player can make up to three sub-groups. Each holds up to fifteen dancers, so any group can be the whole studio. Someone can be in several groups or in none. The main group cannot be renamed or deleted. Groups cost nothing, and taking someone out of a group, or deleting it, never removes them from the studio. Only Let go does that.

Every group has its own current routine, ending, music and line-up. A new sub-group starts with a copy of the main group's routine. Saved routines are shared, so any group can load any of them, and saving over one does not change what another group is dancing.

The choice of group at the top of the Studio, Choreography and Competitions screens is the same one everywhere: the group chosen is the one being edited, the one on stage and the one that competes. Only its dancers earn experience, and the size bonus uses its size. Money, medals and open competitions belong to the studio.

Someone who is hired joins the main group. Someone who leaves the studio leaves every group. A group left with nobody keeps its routine, says so wherever it appears, and cannot perform until someone is put in it.

The rules are in `src/core/groups.ts`. The main group's routine and line-up are the ones in the game state itself, where they were before there were groups, so older saves load as they are, with everyone in the main group and no sub-groups. A save from when a group held ten keeps the same members, and the Studio screen offers to add the others.

The list of dancers on the Studio screen and the one for choosing a group's members can show one group, or only those in no group, and sort by name or by any skill. By keyboard, Up, Down, Home and End move through either list. `src/ui/roster.ts` has the tools they share.

A few strong dancers do not beat a full group. With four dancers trained evenly, no smaller group is ever likelier to score higher. In a team growing to seven or ten, leaving out the newest is better for a fifth to three fifths of the competitions, and the final still takes 37 or 38. Growing to fifteen that way, it is better for more than two thirds of them, and the final takes about 41, because those left out learn nothing. A group of three never wins the final, however well trained, because a fully trained one can expect only about 1,610 points. `npm run balance -- groups` prints the figures.

### The line-up

The plan beside the studio view shows the stage from above, with the audience at the bottom. Drag one dancer onto another, or choose one and then the other, and they change places. By keyboard, the arrow keys move around the plan, Enter picks a dancer and swaps, and Escape stops. The formation itself never changes, only who fills each place.

Each group has its own line-up. It is used in every rehearsal and competition and saved with the rest of the player's progress. A hire who joins the main group takes the place that opens on the audience's right. When someone leaves the studio or the group, the others close up in the same order. Saves from before there was a line-up have everyone where they always stood.

Position never changes how well anyone dances. It only decides who is near enough to be distracted [in class](#behaviour-in-class). `lineUp` in the game state is a list of ids by place, kept apart from `students`, whose order the dice follow. The same performance therefore gives each dancer the same result wherever they stand. `src/ui/lineUp.ts` draws the plan.

## Learning a dance

A group learns a dance by rehearsing it to the end. Whoever is there then knows it, apart from any moves they [missed](#behaviour-in-class). Whoever is away does not, until they come to a later rehearsal of it. Stopping early teaches nobody, and competing never teaches a dance.

Knowledge belongs to the dancer, so it goes with them to any group that dances the same routine. A dance is its moves in order and its ending. Music, places and names make no difference. When a routine changes, each dancer is compared with the closest dance they have learned, and only moves that are new or have been put somewhere else are unfamiliar. New hires know nothing. `src/core/knowledge.ts` has the rules.

The Choreography, Competitions and register screens show who has something to learn. A group can compete without knowing its dance, but the game asks first and shows the likely score both ways.

### The register

Every rehearsal starts with the register. Call a name, and a dancer who is there puts a hand up and answers. Then mark them here or away, or fill in the rest with one click. By keyboard, Enter calls, H and A mark, and the arrow keys move through the list. A wrong mark is pointed out before the rehearsal starts and costs nothing. It never changes who is really there. Each dancer's card on the Studio screen shows how many rehearsals they came to.

| Dancers | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 to 15 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| One away | never | 12% | 18% | 24% | 30% | 30% | 30% | 30% | 30% | 30% | 30% | 30% | 30% |
| Two away | never | never | never | 5% | 6% | 7% | 8% | 10% | 11% | 12% | 13% | 14% | 15% |

Who is away follows from the game's seed and the number of rehearsals finished, so loading the game again, putting a rehearsal off or stopping it early never changes it. The register and its marks are saved until the rehearsal has been danced to the end. Everyone turns up to competitions. `src/core/attendance.ts` has the rules.

### Confused on stage

A dancer who does not know a move stops, scratches their head and looks to the nearest person who does, then copies them late and by halves. Someone on their own looks about and at their feet. The list after a rehearsal marks those moves with a question mark. The movement is in `src/dance/confusion.ts` and goes on top of any move, so new moves need nothing extra. See it at `/gallery.html?move=pirouette&confused=1`, and add `&team=3` to see it beside two who know the move.

One in four not knowing the dance costs about 14% of the score, and a whole group that does not know it loses more than half. A player who rehearses each new dance once wins the final after about 39 competitions, one who repeats it until everyone knows it after 38, and one who never rehearses does not win it within 150. `npm run balance -- rehearsals` prints the figures.

## Coaching notes

After a rehearsal the player presses a dancer, on stage or in the list, says whether they are doing well or need work, and types them a note with up to three improvements. Finishing shows what came of each note and, only then, who did what. Notes are optional. They stay open, through a reload too, until the player finishes them, which they must do before rehearsing or competing again.

- **Spotting mistakes is up to the player.** Nothing on stage says what went wrong. A ring lights on the floor under anyone who slips, the same for a wobble, a stumble, a fall or being a quarter of a beat out. A rehearsal's score waits until the notes are finished, and competition results never say who slipped. Screen readers hear each move described as it happens.
- **Being lost is not a lack of skill.** The dice say what a confused dancer would have done had they known the move. If only being lost caused the mistake, the ring stays off and it does not count. Nobody can be judged on their timing in a move they do not know.
- **An improvement works** four times in five if the dancer really struggled with that skill in that rehearsal: a stumble, a fall, or two smaller slips. They go up exactly one level. Good or needs work is only feedback.
- **One wrong improvement spoils the note**, and nobody gains a level from it. Wrong means a skill the dancer never slipped in. If they slipped a little, too little to count as a struggle, that improvement does nothing and does no harm. Nor does a mistake that only came from being lost, because it can be seen on stage. Being late from being lost does not count as a slip in timing, and the player is told so before writing. The outcome says which improvement spoiled the note.
- **One note each** until the dancer next competes. A note that asks for no improvement does not use it up.
- **The text stays in the browser.** `src/core/readNote.ts` looks for skill words, move names and common misspellings, and leaves out praise. The player sees what it understood and can change it with one tap. Each dancer's last sixty notes are kept with the save.

Competitions needed to win the final:

| | 4 dancers | 10 | 15 |
| --- | --- | --- | --- |
| Trains, and spots every struggle | 23 | 25 | 25 |
| Trains, and spots half of them | 28 | 29 | 29 |
| Trains, and writes about every slip, however small | 23 | 24 | 24 |
| Trains, and asks for three skills at random | 31 | 31 | 33 |
| Trains, and asks for one skill at random | 32 | 31 | 32 |
| Trains, and never writes a note | 38 | 36 | 38 |
| Spots every struggle, but never trains | 37 | 34 | 34 |
| Neither | 82 | 61 | 61 |

`npm run balance -- notes` prints the figures, and `npm run balance -- notes targets=350,700,1050,1350,1540` tries other bronze targets.

The rules are in `src/core/notes.ts`. The save holds what went into the rehearsal, not what happened, so it plays out the same after a reload, and the dice for a note depend only on the rehearsal, the dancer and the skill.

## Behaviour in class

Now and then a dancer messes about in a rehearsal instead of dancing: chatting to a neighbour, pulling faces, poking someone or showing off. It never happens at a competition. It looks nothing like a slip, has a speech bubble and does not light the ring.

- **How often.** Nobody does in about two rehearsals out of three. One dancer does in 32%, and in a class of eight or more, two do in 6%. Everyone is equally likely to.
- **If nothing is said,** they keep it up for three moves. For one of those, the one or two dancers nearest stop to look.
- **Pressing them,** while they are at it or up to eight beats after, stops the music and offers to send them out or contact their parent. By keyboard, Tab reaches the names, the arrow keys move between them and Enter chooses. Anyone else is just getting on with it.
- **Sent out,** they walk off, and their place stays empty until the next rehearsal. They can still have a note for what they danced.
- **When their parent hears,** they get straight back to dancing, and behave for the next three rehearsals they come to. The messages and replies are in `src/data/parents.ts`. It is all pretend, and nothing is sent anywhere.

Anyone not dancing when a move reaches its `crux` misses it. They do not learn it, it scores nothing, and it is never counted as a mistake. They keep whatever they knew before, and learn the rest at another rehearsal. The list after the notes shows a dash.

Who messes about, how and when follows from the game's seed and the number of rehearsals finished, like who is away, so stopping early or loading the game again never changes it. Who is distracted depends on who stands nearby. The rules are in `src/core/mischief.ts` and the movement in `src/dance/mischief.ts`. See it at `/gallery.html?move=grapevine&does=poke&team=3`.

## Tricks and steps

Turns, leaps and jumps are tricks. Each has its own skill, and judges want at least one of each. Steps are grounded jazz for linking them, such as a grapevine or a Charleston. They use the timing skill, are easy (difficulty 1 to 3) and score by the same formula, so they are worth less than a hard trick. Judges never ask for one.

A routine has eight places for any move and two more that only steps can fill, so up to ten moves. The two are an allowance, not fixed positions: steps can go anywhere in the order, and they use their own places first. They are optional. Filling both adds about 24% to a new team's score and 12% to an expert team's. A third step takes a trick's place, which costs an expert team about 5%. `npm run balance -- steps` prints the figures. The limits are in `src/core/routine.ts`.

The medal targets assume the step places are used. A studio that trains needs about 38 competitions to win the final, or about 49 if it dances only one step. Without any it does not win it within 150.

## Endings

Every routine finishes on one of five poses, chosen below the moves. It does not use a place and scores nothing. The band builds up for a bar and the team hits the pose on the last chord and holds it. Dancers with weak timing arrive early or late.

## Saved routines

All groups share the saved routines. Use Save, Save as and Saved routines beside the routine's name on the Choreography screen. A saved routine keeps its ending and music. Saved routines are kept with the rest of your progress, and they survive Start again. The game asks before it replaces or deletes a saved routine, or drops one you have not saved. Saves from every earlier version still load. Routines from before endings get jazz hands, those from before there was a choice of music get jazz, and saves from before hiring keep their four dancers, in saves from before timing each dancer starts at 75% of their average experience in the other skills, and in saves from before the register everyone knows the current and saved routines.

## Music

There are seven tracks, all original and generated in the browser, with no audio files. The player picks one below the moves, can listen to a few bars, and the choice is saved with the routine. It never changes the score.

| Track | Tempo | Sound |
| --- | --- | --- |
| Jazz (the default) | 112 beats a minute | A swing in F: ride cymbal, brushes, walking bass, vibraphone |
| Pop | 124 | Dance pop in D: kick on every beat, claps, synth bass, chords and a hook |
| Classical | 102 | A minor, ending in the major: rippling piano, violins, cellos and plucked basses |
| Disco | 118 | E minor, ending in the major: kick on every beat, octave bass, open hi-hats, choked guitar and sweeping strings |
| Salsa | 104 | C minor: a two-three clave, congas, cowbell, a piano montuno and horns. It counts twice as fast as the dancers, so one bar here is two of its own |
| Hip-hop | 100 | B flat minor: a late, leaning beat, very low bass, electric piano and flute |
| Tango | 115 | G minor: bandoneon, short strings on every beat, a singing violin and the two last chords that end most tangos |

Each is a 16-bar tune that goes round until the last move, then a bar that builds to the final chord. The tempos stay between 100 and 124, where jumps look neither rushed nor floaty.

To add a track, write a `Track` like the ones in `src/music`, such as `jazz.ts` or `tango.ts`, and list it in `src/music/tracks.ts`. It says what to play in each bar, in the count-in and in the build. New instruments go in `ensemble.ts`, with their loudness and place in `instruments.ts`. Tests check that something marks every beat, that the tune repeats exactly, that the last chord meets the ending, and that no two tracks share their harmony or rhythm. A track's sounds are only made when it is about to play.

The music's clock drives the dance, so they cannot drift apart. If a browser has no sound, the dance keeps its own time. Pausing, or switching tabs, stops both.

## How to add a move

Moves are data. Add an entry to `turns.ts`, `leaps.ts`, `jumps.ts` or `steps.ts` in `src/data/moves` and it appears in the menu, scores and animates with no other changes.

```ts
{
  id: 'star-jump',          // never change this once released: saves use it
  name: 'Star jump',
  type: 'jump',             // 'turn', 'leap', 'jump' or 'step'
  difficulty: 4,            // 1 to 10
  beats: 4,                 // keep to multiples of 4 so moves stay on the count
  description: 'Arms and legs burst out into a big X.',
  animation: {
    hops: [{ from: 1.9, to: 3, height: 0.38 }],
    keys: [
      { at: 1.5, ...legs(LEGS.plie) },
      { at: 1.9, ...legs(LEGS.rise), ...both(ARMS.first) },
      { at: 2.45, over: IN_AIR, ...legs([0, 42, 45, 0, 2]), ...both([20, 134, 0, 2]) },
      { at: 3, ...legs(LEGS.rise), ...both(ARMS.second) },
      { at: 3.35, ...legs(LEGS.plie) },
    ],
  },
}
```

- **Keys** are poses at given beats. Playback glides smoothly through them. The neutral pose at the start and end is added for you.
- **Poses** are joint angles in degrees, explained in `src/dance/pose.ts`. Anything you leave out is neutral. `src/dance/poses.ts` has named arms and legs, and `plant()` works out a leg from where the foot should be.
- **`turn`** is the rotation so far (it must finish on a multiple of 360) and **`go`** is the distance travelled so far.
- **`over`** says which foot the dancer balances on, or `IN_AIR`.
- **`hops`** lift the body off the floor. Outside a hop, the dancer is always placed so the lowest foot touches the floor.
- **`crux`** is the beat when a wobble, stumble or fall is scored, and when the floor lights up. It defaults to the last landing.
- **`flaw`** adjusts how the move goes wrong. Most moves need none (see below).
- **Land on the beat.** The last landing, or the end of the last turn, must fall on a whole beat so it meets the music. A test checks this.

To see it, run `npm run dev` and open `/gallery.html?move=star-jump`, which shows frames side by side. Add `&outcome=fall`, `wobble` or `stumble` to check mistakes, or `&outcome=all` to compare them. `&seed=3` shows another variation. Then run `npm test`: every move is checked for feet or hands through the floor, sudden jerks, landing off the beat, and looking too much like another move. One test expects ten moves per type, with one trick at each difficulty, so update it when you add an eleventh. Another compares the original 30 tricks with a recording in `tests/fixtures/tricks.json`, so it fails if you change one by accident.

### How a move goes wrong

The outcome is rolled before the move is danced, so a mistake can start inside it. `src/dance/flaws.ts` spoils any move from about halfway, using only the move's own animation:

- **Turns and steps** slow down, tip off balance and stop short.
- **Leaps and jumps** stay low, close up, fall short and land early and uneven.

That runs straight into the wobble, stumble or fall in `mistakes.ts`, and the dancer is back on their spot, facing front, during the next move. The worse the mistake, the worse the move. The performance's seed varies the direction and moment, and neighbours tip opposite ways. Clean moves are never touched, and a test compares them with a recording in `tests/fixtures/clean.json`.

Five moves have their own `flaw` settings: attitude turn, arabesque turn and sissonne fall forwards because a leg is behind them, the illusion goes wrong earlier and falls forwards, and the calypso's legs droop.

### Steps and endings

These are written as footsteps instead of joint angles, with `footwork()` in `src/dance/footwork.ts`. Say where each foot is put and on which beat, where the hips go, and what the arms do. It works out the legs so a foot on the floor stays where it was put. Anything you leave out carries on from the cue before.

To add an ending, add an entry to `src/data/endings.ts`. It must arrive on `ENDING_HIT` and hold still, and tests check that. See it at `/gallery.html?move=hat-tip`, or all of them at `/gallery.html?type=ending`.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/core` | Rules: scoring, mistakes, timing, progression, the team and its groups, who knows which dance, attendance, coaching notes, routine editing, saving |
| `src/data` | Moves, endings, students, competitions |
| `src/dance` | Poses, skeleton, keyframe playback, mistakes, confusion, and who is where on each beat |
| `src/music` | The tracks, the instruments, playback and the shared clock |
| `src/stage` | Three.js: figures, scenery, camera |
| `src/ui` | Screens and styles |
| `tools` | Balance simulation and the move gallery |
