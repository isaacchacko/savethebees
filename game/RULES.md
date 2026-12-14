# War Games: the player's manual

You build a platoon and write the instructions its units follow. Then two platoons fight with no human input. A match ends when one side has no units left, or after 180 seconds. At the time limit, the side with the larger share of its starting health wins. A difference of less than 5% is a draw.

## Units and budget

A platoon costs at most **20** points.

| Unit | Cost | Health | Speed | Gun | Range | Reload | Damage | Special |
|---|---|---|---|---|---|---|---|---|
| marine | 2 | 100 | 2.2 | rifle, fast bullet (30/s) | 0 to 13 | 2.4 s | 11 | turns fast |
| tank | 7 | 500 | 1.1 | cannon, slow shell (9/s) | 3 to 20 | 4 s | 80, plus 30 to all other units within 1.5 of the hit | shells go through up to 3 cells of built wall and blast a crater; the hull turns slowly, and the turret turns at 0.8 rad/s; needs a gap two units wide to pass |
| engineer | 2 | 90 | 1.8 | none | | | | `fortify` and `wall off` build walls; `build turret` puts up a turret; `repair` mends tanks and turrets (20 a second) |
| tech | 3 | 80 | 1.9 | none | | | | `heal` mends soldiers (16 a second); the only unit that can `shout` |

An engineer's turret can't be bought: it takes 4 s of the engineer's work, and an engineer can build as many as it likes: `my turret stands` tells it whether one it built still stands. It has 150 health and a light gun (9 damage every 2 s, range 14), sees all round, can't move, and fires by itself at the weakest enemy it can hit.

Vision: marine 18, tank 20, engineer 14, tech 16. Each unit sees in a cone in front of it and all around within 3. Ground and walls block vision.

## The hill

A low plateau in the middle of the field, a step up, is the hill. For every second one side has units on it and the other has none, that side holds it; the first side to hold it for 60 seconds in all wins on the spot. Turrets don't count. A unit is on the hill when it stands within 4 of the hill's center; the plateau's top is a little wider, so a unit at its very edge is not on it. Wiping out the other side still wins too, and so does leading on health at the time limit.

## The maps

A match is played on one of four maps, each mirrored through its middle so neither side starts with better ground, and each with the hill in the middle:

- **field**: open ground with berms and rocks.
- **river**: the hill is an island between two channels too deep to climb out of. Each channel has a wide bridge and a narrow one only soldiers fit across.
- **pass**: a ridge on each side of the hill with three gaps, only one of them wide enough for a tank.
- **town**: blocks of buildings too tall to see over, with streets just wide enough for a tank.

## The field

- The field is 48 by 28, in 3D. Blue starts at the left, and red at the right. The field is mirrored, so the two sides start equal. Hills rise along its edges.
- The ground is made of cells half a unit on a side. A unit can step up or down one cell; two cells or more, up a wall or out of a pit, stop it. A tank also needs a gap at least two units wide.
- Shots fly straight, with no drop, from the muzzle to where the target stood. Ground and walls stop them. A wall one unit high blocks shots but not sight; a wall one and a half units high blocks both.
- A tank shell blasts a crater: it clears the ground within a unit of where it lands, walls and earth alike. Shells that land in the open dig pits; enough of them make a moat. A shell goes through built wall up to three cells thick, and clears those cells on its way; it bursts in the fourth cell, or on the first earth or unit it meets. A tank counts such a wall as no cover, so `covered` and `exposed` treat it as open.
- An engineer builds walls a cell at a time, every 0.6 s, up to one and a half units over the ground it stands on. `fortify between me and T` raises the spot in front of it. `wall off T` builds a line across T's way in, out to eight units each side.
- Units remember where they last saw each enemy. `advance` heads for the nearest place an enemy was last seen, and toward the enemy's end of the field when there's none.

## How a unit thinks

