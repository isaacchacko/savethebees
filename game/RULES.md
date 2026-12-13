# War Games: the player's manual

You build a platoon and write the instructions its units follow. Then two platoons fight with no human input. A match ends when one side has no units left, or after 180 seconds. At the time limit, the side with the larger share of its starting health wins. A difference of less than 5% is a draw.

## Units and budget

A platoon costs at most **20** points.

| Unit | Cost | Health | Speed | Gun | Range | Reload | Damage | Special |
|---|---|---|---|---|---|---|---|---|
| marine | 2 | 100 | 2.0 | rifle, fast bullet (14/s) | 0 to 12 | 2.4 s | 14 | turns fast |
| tank | 7 | 340 | 0.9 | cannon, slow shell (7/s) | 3 to 18 | 7 s | 75, plus 25 to all other units within 1.0 of the hit | shells destroy cover; the hull turns slowly, and the turret turns at 0.7 rad/s |
| engineer | 2 | 90 | 1.6 | none | | | | `fortify` raises cover |
| tech | 3 | 80 | 1.7 | none | | | | `heal` (16 health a second, within 1.5); the only unit that can `shout` |

Vision: marine 16, tank 18, engineer 12, tech 14. Each unit sees in a cone in front of it and all around within 3. Cover blocks vision.

## The field

- The field is 40 by 24. Blue starts at the left, and red at the right. The field is mirrored, so the two sides start equal.
- Cover has heights in steps of 0.5. Cover of 1.0 or more blocks shots, because shots fly at chest height. Cover of 1.5 or more also blocks vision. Units cannot walk through cover of 0.5 or more.
- A tank shell lowers the cover around its hit point. An engineer's `fortify` raises one cell of cover by one step every 0.6 s, at a point between itself and its target.

## How a unit thinks

- Every 0.25 s, each unit reads its program from the top down. The first rule whose conditions are all true sets the unit's action.
- If a rule's action names a target that does not exist, the rule does not count, and the unit reads the next rule.
- A unit does **one action at a time**. Its gun reloads during all actions.
- `shoot` turns the gun onto the target and holds it steady for a short time (0.5 s for a marine, 1 s for a tank). The gun fires when it is steady, loaded, in range, the target is in sight, and no cover and no ally blocks the shot. Otherwise the unit holds its fire and keeps its gun on the target.
- A shot flies straight to the point where the target stood when the gun fired. A target that moves away in time is missed. Shots hit the first unit in their path, so **friendly fire is on**, though a unit won't fire while it sees an ally in its line of fire.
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

- `[nearest | farthest | weakest | strongest] [hurt | dying] (enemy | ally) [marine | tank | engineer | tech]`. The default pick is `nearest`. Examples: `weakest enemy`, `nearest hurt ally`, `farthest enemy tank`.
- `target of "topic"`: the unit that the last shout on that topic named. A shout stays fresh for 6 s.
- `me`.
- Enemies are only the ones that this unit sees. Allies are all living allies except `me`.

### Conditions

- About yourself: `dying` (below 30% health), `hurt` (below 70%), `fresh`, `reloading`, `ready`, `alone` (no ally within 6), `outnumbered` (more enemies in sight than allies within 10), `outnumbering`, `incoming` (an enemy shot fired at you is in flight), `heard "topic"`.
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
| `heal T` | tech only: walk to T and heal it |
| `shout "topic" [T]` | tech only: every unit within 16, of either side, hears the topic and the target, once a second |
| `fortify between me and T` | engineer only: raise cover between you and T |

## Test your platoon

```sh
npm run arena -- check game/armies/<file>.war
npm run arena -- match game/armies/<yours>.war game/armies/house.war --games 10 --log
npm run arena -- ladder game/armies --games 10
```

`match` plays each side as blue and as red in turn. It prints each result, the kills, and the accuracy, damage and deaths per unit type. `ladder` plays every platoon in the folder against every other one and rates them with Elo.

## Patch notes: season 2

Season 1 ended with three tanks and a marine beating everything. Changes:

- Tanks cost 7 (was 6), so a platoon holds at most two. Splash is 25 within 1.0 (was 37 within 1.3).
- New condition `incoming`: true while an enemy shot fired at you is in flight. In season 1 a marine could only react before a tank fired (`about to fire`), not while its shell flew.
- Units hold fire while an ally stands in their line of fire. In season 1 tanks often killed their own units.
- New action `breach T` for tanks.
- Heals are 16 a second (was 12), and fortify adds a step every 0.6 s (was 1 s).
- Games now vary: start positions and reloads shuffle with each game's seed.
