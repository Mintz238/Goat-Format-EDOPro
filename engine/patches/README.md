# Engine patches for gitignored subprojects

`engine/edopro/subprojects/` (and the Android build copy `android/deps/edopro/subprojects/`)
are gitignored upstream dependencies. Goat Pro changes to them live here as patches.

Apply after fetching ocgcore, from inside each ocgcore directory
(`engine/edopro/subprojects/ocgcore` and `android/deps/edopro/subprojects/ocgcore`):

    patch -p1 < <repo>/engine/patches/ocgcore-lp-cap.patch
    patch -p1 < <repo>/engine/patches/ocgcore-debug-refresh.patch
    patch -p1 < <repo>/engine/patches/ocgcore-mandatory-count.patch
    patch -p1 < <repo>/engine/patches/ocgcore-journey-hint.patch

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