- Every 0.25 s, each unit reads its program from the top down. The first rule whose conditions are all true sets the unit's action.
- If a rule's action names a target that does not exist, the rule does not count, and the unit reads the next rule.
- A unit does **one action at a time**. Its gun reloads during all actions.
- `shoot` turns the gun onto the target and holds it steady for a short time (0.5 s for a marine, 1 s for a tank). The gun fires when it is steady, loaded, in range, the target is in sight, and no cover and no ally blocks the shot. Otherwise the unit holds its fire and keeps its gun on the target.
- A shot flies straight to the point where the target stood when the gun fired. A target that moves away in time is missed. Shots hit the first unit in their path, so **friendly fire is on**, though a unit won't fire while it sees an ally in its line of fire, and a tank won't fire a shell whose blast would catch an ally.
- Techs and engineers can mend one unit together. Each mender after the first adds half of what the mender before it adds.
- Each game shuffles the start positions and reloads a little, so no two games play out the same.
- A unit knows only the enemies that it sees. A tech's `shout` can tell allies about a target that they cannot see.

## Programs: no numbers

A program can contain no digits. The engine turns the words into numbers.

```
army "Name"

program rifle:
  when dying : retreat from nearest enemy
  when nearest enemy tank about to fire and nearest enemy tank aiming at me : strafe nearest enemy tank
  when nearest enemy in range and nearest enemy exposed : shoot nearest enemy
  when nearest enemy seen : approach nearest enemy
  otherwise : advance

units:
  4 marine rifle
```

A rule is `when <condition> [and <condition> ...] : <action>` or `otherwise : <action>`. A `#` starts a comment. Several units can share a program, and each unit can have its own.

### Targets

- `[nearest | farthest | weakest | strongest] [hurt | dying] (enemy | ally) [marine | tank | engineer | tech | turret]`. The default pick is `nearest`. Examples: `weakest enemy`, `nearest hurt ally`, `farthest enemy tank`.
- `target of "topic"`: the unit that the last shout on that topic named. A shout stays fresh for 6 s.
- `me`.
- Places: `the hill`, `enemy side` and `our side`, the far end of the field straight ahead of the unit, or its own end. A place works only with `approach`, `retreat from`, `wall off` and `fortify between me and`; with these, an engineer can build before it sees an enemy.
- Enemies are only the ones that this unit sees. Allies are all living allies except `me`.

### Conditions

