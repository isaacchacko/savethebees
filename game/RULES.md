# War Games: the player's manual

You build a platoon and write the instructions its units follow. Then two platoons fight with no human input. A match ends when one side has no units left, or after 180 seconds. At the time limit, the side with the larger share of its starting health wins. A difference of less than 5% is a draw.

## Units and budget

A platoon costs at most **20** points.

| Unit | Cost | Health | Speed | Gun | Range | Reload | Damage | Special |
|---|---|---|---|---|---|---|---|---|
| marine | 2 | 100 | 2.2 | rifle, fast bullet (30/s) | 0 to 13 | 2.4 s | 11 | turns fast |
| tank | 7 | 500 | 1.1 | cannon, slow shell (9/s) | 3 to 20 | 4 s | 80, plus 30 to all other units within 1.5 of the hit | shells blast a crater; the hull turns slowly, and the turret turns at 0.8 rad/s; needs a gap two units wide to pass |
| engineer | 2 | 90 | 1.8 | none | | | | `fortify` and `wall off` build walls; `build turret` puts up a turret; `repair` mends tanks and turrets (20 a second) |
| tech | 3 | 80 | 1.9 | none | | | | `heal` mends soldiers (16 a second); the only unit that can `shout` |

An engineer's turret can't be bought: it takes 4 s of the engineer's work, each engineer can have one standing at a time, and a side can have at most three. It has 150 health and a light gun (9 damage every 2 s, range 14), sees all round, can't move, and fires by itself at the weakest enemy it can hit.

Vision: marine 18, tank 20, engineer 14, tech 16. Each unit sees in a cone in front of it and all around within 3. Ground and walls block vision.

## The hill

A low plateau in the middle of the field, a step up, is the hill. For every second one side has units on it and the other has none, that side holds it; the first side to hold it for 60 seconds in all wins on the spot. Turrets don't count. Wiping out the other side still wins too, and so does leading on health at the time limit.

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
- A tank shell blasts a crater: it clears the ground within a unit of where it lands, walls and earth alike. Shells that land in the open dig pits; enough of them make a moat.
- An engineer builds walls a cell at a time, every 0.6 s, up to one and a half units over the ground it stands on. `fortify between me and T` raises the spot in front of it. `wall off T` builds a line across T's way in, out to eight units each side.
- Units remember where they last saw each enemy. `advance` heads for the nearest place an enemy was last seen, and toward the enemy's end of the field when there's none.

## How a unit thinks

- Every 0.25 s, each unit reads its program from the top down. The first rule whose conditions are all true sets the unit's action.
- If a rule's action names a target that does not exist, the rule does not count, and the unit reads the next rule.
- A unit does **one action at a time**. Its gun reloads during all actions.
- `shoot` turns the gun onto the target and holds it steady for a short time (0.5 s for a marine, 1 s for a tank). The gun fires when it is steady, loaded, in range, the target is in sight, and no cover and no ally blocks the shot. Otherwise the unit holds its fire and keeps its gun on the target.
- A shot flies straight to the point where the target stood when the gun fired. A target that moves away in time is missed. Shots hit the first unit in their path, so **friendly fire is on**, though a unit won't fire while it sees an ally in its line of fire, and a tank won't fire a shell whose blast would catch an ally.
- Only one tech or engineer can mend a unit at a time; a second one waits its turn.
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

- About yourself: `dying` (below 30% health), `hurt` (below 70%), `fresh`, `reloading`, `ready`, `alone` (no ally within 6), `outnumbered` (more enemies in sight than allies within 10), `outnumbering`, `incoming` (an enemy shot fired at you is in flight), `heard "topic"`, `we hold the hill`, `they hold the hill`, `hill contested` (both sides on it), `on the hill`.
- About a target: `<target>` followed by one of `seen` (the target exists), `in range`, `too close` (inside your minimum range), `out of range`, `in sight`, `hidden`, `exposed` (no cover blocks your shot), `covered`, `reloading`, `ready`, `about to fire` (loaded and steadying its aim), `aiming at me`, `dying`, `hurt`, `fresh`. A bare `<target>` means `seen`.
- `not <condition>`.

### Actions

| Action | What it does |
|---|---|
| `advance` / `fall back` | move toward the enemy's side or your own |
| `approach T` | move toward T until it is well within your range (to within 1.5 if you have no gun) |
| `retreat from T` | move straight away from T |
| `strafe T` | move from side to side across T's line of fire, facing T |
| `keep range from T` | stay near the edge of your range from T, and strafe there |
| `flank T` | move round to T's side |
| `follow T` | stay within 2 of T |
| `take cover from T` | go to the nearest spot behind tall cover from T |
| `hold` / `wait` | stand still |
| `shoot T` | see above |
| `breach T` | tank only: shell the first tall cover on the line to T, to open a way through |
| `heal T` | tech only: walk to T, a soldier, and heal it |
| `repair T` | engineer only: walk to T, a tank or a turret, and repair it |
| `build turret [toward T]` | engineer only: put up a turret in front of you, facing T if you name one |
| `wall off T` | engineer only: build a line of wall across T's way in |
| `shout "topic" [T]` | tech only: every unit within 16, of either side, hears the topic and the target, once a second |
| `fortify between me and T` | engineer only: raise cover between you and T |

## Test your platoon

Run these from the repository's root; paths are relative to it. The archetypes in `game/meta/` make a good field to test against.

```sh
npm run arena -- check <file>.war
npm run arena -- match <yours>.war game/meta/hive.war --games 10 --log
npm run arena -- ladder <folder> --games 10
node scripts/fun.ts <folder> --games 6
```

`match` plays each side as blue and as red in turn. It prints each result, the kills, and the accuracy, damage and deaths per unit type. `ladder` plays every platoon in the folder against every other one and rates them with Elo. `fun.ts` plays every platoon in a folder against every other and reports the win rates, how games end, and what each kind of unit is worth per point.

## Patch notes: season 2

Season 1 ended with three tanks and a marine beating everything. Changes:

- Tanks cost 7 (was 6), so a platoon holds at most two. Splash is 25 within 1.0 (was 37 within 1.3).
- New condition `incoming`: true while an enemy shot fired at you is in flight. In season 1 a marine could only react before a tank fired (`about to fire`), not while its shell flew.
- Units hold fire while an ally stands in their line of fire. In season 1 tanks often killed their own units.
- New action `breach T` for tanks.
- Heals are 16 a second (was 12), and fortify adds a step every 0.6 s (was 1 s).
- Games now vary: start positions and reloads shuffle with each game's seed.
