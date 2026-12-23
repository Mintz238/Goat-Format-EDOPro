"""Fixes for card scripts taken from ProjectIgnis/CardScripts (engine/runtime is not in git, so they are kept here).

  python tools/patch_scripts.py [script folder ...]     # default: engine/runtime/script

tools/build_goat_pool.py applies them after copying the scripts. Applying them twice changes nothing.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT = os.path.join(HERE, "..", "engine", "runtime", "script")

# Toon monsters of Level 4 or lower: the summon was offered with five monsters on the field and then did nothing, so a
# bot took it again and again and the duel stood still. A Level 5 one asked for no Tribute.
TOON = [
    ("\treturn amt==0 or Duel.CheckReleaseGroup(",
     "\tif amt==0 then return Duel.GetLocationCount(tp,LOCATION_MZONE)>0 end\n\treturn Duel.CheckReleaseGroup("),
    ("(lv>6 and 2) or (lv>5 and 1) or 0", "(lv>6 and 2) or (lv>4 and 1) or 0"),
]
PATCHES = {65458948: TOON, 53183600: TOON, 91842653: TOON}


def patch(folder):
    changed = 0
    for code, edits in PATCHES.items():
        path = os.path.join(folder, f"c{code}.lua")
        if not os.path.exists(path):
            print("  not there:", path)
            continue
        with open(path, encoding="utf-8", newline="") as f:
            old = text = f.read()
        nl = "\r\n" if "\r\n" in text else "\n"
        text = text.replace("\r\n", "\n")
        for a, b in edits:
            if b in text:
                continue
            if text.count(a) != 1:
                raise SystemExit(f"{path}: the script changed, look at this patch again: {a!r}")
            text = text.replace(a, b)
        text = text.replace("\n", nl)
        if text != old:
            with open(path, "w", encoding="utf-8", newline="") as f:
                f.write(text)
            changed += 1
    print(f"{changed} scripts patched in {folder}")


if __name__ == "__main__":
    for d in sys.argv[1:] or [DEFAULT]:
        patch(d)
