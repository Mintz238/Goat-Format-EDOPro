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
| How cards and packs fit | `synergy.ts`, `ui/DeckTies.tsx` | link cards, fitting rewards, formulas of two packs, deck check-up: see [PACK_LINKS.md](PACK_LINKS.md) |
| Contracts | `contracts.ts` | optional conditions of a duel for more reward |
| Shadow games | `games.ts` | small games on `game` nodes; one of them is an endgame from `puzzles.ts` |
| Nemesis | `nemesis.ts` | who ended the last run comes back with the player's best card |
| Hall and arena | `hall.ts` | decks of won runs are kept; one of them can fight boss after boss |
| Written pages | `twists.ts` | rules the player switches on for a run, and codes to share a run |
| Guests | `camp.ts` | another soul may sit at a rest site with two offers of its own |
| Endgames | `puzzles.ts` | 24 boards that must be won in one turn, with the real engine (tab "Cờ thế") |
| Bonds | `bonds.ts` | travelling with a soul opens talks and puts its favourite card into the starting deck |
| Story | `story.ts` | scenes, boss lines, epilogues |
| Boss of the week | `raid.ts` | the Page Eater: five faces that keep their wounds, fought with won decks |
| Notes | `notes.ts` | three small wishes of the Keeper that pay shards (tab "Hôm nay", bag, end of a run) |
| Tales | `chronicle.ts` | every run is told as a page of the book (Book tab, end of a run) |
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

## Nemesis

A lost duel that ends a run (not a daily run, not given up, not the Shadow) leaves a grudge in `meta.nemesis`: the enemy, how
often it ended a run, and up to 3 cards it took (best mods, then ATK; Main Deck only). One at a time: the first one waits
until it is beaten, whoever else wins meanwhile.

- In the next runs it stands on one fight of every land (`MapNode.nemesis`, face on the map), always on a floor with
  another way, never on the first 3 floors. It duels like an elite, +10 % LP per win after the first (at most 40 %), and
  plays 2 or 3 copies of every card it took, without mods only the player may have.
- Beaten: `revenge` screen. Take the cards back (the first one has one more tier A mod) or make peace (+15 shards per
  win, and the next boss loses 15 % LP: `run.ally`). Then the usual prize of an elite.
- Tests: `app/test/journey/nemesis.test.ts`.

## Bonds

Points per soul in `meta.bond`, added by `settleRun` for the soul of a finished run (not a daily one): a floor 1, a land boss 4,
a won chapter 12. Levels at 12, 36, 80 and 150 points:

1. first talk; 2. the soul's favourite card (`SIGNATURE`) is in the starting deck; 3. second talk, the card has a tier B mod;
4. third talk, and a tier A mod too.

- The hub writes the level into `RunRules.bond` when a run starts; `bondCard` in `run.ts` makes the card with its own random
  numbers, so the map of a seed does not change. A daily run has no bond.
- The 48 talks are scenes like the story's; a read one is remembered in `meta.story` as `bond:<soul>:<n>`. They hint at the torn
  book but never say who tore it.
- Tests: `app/test/journey/bonds.test.ts` (also checks that every talk fits the box and every picture is in the pool).

## Endless growth

What the player collects in an endless chapter multiplies (modifiers, sigils, relics, growing cards), so past depth 20 the enemies
multiply too (`app/src/journey/abyss.ts`, `endless` in `tune.ts`). Everything follows the depth only, never the player's strength.

- LP: the usual line × 1.03 per floor. Depth 40 has about twice, 60 four times, 90 ten times the LP of a plain line.
- ATK and DEF: one sigil every enemy there has, `X24` (kind `pressure`, right behind its own sigil): 450 × (1.05 ^ floors − 1).
  Depth 40: +740, 60: +2700, 90: +13000. The sigil shows its number; the bag shows it too.
- Modifiers: more modded cards, of higher tiers, with a second and third modifier (rows up to 36, 54, 78 and beyond).
- Sigils: higher tiers (rates up to 36, 54, 78 and beyond), but not more of them.
- The arena counts 60% of a floor (`Knobs.abyss`), a round there holds one duel only.

The fixed numbers of the sigils follow, for both sides, a land at a time (`Knobs.sigilDepth`, `EnvDef.scale`): `atk` and `hit` (LP the
other side loses) of the player follow the ATK and LP of the enemies to the power 0.65, everything that hits the player and what they
heal grows 4% per floor, `limit` ("a monster with at most {v} ATK") rises by the pressure. The number told is the number sent.

