#!/usr/bin/env python3
"""Card codes by name for the bots (engine/windbot/Game/AI/Decks/BotCards.cs), from every deck a bot can play.

  python tools/gen_bot_cards.py
"""
import glob
import json
import os
import re
import sqlite3

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "engine", "windbot", "Game", "AI", "Decks", "BotCards.cs")


def const(name):
    word = "".join(w[:1].upper() + w[1:] for w in re.findall(r"[A-Za-z0-9]+", name.replace("'", "")))
    return "N" + word if word[0].isdigit() else word


def main():
    db = sqlite3.connect(os.path.join(ROOT, "data", "cards_en.cdb"))
    rows = {i: (n, a) for i, n, a in db.execute("select t.id,t.name,d.alias from texts t join datas d on d.id=t.id")}
    codes = set()
    for f in glob.glob(os.path.join(ROOT, "data", "bot_decks", "*.ydk")):
        codes |= {int(line) for line in open(f, encoding="utf-8") if line.strip().isdigit()}
    data = json.load(open(os.path.join(ROOT, "data", "journey", "enemies.json"), encoding="utf-8"))
    for e in data["enemies"]:
        codes |= {c for deck in e["decks"].values() for c in deck} | set(e.get("extra") or [])
    names = {}
    for c in sorted(codes):
        if c in rows:
            name, alias = rows[c]
            names[const(name)] = alias if alias and abs(alias - c) < 20 else c  # another picture of the same card
    lines = "\n".join(f"        public const int {n} = {c};" for n, c in sorted(names.items()))
    text = ("namespace WindBot.Game.AI.Decks\n{\n    /// <summary>Codes of the cards in the bots' decks. Written by tools/gen_bot_cards.py, not by hand.</summary>\n"
            "    internal static class C\n    {\n" + lines + "\n    }\n}\n")
    open(OUT, "w", encoding="utf-8", newline="\n").write(text)
    print(len(names), "cards ->", OUT)


if __name__ == "__main__":
    main()
