# Engine patches for gitignored subprojects

`engine/edopro/subprojects/` (and the Android build copy `android/deps/edopro/subprojects/`)
are gitignored upstream dependencies. Goat Pro changes to them live here as patches.

Apply after fetching ocgcore, from inside each ocgcore directory
(`engine/edopro/subprojects/ocgcore` and `android/deps/edopro/subprojects/ocgcore`):

    patch -p1 < <repo>/engine/patches/ocgcore-lp-cap.patch
    patch -p1 < <repo>/engine/patches/ocgcore-debug-refresh.patch
    patch -p1 < <repo>/engine/patches/ocgcore-mandatory-count.patch
    patch -p1 < <repo>/engine/patches/ocgcore-journey-hint.patch
    patch -p1 < <repo>/engine/patches/ocgcore-break.patch

The ocgcore sources are CRLF and the patches LF: if `patch` reports "different line endings",
add `--binary` after converting the patch to CRLF, or apply to LF copies.

- `ocgcore-lp-cap.patch` — `OCG_Player.lpCap`: recovery cannot raise LP above the cap (Journey mode, 16000).
  The gframe copy `engine/edopro/gframe/ocgapi_types.h` carries the same field and is tracked in git.
- `ocgcore-debug-refresh.patch` — idle-command response 9 = "debug refresh": the engine adjusts twice
  (the debug bridge script runs on EVENT_ADJUST, then the win check sees its result) and offers the
  Main Phase commands again. Only the debug APK's bridge sends it (`gframe/goat_debug.cpp`).
- `ocgcore-journey-hint.patch` — `HINT_JOURNEY = 204`: when an effect owned by a Journey rule card (code >= 1900000000,
  no picture) would send `HINT_CARD` (destroy/battle protection counters...), the core sends 204 with the effect
  description instead (`field::hint_effect`). Lua can send it too (`Duel.Hint(HINT_JOURNEY,p,aux.Stringid(code,i))` (Stringid = code<<20 | i)).
  The client (`gframe/duelclient.cpp`, `generic_duel.cpp`) shows the sigil/modify name and text.
- `ocgcore-break.patch` — rule BREAK. `HINT_BREAK = 205` (data = code of the card | effects in the ring << 32): every event
  remembers the effect that raised it (`field::loop_*`, `tevent.loop_link`). An effect that comes up for the 10th time in its own
  line of causes without a player acting by hand is cut: its triggers are ignored until the player acts. Many effects of one kind
  (40), a very deep line (600) and a doubling loop (60 in total) are cut as well. `OCG_DuelAnswerByHand(duel, by_hand)` tells the core
  whether the answer it is about to get was chosen by a person: optional effects a person says yes to are never cut.
  The same patch lets a Lua effect set itself off while it is running (`interpreter`: one coroutine stack per function; before, the
  outer call was lost with "recursive event trigger detected"). Tests: `tools/journey_sim/tests_break.py`.