Modifiers follow too (`ModDef.scale`, `modScaled`, `tools/mod_scale.py`): `atk` to the power 0.8 and `hit` 0.85, more than the sigils,
because they work only while their card is there. Two things were far stronger in the tower than in a journey, whose duels are half as
long: a % that comes back turn after turn, and milling. So `share` leaves 45% of the number there (Wellspring, Embers, Spell Mending,
Spoils of War, Logistics, Offering, Friendship, Soul Urn; Tithe, Upkeep, Chain Renewal), and Erosion never takes the last 20 cards of a
Deck, Slipping Away never the last 10. `EnvDef.deep_vi/deep_en` is the sentence for such a rule, shown in the endless chapters only.
Harm sigils on ATK follow to the power 0.5. Chaos (F10) does not grow: it hits the player's one big monster more often than the enemy's.

Damage in % of the starting LP counts from the LP still left in the endless chapters (the `MAXLP` rule with data {1},
`JOURNEY_BURN_SHARE`), so no pile of such sigils ends a duel in one blow and none is capped. Texts change with it (`leftWords`).

Measured with bots (`3 × LP, 4 more cards, simple foe` as a stand-in for a good player, 24 duels per band): 33% at 25-34, 17% at
35-46, 21% at 47-60, 12% at 61-90. Before: 6 / 38 / 12 / 38%, and 88% past 90.

## Hall and arena

Every won run (also a classic or a daily one) leaves deck, sigils, relics and max LP in `meta.hall` (12 decks; a full hall drops
the one that did worst in the arena, the oldest first). A save from before the hall uses `meta.lastWin`.

- The chapter `arena` (`ChapterDef.arena`) opens with the first deck. `newArenaRun` starts without a draft, with the soul the deck
  was won with; relics have their charges back.
- A round is a land of 2 floors: three stops without a duel, then a boss. Strength 13.5 in round 1 and 3 more per round
  (`from`, `scale`); one mutation after every third round; a boss gives 500 max LP instead of 1500.
- Every fifth round is the Blank Page with the Shadow, who plays another deck of the hall (`shadowOf`).
- It ends with the first lost duel (relics that save a run still work). It leaves no nemesis. `meta.arena` and
  `HallEntry.best` keep the most bosses beaten; feats at 5 and 10.
- Tests: `app/test/journey/hall.test.ts`.

## Written pages

The tab "Write" switches rules on for one run (`RunRules.twists`, list `TWISTS`): harder ones, easier ones, odd ones, and the ten
mutations. `pts` is the change of the memory shards in percent (never below -80 in all). A page with a sum below 0 opens no
chapter, darkness level or feat and sets no tower record.

- Rules in numbers have a `tune` (applied after darkness, before relics); the others are named in `run.ts` (`hasTwist`).
- `pageCode` packs chapter, darkness, soul, rules and seed into 16 letters with a checksum; the end screen and the bag show it.
  `readCode` forgives small letters, spaces and 0/O, 1/I/L. The lists it counts in (`CHAPTERS`, `SOULS`, `TWISTS`) may only grow at
  the end; `MUTATIONS` in `world.ts` must not change its order.
- A run from a code is a `guest`: no perks, no bond card, no nemesis, so both players get the same start; it opens nothing.
- Tests: `app/test/journey/twists.test.ts`.

## Guests

