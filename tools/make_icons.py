"""The icons of the lobby: pictures instead of emoji.

tools/icons/icons.json says which picture stands for which character ("glyphs") and for which name of
<Icon name="..."> ("ui"); the pictures are in tools/icons/svg/<author>/<name>.svg (licences: tools/icons/LICENSE.txt).

Texts and data keep writing the character ("⚔ Vào trận"). This tool puts the pictures into a font under those very
characters and adds that font to every family the lobby uses, so no text ever falls through to the emoji of the system.

  python tools/make_icons.py      writes app/public/fonts/ui/GoatIcons.woff2, its licence, icons.css and app/src/ui/iconData.ts
Test: app/test/utils/icons.test.ts (every emoji of the lobby and its data has a picture).
"""
import json
import os
import re
import shutil

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "icons")
FONTS = os.path.join(ROOT, "app", "public", "fonts", "ui")
UPM, MIDDLE = 1000, 350  # MIDDLE: half the height of a capital letter, where the eye expects the middle of an icon


def picture(name):
    """(size of the view box, path data) of tools/icons/svg/<name>.svg, without the black square game-icons.net puts behind it"""
    text = open(os.path.join(SRC, "svg", name + ".svg"), encoding="utf-8").read()
    box = int(re.search(r'viewBox="0 0 (\d+) ', text).group(1))
    paths = [d for d in re.findall(r'\sd="([^"]+)"', text) if d != "M0 0h512v512H0z"]
    assert paths and "transform" not in text, name
    return box, " ".join(paths)


def glyph(name):
    box, d = picture(name)
    shape = RecordingPen()
    parse_path(d, shape)
    bounds = BoundsPen(None)
    shape.replay(bounds)
    x0, y0, x1, y1 = bounds.bounds
    # signs like a tick stay smaller than pictures; both fill the same height whatever air the file has around them
    tall = 1040 if not name.startswith("phosphor/") else 1000
    k = tall / box
    side = 40
    width = round((x1 - x0) * k) + 2 * side
    pen = T2CharStringPen(width, None)
    shape.replay(TransformPen(pen, (k, 0, 0, -k, side - x0 * k, MIDDLE + box / 2 * k)))
    return pen.getCharString(), width


def ranges(points):
    points, out = sorted(points), []
    for p in points:
        if out and p == out[-1][1] + 1:
            out[-1][1] = p
        else:
            out.append([p, p])
    return ", ".join(f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}" for a, b in out)


def main():
    icons = json.load(open(os.path.join(SRC, "icons.json"), encoding="utf-8"))
    glyphs, ui = icons["glyphs"], icons["ui"]

    names = sorted({src for src, _ in glyphs.values()})
    label = {n: "i%03d" % i for i, n in enumerate(names)}
    shapes = {label[n]: glyph(n) for n in names}
    order = [".notdef"] + [label[n] for n in names]
    empty = T2CharStringPen(500, None).getCharString()
    fb = FontBuilder(UPM, isTTF=False)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({ord(ch): label[src] for ch, (src, _) in glyphs.items()})
    fb.setupCFF("GoatIcons", {"FullName": "Goat Icons"}, {".notdef": empty, **{k: v[0] for k, v in shapes.items()}}, {})
    fb.setupHorizontalMetrics({".notdef": (500, 0), **{k: (v[1], 40) for k, v in shapes.items()}})
    fb.setupHorizontalHeader(ascent=900, descent=-250)
    fb.setupNameTable({"familyName": "Goat Icons", "styleName": "Regular"})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-250, usWinAscent=900, usWinDescent=250)
    fb.setupPost()
    fb.font.flavor = "woff2"
    fb.font.recalcTimestamp = False
    fb.font["head"].created = fb.font["head"].modified = 3786825600  # always the same file
    fb.save(os.path.join(FONTS, "GoatIcons.woff2"))

    shutil.copyfile(os.path.join(SRC, "LICENSE.txt"), os.path.join(FONTS, "GoatIcons-LICENSE.txt"))

    # a face joins the others of its family only when all but the characters is the same: one for each weight
    faces = []
    for path in (os.path.join(FONTS, "fonts.css"), os.path.join(ROOT, "app", "index.html")):
        for block in re.findall(r"@font-face\s*\{(.*?)\}", open(path, encoding="utf-8").read(), re.S):
            get = lambda key, other: (re.search(rf"font-{key}:\s*([^;]+);", block) or [0, other])[1].strip()
            face = (get("family", ""), get("style", "normal"), get("weight", "400"), get("stretch", ""))
            if face not in faces:
                faces.append(face)
    faces.append(("'Goat Icons'", "normal", "400", ""))
    reach = ranges(ord(ch) for ch in glyphs)
    with open(os.path.join(FONTS, "icons.css"), "w", encoding="utf-8", newline="\n") as f:
        f.write("/* made by tools/make_icons.py: the icons join every family of the lobby */\n")
        for family, style, weight, stretch in faces:
            f.write(f"@font-face {{ font-family: {family}; font-style: {style}; font-weight: {weight};{f' font-stretch: {stretch};' if stretch else ''} "
                    f"font-display: block; src: url('./GoatIcons.woff2') format('woff2'); unicode-range: {reach}; }}\n")

    authors = sorted({src.split("/")[0] for src in [*names, *ui.values()]} - {"own", "phosphor"})
    nice = lambda a: {"various-artists": "various artists"}.get(a, " ".join(w.capitalize() for w in a.split("-")))
    q = lambda s: "'" + s + "'"
    with open(os.path.join(ROOT, "app", "src", "ui", "iconData.ts"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// Made by tools/make_icons.py from tools/icons: do not edit.\n\n")
        f.write("/** Pictures of <Icon>: size of the view box and path. */\nexport const PATHS = {\n")
        for name, src in ui.items():
            box, d = picture(src)
            f.write(f"  {name}: [{box}, {q(d)}],\n")
        f.write("} as const;\n\n/** Colour of the picture that stands for a character (styles: .gi in tiers.css). */\n")
        f.write("export const HUES: Record<string, string> = {\n")
        by = {}
        for ch, (_, hue) in glyphs.items():
            by.setdefault(hue, []).append(ch)
        f.write("".join(f"  {hue}: {q(''.join(chars))},\n" for hue, chars in sorted(by.items())))
        f.write("};\n\n/** Who drew the pictures of game-icons.net (CC BY 3.0 asks to name them). */\n")
        f.write(f"export const ICON_AUTHORS = [{', '.join(q(nice(a)) for a in authors)}];\n")
    print(len(glyphs), "characters,", len(names), "pictures,", os.path.getsize(os.path.join(FONTS, "GoatIcons.woff2")) // 1024, "KB; faces", len(faces))


if __name__ == "__main__":
    main()
