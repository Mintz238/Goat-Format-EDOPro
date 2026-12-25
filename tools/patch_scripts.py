"""Fixes for card scripts taken from ProjectIgnis/CardScripts (engine/runtime is not in git, so they are kept here).

  python tools/patch_scripts.py [script folder ...]     # default: engine/runtime/script

tools/build_goat_pool.py applies them after copying the scripts. Applying them twice changes nothing.

A fix is written `fix(card id, (old text, new text), ...)`, with the reason in a comment above it; the first argument may also
be a list of cards that share the same lines. Every old text must stand exactly once in the script. More than one fix may
touch the same card (they are applied in the order of this file). In Journey a player can have more than three copies of a
card, decks are small and LP go from 1000 to a million, so "up to 2" and the like must be counted by the script itself.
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
PATCHES = {}  # card id -> [(old text, new text), ...]


def fix(cards, *edits):
    for code in [cards] if isinstance(cards, int) else cards:
        PATCHES.setdefault(code, []).extend(edits)


fix([65458948, 53183600, 91842653], *TOON)

# ---------------- cards that search, summon or count copies by name (any id)

# Giant Germ, Nimble Momonga: "up to 2" was left to the limit of three copies per deck, which a Journey deck does not have
# (five Germs came at once). And the summon ("you can also") hung on the damage or the LP: none at full LP in Journey.
fix([95178994, 22567609], ("\t\tif ft<=0 then return end\n", "\t\tif ft<=0 then return end\n\t\tif ft>2 then ft=2 end\n"))
fix(95178994, ("\tif Duel.Damage(1-tp,500,REASON_EFFECT)>0 then\n", "\tDuel.Damage(1-tp,500,REASON_EFFECT)\n\tif Duel.GetLP(1-tp)>0 then\n"))
fix(22567609, ("\tif Duel.Recover(tp,1000,REASON_EFFECT)>0 then\n", "\tDuel.Recover(tp,1000,REASON_EFFECT)\n\tdo\n"))

# ---------------- cards 0-270 of the pool (303660 ... 19153634)

# ---------------- cards 271-541

# ---------------- cards 542-812

# ---------------- cards 813-1083

# ---------------- cards 1084-1355

# Obelisk, Slifer: "no cards or effects when it is Normal Summoned" also stopped the modifiers on the card itself (Impact, Scout,
# Regal Entrance ...). Only its own effects are let through, as Ra does it.
fix([10000000, 10000020], ("Duel.SetChainLimitTillChainEnd(aux.FALSE)",
                           "local c=e:GetHandler()\n\tDuel.SetChainLimitTillChainEnd(function(re) return re:GetHandler()==c end)"))
# Firebird: a Winged Beast destroyed by battle was looked at without the player (Lua error, no +500 ATK).
fix(87473172, ("s.cfilter2(Duel.GetAttacker()) or s.cfilter2(Duel.GetAttackTarget())",
               "s.cfilter2(Duel.GetAttacker(),tp) or s.cfilter2(Duel.GetAttackTarget(),tp)"))


def apply(text, old, new):
    """The text with this edit, unchanged if it is already there, None if the script is not the one the edit was made for."""
    done = new in text if old in new else old not in text
    if done:
        return text if new in text else None
    return text.replace(old, new) if text.count(old) == 1 else None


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
            edited = apply(text, a, b)
            if edited is None:
                raise SystemExit(f"{path}: the script changed, look at this patch again: {a!r}")
            text = edited
        text = text.replace("\n", nl)
        if text != old:
            with open(path, "w", encoding="utf-8", newline="") as f:
                f.write(text)
            changed += 1
    print(f"{changed} scripts patched in {folder}")


if __name__ == "__main__":
    for d in sys.argv[1:] or [DEFAULT]:
        patch(d)