At a rest site in the lands another soul may sit by the fire (`GUEST_CHANCE`, at most one per land, nobody twice in a run, never
the player's own soul, the boss of the land or the nemesis). The screen `camp` comes before the rest site itself: two offers of
that soul (`GUESTS`, prices and gains as data in `CampGain`), or just sitting together. All three bring bond points
(`run.met`, added to `meta.bond` at the end of the run). Offers are texts made from the data, so they cannot say anything else
than what happens. Tests: `app/test/journey/camp.test.ts`.

## Parcels ("Bưu kiện")

After the second stop of a land (never the last one of a chapter) somebody may ask the player to carry a parcel (`parcels.ts`, chance
`PARCEL_CHANCE`, at most one per land, no parcel twice in a run, nobody who is the soul, the boss or the nemesis). Its cards go into the deck
(`RunCard.parcel`) and are drawn like any others; the bag and a 📦 in the deck list show them. When the boss has fallen the receiver waits at
the gate: hand them over (`pay`, a `CampGain`), hand over what is left (`LIGHT_PAY`), or keep them for a curse (`KEEP_PRICE`).
The offer is made in `toMap` with random numbers of its own, so the map of a seed does not change. `run.post` is the state. A nemesis never
takes a card of a parcel. Tests: `test/journey/parcels.test.ts`.

## Wonders

Every land has one place that exists nowhere else (`app/src/journey/wonders.ts`): one node of kind `wonder` on a middle
floor of each 6 or 8 floor land, always with another way past it (`placeWonder` in run.ts). The map shows its picture,
the crossroads show its name. Three deals, one of them may be done once; walking on is free. What makes them different
from events: many change the land itself.

- The boss: LP (`StageState.bossLp`, never below -60%), or its power sigil is taken off the boss node (`unpowered`).
- The law: asleep until the next land (`quiet`) or replaced by the law of another land.
- The way: `wind` opens every node of the next floor until the end of the land, the private lift goes to the last stop.
- Cards the player chooses: copy, redraw (new card, old modifiers), press (tier S), saw in two, bury, bet, offer.
  Cards thrown away are kept in `run.lost` (12) and the Fresh Grave gives one back.
- Digging and taking treasure can be repeated: each time dearer and less likely (`again`, `wonderPrice`).
- An egg hatches after 3 won duels (`run.eggs`, screen `hatch`): one of 12 strong monsters with a tier S and a tier A
  modifier.

`meta.wonders` remembers the lands whose wonder was visited (feats Sightseer and The Sixteen Wonders).
The arena has 2-floor lands and no wonders. Tests: `test/journey/wonders.test.ts`.

## Notes in the margin ("Lời nhắn bên lề")

- `meta.notes`: three open wishes with their progress. The first three (`first: true`) show a new player around: a boss, an endgame, a wonder.
- A family is `{text, goal, shards, count(run, won, what)}`; `soul`, `land` and `chapter` also have `among`, and are saved as `land:sea`.
  `count` reads the finished run only (stats, `run.log`, `run.tally`), so the bag can show the same numbers during the run (`notesNow`).
- `settleNotes` runs in `settleRun` (not for pages of friends or easier rules), `settlePuzzleNotes` when an endgame is solved for the first
  time. Finished wishes are replaced at once by families that are neither open nor among the last 9. One may be crossed out per day.

## Handbook ("Sổ tay")

`handbook.ts` explains the 25 words of the journey: a fact and what the Keeper thinks of it. It is a shelf of the Book and a window of the run
(book button in the header, `ui/Handbook.tsx`). `handFor(run)` picks the entry of the screen the run stands on, `now` in Handbook.tsx adds how
things stand in this run. In the first three journeys the button has a dot while that entry was never read (`meta.hand`). A new screen type
needs a case in `handFor`; a changed number has to be changed in the text (the test compares combo steps, darkness and floors).

## The Page Eater ("Săn trùm")

- `raid.ts`: a boss per week (`weekKey`, Monday), the same for everybody: four bosses of four lands and, once they have fallen, the player's
  own shadow with a deck of the hall. `meta.raid = {week, left[5], used{deck: day}, spoils?}`; wounds stay for the week, a new week is a new beast.
- `raidDecks`: the decks of the hall and two lent ones (`loansOf`, a boss deck of depth 22 with 5 sigils), each once a day. `raidRun` puts the
  deck into an arena run that stands right before the duel, so `buildDuelPayload` does the rest.
- App: `handleRaid` saves the spent deck before the duel opens (`raidSend`), gives it back when the duel did not start (`raidRecall`), then
  `raidHit` turns the LP left into wounds and shards. A face only falls to a won duel (1 LP stays otherwise); a closed window changes nothing.
- The whole beast: feats `eater1` / `eater4` and one of three relics (`takeSpoil` -> `meta.boon`), which `newRun` puts into the next journey
  of one's own (not a daily one, not a friend's page); `commitRun` then clears it.
- Bot against bot (`_aimod/raidrun.py`, 40 duels): a lent deck takes about half of a face per duel, 0 script errors.

## The draft table ("Bàn draft")