- About yourself: `dying` (below 30% health), `hurt` (below 70%), `fresh`, `reloading`, `ready`, `alone` (no ally within 6), `outnumbered` (more enemies in sight than allies within 10), `outnumbering`, `incoming` (an enemy shot fired at you is in flight), `shell incoming` and `bullet incoming` (the same for a tank shell or a bullet only), `my turret stands` (a turret you built still stands), `heard "topic"`, `we hold the hill`, `they hold the hill`, `hill contested` (both sides on it), `on the hill`.
- About a target: `<target>` followed by one of `seen` (the target exists), `in range`, `too close` (inside your own minimum range; only a tank has one), `out of range`, `near` (within 5), `far` (beyond 15), `can hit me` (T has a gun, you stand between its minimum range and its reach, and nothing blocks the line; where its gun points now doesn't matter), `in sight`, `hidden`, `exposed` (no cover blocks your shot), `covered`, `reloading`, `ready`, `about to fire` (loaded and steadying its aim), `aiming at me`, `dying`, `hurt`, `fresh`. A bare `<target>` means `seen`.
- `not <condition>`.

### Actions

| Action | What it does |
|---|---|
| `advance` / `fall back` | move toward the enemy's side or your own |
| `approach T` | move toward T until it is well within your range (to within 1.5 if you have no gun) |
| `close in on T` | move right up to T: as close as your gun still fires, so a marine ends up inside a tank's minimum range, where the tank can't hit it |
| `retreat from T` | move straight away from T |
| `strafe T` | move from side to side across T's line of fire, facing T |
| `keep range from T` | stay near the edge of your range from T, and strafe there |
| `flank T` | move round to T's side |
| `follow T` | stay within 2 of T |
| `take cover from T` | go to the nearest spot behind tall cover from T |
| `hold` / `wait` | stand still |
| `shoot T` | see above |
| `breach T` | tank only: shell the first tall cover on the line to T, to open a way through |
| `heal T` | tech only: walk to T, a soldier (marine, engineer or tech), and heal it; tanks and turrets need an engineer's `repair` |
| `repair T` | engineer only: walk to T, a tank or a turret, and repair it |
| `build turret [toward T]` | engineer only: put up a turret in front of you, facing T if you name one. The work starts again from nothing if the engineer changes action or target, or the spot is blocked |
| `wall off T` | engineer only: build a line of wall across T's way in |
| `shout "topic" [T]` | tech only: every ally within 18 hears the topic and the target, once a second. The enemy doesn't hear it |
| `fortify between me and T` | engineer only: raise cover between you and T |

### `shoot` already waits for the reload

`shoot T` turns your gun onto T while it reloads, and fires as soon as it is loaded. So a rule like `when ready and nearest enemy in range : shoot nearest enemy` makes the gun start to turn only once it is loaded, and it fires later. For a tank, whose turret turns slowly, this halves its fire. Use `ready` only when you want to do something else between shots, like a marine that moves while it reloads. The editor marks such rules with a tip.

## The editor

The editor in the game knows the whole language:

- It colors each word by what it is: an action, a condition, a target, a place or a topic. A word it doesn't know gets a wavy underline.
- As you type, a list shows the words that can come next, with what each one means. Tab or Enter takes one; the arrow keys move through the list; Escape closes it; Ctrl+Space opens it again.
- Below the text, it explains the word under the cursor, and shows errors and tips with their line. A line you are still typing is not marked as an error.
- It warns about rules after `otherwise` (they never run), a program with no `otherwise` (its units stand still when no rule applies), a program no unit runs, and an action a unit's kind can't do.
- The buttons under the text add a starter program for a kind, and a unit to run it.
- The reference beside it lists every word. Hover a word to see what it means, and click it to put it in at the cursor.

## Test your platoon

Run these from the repository's root; paths are relative to it. The archetypes in `game/meta/` make a good field to test against.

```sh
npm run arena -- check <file>.war
npm run arena -- match <yours>.war game/meta/hive.war --games 10 --log
npm run arena -- ladder <folder> --games 10
node scripts/fun.ts <folder> --games 6
```

`match` plays each side as blue and as red in turn. It prints each result, the kills, and the accuracy, damage and deaths per unit type. `ladder` plays every platoon in the folder against every other one and rates them with Elo. `fun.ts` plays every platoon in a folder against every other and reports the win rates, how games end, and what each kind of unit is worth per point.

`fun.ts` also runs a canary for stuck units. It flags a unit that gets nothing done for 8 s: **blocked** if it kept trying to move, **idle** if its `shoot`, `breach`, `heal`, `repair` or `build turret` did nothing. It prints the flags per game, and `--stuck` lists each kind with its platoon, line, map and place. In a match on screen, a flagged unit's label says "stuck".

Every 4 games of a pairing cover the four maps, and every 8 play each map from each side. The seeds are fixed: a test run twice gives the same results, so a small change to a program can leave the score as it was. Play more games to see small differences.

## Patch notes: season 3

- Menders work together on one unit. Each mender after the first adds half of what the mender before it adds, so two give one and a half times the rate and three give one and three quarters.
- Tank shells pierce built wall up to three cells thick. Earth and units still stop them.
- Turrets have no limit. An engineer builds one every 4 s for as long as its rule holds. Before, the limit was three a side, but engineers that started together all finished, so a side often had more.
- Only the shouter's own side hears a shout. Before, an enemy tech's shout on the same topic named one of your own units as `target of` it, and your units shot their own side.
- `shoot` never fires on a unit of its own side. A shot also waits while an ally stands beside its line, not only on it, because a shot strays.
- New words: `close in on T`; `near`, `far` and `can hit me` about a target; `shell incoming`, `bullet incoming` and `my turret stands` about yourself.
- A place (`the hill`, `enemy side`, `our side`) is accepted only where an action can use it, and a unit line must name a kind you can buy. Errors name the line.
- The editor suggests words as you type, explains them, and warns about common mistakes.
- The six archetypes in `game/meta/` were each tuned by an agent against the others.

## Patch notes: season 2

These notes record the changes at the time. Later seasons changed some numbers again; the tables above are current.

Season 1 ended with three tanks and a marine beating everything. Changes:

- Tanks cost 7 (was 6), so a platoon holds at most two. Splash is 25 within 1.0 (was 37 within 1.3).
- New condition `incoming`: true while an enemy shot fired at you is in flight. In season 1 a marine could only react before a tank fired (`about to fire`), not while its shell flew.
- Units hold fire while an ally stands in their line of fire. In season 1 tanks often killed their own units.
- New action `breach T` for tanks.
- Heals are 16 a second (was 12), and fortify adds a step every 0.6 s (was 1 s).
- Games now vary: start positions and reloads shuffle with each game's seed.
