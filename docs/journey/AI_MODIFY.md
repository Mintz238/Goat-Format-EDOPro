# Journey on the AI_modify branch: "The Torn Book" (Cuốn Sách Rách)

Branch only. Main keeps the 24-floor run of v1.23. Everything here may change saved runs (own save folder).

## Idea

The Millennium Book, which remembers every great duel, was torn apart. Its pages became lands. The Keeper
(`phantom_duelist`) sends the player into them to bring the pages back. Every run is one **chapter**; what stays after
a run are **memory shards**, unlocked **souls**, relics seen, story pages. The Keeper is not what they seem: in the last
chapter the last enemy is the player's own shadow, with the deck of their last won run.

Split of duties, kept strictly: **sigils act inside duels** (Lua), **relics act outside duels** (run logic, TypeScript).

## Parts

| Part | File | What |
| --- | --- | --- |
| Regions, chapters, darkness levels | `app/src/journey/world.ts` | lands with a law, enemy pools, a boss; chapters are lists of stages |
| Souls (who guides the run) | `heroes.ts` | one duel power (env kind `soul`, P01..) + one rule outside duels |
| Relics | `relics.ts` | 40 or so run-long items |
| Shards, tree, achievements | `meta.ts` | progress between runs |
| Contracts | `contracts.ts` | optional conditions of a duel for more reward |
| Shadow games | `games.ts` | small games on `game` nodes |
| Story | `story.ts` | scenes, boss lines, epilogues |
| Tuning | `tune.ts` | `runData(data, run)`: the JourneyData this run really uses |

`runData` clones the economy and environment tables and lets chapter, level, soul, perks and relics change them. The
rest of the run logic keeps reading `data.economy` and never asks who changed a number.

## Run shape

- A chapter is a list of stages; a stage is a region of 6 or 8 floors that ends in its boss. The map holds the floors
  drawn so far: when a boss falls (and the chapter goes on) the player picks a boss relic, then the next land out of
  2 or 3, and its floors are appended. Floor numbers keep counting.
- `depth` = strength of a floor: `1 + (floor - 1) * scale` (+ level). Enemy LP, decks, mods and sigils read depth.
- Endless: stages never end; after the 3rd land every new one also adds a mutator.

## Laws, powers, souls

New kinds of env defs in `data/journey/environments.json`, rules in `engine/journey/journey_realm.lua`:

- `law` L01..: rule of a land for both sides, sent with the enemy's sigils.
- `power` X01..: what one boss does, always a visible clock or a choice the player can play around.
- `soul` P01..: the power of the soul the player follows.

## Darkness levels

Per chapter, 0..15, each adds one rule and keeps the ones below; a win opens the next one. +10 % shards per level.