A mode of its own under "Đấu", no part of a run. Eight duelists open a pack of 16, take 2 cards and pass the rest on; after three packs
everybody has 48 cards, builds a deck of at least 40, and the eight fight a knockout cup with exactly those decks.

- `draft/cup.ts` is pure and holds the whole cup (`DraftCup`, saved in `profile.draft.cup`). `seed` and the player's picks decide everything
  except the player's duels. Packs go left, right, left; seat 1 gets what the player passes on and may be the semi-final. `loadCup` drops
  a saved cup with a card that is no longer in the cube.
- `data/draft/cube.json` is written by `tools/build_draft_cube.py` (`--show` prints it): 379 cards that need no other card by name, each
  with a worth (by hand for the good ones, from the stats for the rest) and the number of copies a cup may hold, and what every duelist of
  the campaign likes, read from their own decks. The four groups must hold enough for 24 packs of 7/2/4/3; a test checks it.
- The others pick by worth + taste + what their pool lacks + noise (`LEVELS[].noise`: 26, 12, 4). `hint` is the same without taste or noise.
- Everybody has the same Extra Deck (Metamorphosis only; Polymerization is not in the cube).
- `talk.ts`: they complain when the player takes the card they wanted most (`cup.sore` keeps it, they bring it up before the duel), thank
  for gifts, brag. Before a duel the player sees the cards of that deck that went through their own hands (`seenIn`).
- The duel is a Free Duel with `botDeckIds` (`duelLaunch.ts` writes `journey/bot.ydk`); replays work. A draw or a duel that did not open is
  played again. The duels of the others are decided by deck strength and campaign rank (`odds`).
- Prizes: DP and cards of the draft for the collection (`LEVELS`), up to rarity A / SS / any by table.
- Checked with real bots: 40 quarter-finals, no Lua errors, 15.5 turns on average, the stronger deck won 24.

## Content of v2.8.0

50 modifiers and 25 sigils (B158-B182), listed with their numbers in [CONTENT_V280.md](CONTENT_V280.md), measured in
[BALANCE_LAB.md](BALANCE_LAB.md). Rules: `engine/journey/journey_mods2.lua` and `journey_sigils2.lua`, loaded at the end of the older files, which
hand over their helpers in `Journey.lib` and `JourneyEnv.lib`. New fields: `EnvDef.max_turns` (Blitz grows after a victory in that many turns),
`AFTER` modifiers may leave a listener behind (`listen` in journey_mods2.lua: Ill Omen, Null Ward, Propagate).

## What is new

`ui/Guide.tsx`: a window with twelve doors to the things only this branch has. It opens by itself once for every save (`profile.guide`) and
later from the settings. `ui/hubLink.ts` carries the wish for a tab of the hub (and a shelf of its book) to the page that is about to open.

## Battle City is the only interface

Since 2026-12-24 the player cannot choose an interface any more: `LOBBY_UI` in `ui/themes.ts` is `battle`, for the lobby and for the duel skin.
The code of the others stays, but nobody develops or checks them. A saved `uiTheme` is ignored. `ui/MainMenu.tsx` (the yellow button at the top
right of every page, also during a run) opens every place of the game, the mail, the language and the profile switch.

## Weather

`ui/Weather.tsx`: one canvas behind the nodes of the run's map. `AIR` holds the sixteen lands (leaves, bubbles, embers, feathers, mist, cogs,
ink stars, sand, dust, card suits, smoke, wind, paper planes, petals, gold dust, scraps of pages). 30 pictures a second, half as many bits with
light effects, nothing with effects off or reduced motion. A touch pushes the bits away. Light interfaces (map, manga) use darker colours.

## Music

The lobby had no sound of its own. `src/music` writes one with Web Audio while the game runs; there is no sound file, so it costs no space.

- `themes.ts`: 21 tunes as text, eight bars each: the lobby, the hub, the classic journey, the draft table, the odd duel and the 16 lands.
  Degrees of a scale, chords, bass, drums, a bed (wind, waves, rain ...) and strays (an owl, a coin, a page turning). A test reads every bar.
- `synth.ts`: the instruments and `Band`, which plays one tune in a mood: `calm` (map), `fight` (before a duel), `boss`, `camp`. Struck notes
  are computed once per pitch; held notes are one or two oscillators. The form is tune, rest, second voice, longer rest, so that it can run for hours.
