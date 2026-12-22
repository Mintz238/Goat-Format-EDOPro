#!/usr/bin/env python3
"""Fonts of the themed duel screens: joins the lobby's web fonts (app/public/fonts/ui, one file per script)
into plain .ttf files the duel engine can read -> assets/fonts/duel/<name>.ttf

    python tools/make_duel_fonts.py
"""
import os
import re
import tempfile

from fontTools import merge
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "app", "public", "fonts", "ui")
OUT = os.path.join(ROOT, "assets", "fonts", "duel")

# output name: (family, weight, axes to fix for variable fonts)
FONTS = {
    "Philosopher": ("Philosopher", 700, None),
    "Saira": ("Saira", 600, {"wght": 600, "wdth": 100}),
    "SairaCondensed": ("Saira Condensed", 800, None),
    "AlegreyaSans": ("Alegreya Sans", 700, None),
    "Phudu": ("Phudu", 800, {"wght": 800}),
    "AsapCondensed": ("Asap Condensed", 600, None),
    "CormorantSC": ("Cormorant SC", 700, None),
    "DelaGothicOne": ("Dela Gothic One", 400, None),
}
SAMPLE = "AaĂăÂâĐđÊêÔôƠơƯưẠạẾếỆệỞởỢợỰựỸỹ0123456789%+-…"


def files_of(family, weight):
    css = open(os.path.join(SRC, "fonts.css"), encoding="utf-8").read()
    found = []
    for face in re.findall(r"@font-face \{(.*?)\}", css, re.S):
        if f"font-family: '{family}'" in face and f"font-weight: {weight};" in face:
            found.append(re.search(r"url\('\./(.*?)'\)", face).group(1))
    # latin first: its metrics and shared glyphs win
    return sorted(set(found), key=lambda f: -os.path.getsize(os.path.join(SRC, f)))


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, (family, weight, axes) in FONTS.items():
        files = files_of(family, weight)
        if not files:
            raise SystemExit(f"{family} {weight}: not in fonts.css")
        with tempfile.TemporaryDirectory() as tmp:
            parts = []
            for i, f in enumerate(files):
                font = TTFont(os.path.join(SRC, f))
                if "fvar" in font:
                    font = instancer.instantiateVariableFont(font, {a.axisTag: (axes or {}).get(a.axisTag, a.defaultValue) for a in font["fvar"].axes})
                for tag in ("GSUB", "GPOS", "GDEF", "STAT", "DSIG", "HVAR", "MVAR", "avar", "fpgm", "prep", "cvt ", "gasp"):
                    if tag in font:  # shaping and hinting tables: the engine uses neither
                        del font[tag]
                font.flavor = None
                parts.append(os.path.join(tmp, f"{i}.ttf"))
                font.save(parts[-1])
            joined = merge.Merger().merge(parts)
            for table in joined["cmap"].tables:  # figures as tall as capitals: old-style ones are hard to read as LP
                for i, digit in enumerate(("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine")):
                    if table.isUnicode() and digit + ".lf" in joined.getGlyphOrder():
                        table.cmap[0x30 + i] = digit + ".lf"
            # the engine rounds advances down at small sizes: narrow word spaces nearly vanish
            space = joined.getBestCmap()[0x20]
            wide, bearing = joined["hmtx"][space]
            joined["hmtx"][space] = (max(wide, round(joined["head"].unitsPerEm * 0.25)), bearing)
            joined.save(os.path.join(OUT, name + ".ttf"))
        have = TTFont(os.path.join(OUT, name + ".ttf")).getBestCmap()
        missing = [c for c in SAMPLE if ord(c) not in have]
        print(f"{name}: {len(have)} characters, {os.path.getsize(os.path.join(OUT, name + '.ttf')) // 1024} KB" + (f", MISSING {''.join(missing)}" if missing else ""))


if __name__ == "__main__":
    main()
