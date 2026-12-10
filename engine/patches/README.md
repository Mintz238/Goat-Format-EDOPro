# Engine patches for gitignored subprojects

`engine/edopro/subprojects/` (and the Android build copy `android/deps/edopro/subprojects/`)
are gitignored upstream dependencies. Goat Pro changes to them live here as patches.

Apply after fetching ocgcore (run from the ocgcore directory, for both trees):

    git apply --unidiff-zero ../../../patches/ocgcore-lp-cap.patch   # engine/edopro/subprojects/ocgcore
    patch -p1 < <repo>/engine/patches/ocgcore-lp-cap.patch           # android/deps/edopro/subprojects/ocgcore

- `ocgcore-lp-cap.patch` — `OCG_Player.lpCap`: recovery cannot raise LP above the cap (Journey mode, 16000).
  The gframe copy `engine/edopro/gframe/ocgapi_types.h` carries the same field and is tracked in git.