- `cue.ts`: which tune belongs to the page and the run. `player.ts`: the only player; `useTune` lends it to a page inside a page.
- It stops while a duel is open or the app is hidden, and stays silent when the player has files in the BGM folder. Settings: "Nhạc của game",
  and the BGM volume. Duel effects "off" also turns the reverb off (weak phones).
- The book has a music box with the tunes of the lands that were visited.
- `trim` keeps the tunes equally loud. It was measured by rendering 90 seconds of each offline.

## The odd duel ("Trò Lạ")

One strange game a day, the same for everybody: `odd/odd.ts` holds twelve (`ODDS`) and the calendar (`oddOf`: twelve days, each game once).
`oddDay` picks the opponent, the three offers and the lands from the date; `oddDuel` builds both decks, LP, hands and rule cards. The first win
of a day pays 400 DP; the first win of a kind also gives its stamp (200 DP). A kind with a stamp can be played again on any day from the
album. All twelve stamps: 3000 DP. The state is `profile.odd` (`day, plays, wins, stamps`).

- Four kinds use the player's own deck (`own: true`) and need it to be legal; the others deal decks from the pool of the draft cube, so a new
  player can play them too.
- `roles` puts a duelist's power (`powerOf`, the same as in a Free Duel) on the player's side; `lands` puts two land laws on the enemy's
  side; `mines` and `giants` add one rule. Nothing new is needed in the engine.
- LP and extra opening cards travel in the payload (`playerLp`, `botLp`, `playerHandBonus`, `botHandBonus`), now also outside the Journey.

English rule texts: one template serves both sides, so `envText` ends with `smooth`, which makes "{Me} gain(s)" read "You gain" or "The enemy
gains" and "of you" read "of yours". A test keeps "(s)" out of every text.

## Lands in a Free Duel

- `journey/landDuel.ts`: the settings `duelLand` ('' | 'random' | land id) and `duelPower` become rule cards (`landDuelRules`): the law of
  the land, the opponent's power (`POWER_OF`, else their signature sigil) and MAXLP. Strength = colour of the opponent's deck - 1 (0-3).
- `duelLaunch.ts`: a payload with rule cards but without `mode: 'journey'` writes `journey/run.cdb` and the rule scripts only. The deck
  check, the bot's own deck file and BO3 stay as in any Free Duel; no replay is saved (the rules only exist for this duel).
- A win pays +15% (law) and +30% (power) of the base DP. UI: `ui/LandPicker.tsx`, the law is also shown on the versus screen.

## Tales ("Chuyện của bạn")

The book writes itself, so it also writes about the player.

- `run.ts` notes moments (`note(run, {k, id, ...})` into `run.log`): notable duels only (first, elite and up, 15% LP or less, 5 turns or
  less, 25 or more), stars lost, ransom, relics, wonders, guests, eggs, games, endgames, the end of a grudge. The classic journey too.
- `settleRun` keeps the last 12 as `meta.tales`: the moments with the highest `weight` per land, and every boss. No text is saved.
- `tellTale(tale, data, lang)` writes the page: title, opening, one paragraph per land, the end. The seed of the run picks the sentences, a
  pool gives every sentence once before it repeats. Endless climbs tell 7 lands and skip the rest in a sentence.
- To add a sentence: append to a pool in both languages; `{foe}`, `{card}`, `{turns}` and so on are filled by `say`. The narrator is the
  Keeper: dry, short, on the player's side but never admitting it. `test/journey/chronicle.test.ts` fails on a blank that nothing fills.

## Endgames ("Cờ thế")

A tab of the hub: a board is laid out, the player has this one turn to win. No run is needed and none is touched.

- `puzzles.ts` holds the 24 puzzles (LP, hands, fields, Graveyard, deck from the top, Extra Deck), a hint, the solution as steps the
  simulator can play (`line`) and why it works. `puzzlePayload` makes a Journey duel of it: decks and opening hands of one card, one rule
  card `PUZZLE` whose data is the board, `MAXLP` as system rule. The rule card is shown in the duel's panel, so the task and the hint can
  be read there.
- `RULES.PUZZLE` (journey_realm.lua): the foe's turn is skipped when it won the toss, the player's first turn has no draw and a Battle
  Phase. In the Standby Phase hands and decks are put away and the board is laid (no summon happens, so nothing triggers; Set cards may be
  used at once). In that turn's End Phase the player's LP become 0.
- The foe never has anything to answer with: only face-up cards, no hand, no Set cards. What is on the board is all there is to know.
- One star is open from the start, two stars after 4 solved, three after 10. Shards 6/10/16 the first time; the solution can be read after
  2 tries, for half of them. `meta.puzzles` keeps tries; the feats `puzzles8` and `puzzles24` are given at once by `puzzleTried`.
- In a run: the shadow game `endgame` (`EndgameTable`) asks one board, by depth (one star first, three from floor 14 on) and not one that was
  solved before or asked in this run (`run.puzzles`). Two tries, 90/140/200 gold, three stars also a relic. `gameAct({sit})` spends the try and
  is saved before the duel opens, `{played}` reports back (`null`: it did not open); `App.handlePuzzle(id, true)` does both. A lost endgame
  never touches the run's LP. The first win also counts for the hub.
- Checking them: `GOAT_SIM_LOCAL=1 python tools/journey_sim/puzzles.py` plays every written solution (moving first and second);
  `-n 6000 -v Q05` plays at random and lists the other ways to win. Do both after changing a board: random play found a trivial win in the
  first version of Q05 and a second solution of Q15. Needs journey_sim built with `build_win.py`.
- To add one: append to `PUZZLES` (ids are saved, never reuse one), keep to cards of the pool that are not forbidden.

## Test hand ("Thử tay")

`ui/TestHand.tsx` deals hands from a deck, in the deck builder and in the deck window of a run. `utils/openingHand.ts` has the exact chances
(no simulation). The GOAT duel mode contains `DUEL_1ST_TURN_DRAW`: both players play their first turn with 6 cards, so there is no
first/second switch. Rules of a land or a soul that change the hand are not counted.

## Safety nets of enemies

What an enemy does when it is losing. The player's LP go from duel to duel, so on an easy road one turned duel ends the run.

- `EnvDef.mild` marks the small ones (R03-R06: Set a card, gain LP, draw, Goat Tokens). `EnvDef.hard_tier` marks the tier from which a sigil or
  a power can turn a duel (E09, E21: always; B27, X11, X13: from epic). R01 and R02 call monsters and are always strong.
- `env.enemy_rage` says from which floor the strong ones are allowed; `rageFrom` in `tune.ts` works it out from the chapter and the level of
  darkness. `env.ts` does the rest: `rageOf` chooses the rage, `tierAt` caps tiers, `enemyOnlyIds` leaves the others out.
- In journey_env.lua, what happens once per duel goes through `once`: when two of them wait for the same moment, the core ran the second one
  twice in a real duel (the simulator does not show it).
- A new sigil that saves its owner needs a `hard_tier` if it can turn a duel. The full table: PACK_LINKS.md.

## Letters ("Hộp thư")

Duelists write to the player and ask for things all over the game. The envelope in the header opens the box (`ui/Mailbox.tsx`).

- `mail/letters.ts`: 32 writers with two letters each: the wish (`ask`), the letter, the reply, in both languages (150 characters at most: they
  have to fit the sheet). `mail/mail.ts`: the rules, pure. `profile.mail` is the state.
- Up to three letters lie in the box. They never run out; `morning` fills the box once a day, with what the player can do (`possible`) and of
  duelists about as far as they are. One letter a day may be swapped (`toss`).
- `App.tellDuel(mode, result, more)` reports every duel of every mode, an effect on `stats.packsOpened` reports packs. An endgame counts for its
  own letter only. A new mode has to call `tellDuel`; a new wish needs a case in `steps`, `payOf`, `askText` and `wayTo`.
- Replies pay DP. Both letters of a duelist answered once: their card, or 800 DP when the player has three of it.

## New deck ("Bộ bài mới")

The button "Bộ Mới" of the deck builder opens `ui/DeckFriend.tsx`: an empty deck, or one of the 32 duelists builds a deck from the player's own
cards. `utils/deckFor.ts` is the builder (pure): 40 cards, never more copies than owned or allowed, after the taste the duelist has at the
draft table (`tasteOf` in `draft/cup.ts`). Card powers come from the draft cube, compressed for monsters, otherwise every deck is the same pile
of staples. With a small box the decks do look alike, and the window says so. The words of the duelists are in `DeckFriend.tsx`.
