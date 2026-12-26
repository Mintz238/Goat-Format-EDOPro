#!/usr/bin/env python3
"""Balance lab for Journey buffs: bots play thousands of duels against each other to measure how much
each card modifier and each environment buff (Ấn ký / sigil) is worth.

  python tools/journey_sim/balance.py run  [--what mods|sigils|ref|all] [--n 300] [--only power,B05] ...
  python tools/journey_sim/balance.py report                        # rebuild the report from saved results
  python tools/journey_sim/balance.py list                          # the tests that would run

How a test works
  Both sides play the SAME template deck (a mirror match) with the same simple bot (sim.cpp). One side, the
  "treated" side, also gets the buff: a card modifier on `--dose` random copies of the deck, or an
  environment buff. Treated side and first player alternate between duels. The measure is the treated
  side's win rate minus 50% (a draw counts half), plus the average final LP margin.
  Calibration: the same test with plain +ATK (`power`) gives the "ATK equivalent" of every buff, a yardstick
  that makes "how much is +X% win rate worth" readable.

Results add up between runs (more duels = tighter numbers); they live in tools/journey_sim/balance_data/.
Needs the emulator (see journey_sim.py) and `python tools/journey_sim/build.py` once.
"""
import argparse
import collections
import json
import math
import os
import random
import statistics
import sys
import time
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import journey_sim as js  # noqa: E402
from mod_scale import SCALE  # noqa: E402

ROOT = js.ROOT
DATA = os.path.join(ROOT, "data", "journey")
OUT = os.path.join(HERE, "balance_data")
RULE_BASE = 1_950_000_000
VARIANT_BASE = js.VARIANT_BASE
TIERS = ["C", "B", "A", "S"]
ENV_TIERS = ["Thường", "Hiếm", "Sử thi", "Huyền thoại"]

# ---------------------------------------------------------------- the endless chapters (--depth): port of app/src/journey/abyss.ts
ABYSS = dict(floor=20, lp=1.03, atk=450, grow=1.05, sigil=1500, follow=0.65, mod_atk=0.8, mod_hit=0.85, harm=0.5, slow=0.04, share=0.45)


def pressure(depth):
    return max(0, round(ABYSS["atk"] * (ABYSS["grow"] ** max(0, depth - ABYSS["floor"]) - 1) / 10) * 10)


def foe_lp(depth):
    return (2000 + 500 * (depth - 1)) * ABYSS["lp"] ** max(0, depth - ABYSS["floor"])


def own_lp(depth):
    """A player's max LP by then: the start, the bosses, what shops and events add."""
    return 5000 + 250 * depth + 750 * (depth - 20) if depth > 20 else round(foe_lp(depth))


def factor(scale, depth, mod=False, harm=False):
    floors = depth - ABYSS["floor"]
    if not scale or floors <= 0:
        return 1
    if scale == "share":
        return ABYSS["share"]
    if scale == "atk" or scale == "harm":
        return (1 + pressure(depth) / ABYSS["sigil"]) ** ABYSS["mod_atk" if mod else "harm" if harm else "follow"]
    if scale == "hit":
        return (foe_lp(depth) / foe_lp(ABYSS["floor"])) ** ABYSS["mod_hit" if mod else "follow"]
    return 1 + ABYSS["slow"] * floors


def deep(v, scale, depth, mod=False, harm=False):
    """The number v of a sigil or modifier at that depth."""
    if scale == "limit":
        return v if v >= 9999 or v == 0 else v + pressure(depth)
    x = v * factor(scale, depth, mod, harm)
    return v if x == v else max(1, round(x)) if x < 100 else round(x / 10) * 10


# How often a growing modifier grows in one duel, for a card of its own (a guess of how a player plays, not of the bot)
GROWS = dict(devour=.35, ascend=.5, blood_memory=.35, veteran_path=1, endure=.7, attuned=.5, flip_growth=.35, tribute_pride=.35,
             ember=.5, spring=.5, quenched=.3, foundation=1, soul_eater=.35, bloodlust=.45)

# ---------------------------------------------------------------- data


def load(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        return json.load(f)


TYPE_MONSTER, TYPE_SPELL, TYPE_TRAP, TYPE_NORMAL, TYPE_FUSION, TYPE_RITUAL = 0x1, 0x2, 0x4, 0x10, 0x40, 0x80
TYPE_SPIRIT, TYPE_QUICKPLAY, TYPE_CONTINUOUS, TYPE_FIELD, TYPE_FLIP = 0x200, 0x10000, 0x20000, 0x80000, 0x200000
EXTRA_TYPES = 0x40 | 0x2000 | 0x800000 | 0x4000000

# which monsters a narrow sigil helps: (attribute mask, race mask)
NARROW = {"B34": (0x20, 0), "B35": (0x10, 0), "B36": (0x4, 0), "B37": (0x2, 0), "B38": (0x1, 0), "B39": (0x8, 0),
          "B40": (0, 0x1), "B41": (0, 0x2), "B42": (0, 0x2000), "B43": (0, 0x8), "B44": (0, 0x20),
          "B45": (0, 0x4000 | 0x8000), "B46": (0, 0x10),
          "S01": (0, 0x4), "S02": (0, 0x10000), "S04": (0, 0x2000), "S06": (0x2, 0), "S10": (0, 0x20)}


class Deck:
    def __init__(self, name, main, extra):
        self.name, self.main, self.extra = name, list(main), list(extra)

    def cards(self):
        return self.main + self.extra

    def coverage(self, attr, race):
        """Share of the monsters that a narrow sigil with this attribute/race reaches."""
        mons = [js.ROWS[c] for c in self.main if c in js.ROWS and js.ROWS[c][3] & TYPE_MONSTER]
        if not mons:
            return 0.0
        hit = [r for r in mons if (attr and r[8] & attr) or (race and r[7] & race)]
        return len(hit) / len(mons)


class Catalog:
    def __init__(self):
        js.ROWS = js.base_rows()
        self.mods = load("modifiers.json")["modifiers"]
        self.envs = load("environments.json")["defs"]
        self.tags = load("card_tags.json")
        self.main = [int(c) for c in self.tags.get("cards", self.tags) if int(c) in js.ROWS and not js.ROWS[int(c)][3] & 0x4040]  # neither Fusions nor Tokens
        for m in self.mods:
            m.setdefault("scale", SCALE.get(m["id"]))
        templates = load("templates.json")
        starter = load("starter.json")
        self.decks = [Deck("starter", starter["main"], starter.get("extra", []))]
        for t in templates:
            if all(c in js.ROWS for c in t["main"] + t["extra"]):
                self.decks.append(Deck(t["id"], t["main"], t["extra"]))
        self.by_name = {d.name: d for d in self.decks}

    def tags_of(self, code):
        return self.tags.get(str(code), [])

    def fits(self, mod, code):
        """Port of modFits (app/src/journey/cards.ts)."""
        row = js.ROWS.get(code)
        if row is None:
            return False
        t, level = row[3], row[6] & 0xFF
        tags = self.tags_of(code)
        monster, spelltrap = bool(t & TYPE_MONSTER), bool(t & (TYPE_SPELL | TYPE_TRAP))
        g = mod["group"]
        ok = {
            "monster": monster,
            "spelltrap": spelltrap,
            "tribute_monster": monster and level >= 5 and "special_summon_only" not in tags and not t & TYPE_RITUAL,
            "persistent": spelltrap and "persistent" in tags,
            "equip": spelltrap and "equip" in tags,
            "continuous": spelltrap and bool(t & TYPE_CONTINUOUS),
            "field": bool(t & TYPE_SPELL) and bool(t & TYPE_FIELD),
            "quick": bool(t & TYPE_TRAP) or (bool(t & TYPE_SPELL) and bool(t & TYPE_QUICKPLAY)),
            "normal_monster": monster and bool(t & TYPE_NORMAL),
            "flip_monster": monster and bool(t & TYPE_FLIP),
            "ritual_monster": monster and bool(t & TYPE_RITUAL),
            "fusion_monster": monster and bool(t & TYPE_FUSION),
            "spirit_monster": monster and bool(t & TYPE_SPIRIT),
            "any": monster or spelltrap,
        }.get(g, False)
        req = mod.get("require")
        if req and not any(x in tags for x in req):
            return False
        return ok and not any(x in tags for x in mod.get("exclude", []))

    def max_level(self, mod, code):
        """Port of maxLevelFor: highest level index the card may reach, -1 = none."""
        level = js.ROWS[code][6] & 0xFF
        top = len(mod["levels"]) - 1
        if mod.get("spirit_max_tier") and "spirit" in self.tags_of(code):
            while top >= 0 and TIERS.index(mod["levels"][top]["tier"]) > TIERS.index(mod["spirit_max_tier"]):
                top -= 1
        if mod["impl"] == "level_down":
            while top >= 0 and level - mod["levels"][top]["v"] < 1:
                top -= 1
        if mod["impl"] == "level_up":
            while top >= 0 and level + mod["levels"][top]["v"] > 12:
                top -= 1
        return top

    def eligible(self, mod, lv, deck):
        return [i for i, c in enumerate(deck.cards()) if self.fits(mod, c) and self.max_level(mod, c) >= lv]


# ---------------------------------------------------------------- classes of buffs (for the summary)

def mod_class(m):
    impl, bad = m["impl"], m["kind"] == "debuff"
    if impl in ("stat_atk", "stat_both") or ("atk" in impl and "down" not in impl and "opp" not in impl and "loss" not in impl
                                              and "weaken" not in impl) or impl in ("equip_atk_bonus", "on_destroyed_buff_ally"):
        return "ATK"
    if "atk_down" in impl or "weaken" in impl or "opp_atk" in impl or "atk_loss" in impl:
        return "Giảm ATK địch"
    if "def" in impl:
        return "DEF"
    if "recover" in impl or "heal" in impl:
        return "Hồi LP"
    if "damage" in impl or "burn" in impl or "drain" in impl:
        return "Sát thương"
    if "draw" in impl or "search" in impl or "salvage" in impl or "revive" in impl or "muster" in impl:
        return "Rút/Tìm bài"
    if any(k in impl for k in ("destroy", "bounce", "banish", "mill", "discard", "decktop", "shuffle", "to_defense", "return_hand")):
        return "Phá hoại/Gây rối"
    if any(k in impl for k in ("indes", "immune", "cannot_be", "avoid", "negate", "return")):
        return "Bảo vệ"
    if any(k in impl for k in ("direct", "piercing", "extra_attack", "attack_all", "pierce", "extra_summon")):
        return "Năng lực tấn công"
    return "Khác"


def env_class(d):
    t = d["text_en"]
    if "ATK" in t or "DEF" in t:
        return "ATK/DEF"
    if "draw" in t.lower() or "add " in t:
        return "Rút/Tìm bài"
    if "damage" in t.lower() and "LP" not in t:
        return "Sát thương"
    if "LP" in t or "damage" in t.lower():
        return "LP/Sát thương"
    return "Khác"


# ---------------------------------------------------------------- tests


class Test:
    def __init__(self, key, kind, label, **kw):
        self.key, self.kind, self.label = key, kind, label
        self.mod = self.env = None
        self.lv = self.tier = 0
        self.value = 0
        self.panel = []
        self.cls = ""
        self.group = ""
        self.sign = 1  # -1: a handicap (debuff / harmful sigil)
        self.__dict__.update(kw)


def pick_panel(cat, size, test_rng_seed, check=None, score=None, fixed=()):
    """The decks a test is played with: `size` decks from a fixed shuffled order."""
    order = list(cat.decks)
    random.Random(test_rng_seed).shuffle(order)
    if score:
        order.sort(key=lambda d: -score(d))
        chosen = [d for d in order if (check is None or check(d))][:size]
    else:
        chosen = [d for d in order if (check is None or check(d))][:size]
    return list(fixed) + chosen[: max(0, size - len(fixed))]


def build_tests(cat, args):
    tests = []
    size = args.decks
    what = args.what
    only = set(args.only.split(",")) if args.only else None
    min_el = 3

    def wanted(ident):
        return only is None or ident in only

    tests.append(Test("null", "null", "kiểm chứng (không buff)", panel=pick_panel(cat, size, 1), cls="ref"))
    if what in ("ref", "all"):
        power = next(m for m in cat.mods if m["id"] == "power")
        for v in (100, 200, 300, 500, 800, 1200, 1800):
            panel = pick_panel(cat, size, 2, check=lambda d: len(cat.eligible(power, 0, d)) >= min_el)
            tests.append(Test(f"refatk:{v}", "refatk", f"+{v} ATK (chuẩn)", mod=power, value=v, panel=panel, cls="ref"))
        for v in (100, 200, 300, 500, 800, 1200):
            tests.append(Test(f"reffervor:{v}", "reffervor", f"Fervor {v} (chuẩn)", env=next(d for d in cat.envs if d["id"] == "B05"),
                              value=v, panel=pick_panel(cat, size, 3), cls="ref"))
    if what in ("mods", "all", "controls"):
        for m in cat.mods:
            if not wanted(m["id"]) and not (only and m["kind"] in only) and not (only and m["group"] in only):
                continue
            for lv, level in enumerate(m["levels"]):
                if args.levels == "first" and lv != 0 or args.levels == "last" and lv != len(m["levels"]) - 1:
                    continue
                if args.levels == "mid" and lv != len(m["levels"]) // 2:
                    continue
                panel = pick_panel(cat, size, zlib.crc32(m["group"].encode()), check=lambda d: len(cat.eligible(m, lv, d)) >= min_el)
                if not panel:
                    continue
                tests.append(Test(f"mod:{m['id']}:{lv}", "mod", f"{m['name_en']} ({m['id']}) {level['v']}", mod=m, lv=lv,
                                  tier=TIERS.index(level["tier"]), value=deep(level["v"], m.get("scale") if args.scaled else None, args.depth, True), panel=panel,
                                  cls=mod_class(m), group=m["group"], sign=-1 if m["kind"] == "debuff" else 1))
    if what in ("sigils", "all", "controls"):
        for d in cat.envs:
            if not wanted(d["id"]) and not (only and d["kind"] in only):
                continue
            if args.levels == "first":
                tiers = [0]
            elif args.levels == "last":
                tiers = [3]
            elif args.levels == "mid":
                tiers = [1, 2]
            else:
                tiers = [0, 1, 2, 3]
            for tier in tiers:
                fixed, score, check = (), None, None
                if d["id"] in NARROW:
                    attr, race = NARROW[d["id"]]
                    score = lambda dk, a=attr, r=race: dk.coverage(a, r)
                    check = lambda dk, a=attr, r=race: dk.coverage(a, r) >= 0.3
                if d["kind"] == "signature":
                    own = cat.by_name.get("char:" + d.get("enemy", ""))
                    fixed = [own] * max(1, size // 2) if own else ()
                panel = pick_panel(cat, size, 4, check=check, score=score, fixed=fixed)
                if not panel:
                    continue
                tests.append(Test(f"env:{d['id']}:{tier}", "env", f"{d['name_en']} ({d['id']}) {d['values'][tier]}", env=d, tier=tier,
                                  value=deep(d["values"][tier], d.get("scale"), args.depth, harm=d["kind"] == "harm"), panel=panel, cls=env_class(d), group=d["kind"],
                                  sign=-1 if d["kind"] == "harm" else 1))
    # the same decks in the same order with no buff at all: in the endless context a deck is not worth 50% by itself
    controls = {}
    for t in tests:
        controls.setdefault(control_key(t), Test(control_key(t), "null", "đối chứng " + " ".join(d.name for d in t.panel), panel=t.panel, cls="ref"))
    return list(controls.values()) if what == "controls" else tests


def control_key(test):
    return f"ctl:{zlib.crc32(' '.join(d.name for d in test.panel).encode()):08x}"


# ---------------------------------------------------------------- duels


def row_text(row):
    return "row " + " ".join(str(int(x)) for x in row)


def make_duel(test, k, args):
    """Scenario text and bookkeeping of duel number k of a test."""
    panel = test.panel
    deck = panel[k % len(panel)]
    treated = (k // len(panel)) % 2
    rng = random.Random(zlib.crc32(f"{test.key}/{k}".encode()))
    cards = [(c, i >= len(deck.main)) for i, c in enumerate(deck.cards())]
    mods = []  # per card index: (name, value) list
    copies = grown = 0
    rules = [[], []]
    hands = [5, 5]
    if test.kind in ("mod", "refatk"):
        mod, lv = test.mod, test.lv
        el = [i for i in range(len(cards)) if cat_fits(test, cards[i][0])]
        picked = rng.sample(el, min(args.dose, len(el)))
        copies = len(picked)
        name = mod["id"]
        if mod["impl"] == "atk_per_100_gold":  # the gold held grows too
            test.value = deep(mod["levels"][lv]["v"], mod.get("scale"), args.depth, True) * (3 if args.depth <= 20 else 10)
        for i in picked:
            cards[i] = (("mod", cards[i][0], name, test.value), cards[i][1])
        if args.duels and name in GROWS:
            grown = grown_after(mod, lv, args)
    if test.kind in ("env", "reffervor"):
        kept = {"B142": test.env["values"][test.tier] * 2.5, "B144": test.value * 4, "B145": 12, "B170": test.env["values"][test.tier] * 0.3}.get(test.env["id"], 0) * args.duels
        if "fixed" in test.env:
            kept = deep(test.env["fixed"], test.env.get("fixed_scale", "atk"), args.depth)
        data = "nil"
        if test.env["id"] == "B173":  # the cards of the chest (run.ts picks them)
            data = "{" + ",".join(str(rng.choice(CATALOG.main)) for _ in range(40)) + "}"
        rules[treated].append((test.env["id"], f"{test.value} {data} {int(kept)}" if kept or data != "nil" else test.value))
        if test.env["id"] == "B12":
            hands[treated] += min(6, test.value)
        if test.env["id"] == "H04":
            hands[treated] -= min(4, test.value)
    lines = [f"cards {js.DEVICE}/cards.tsv", f"scripts {js.DEVICE}/journey", f"scripts {js.DEVICE}/script",
             f"seed {args.seed + k}", f"mode bot {args.turns} {args.prompts}"]
    for p in (0, 1):
        own = args.lp if not args.depth else own_lp(args.depth) if p == treated else round(foe_lp(args.depth))
        lines.append(f"lp {p} {own} {hands[p]} 0")
    variants = {}
    decks = {0: [], 1: []}
    extras = {0: [], 1: []}
    for p in (0, 1):
        for entry, is_extra in cards:
            code = entry
            if isinstance(entry, tuple):
                if p != treated:
                    code = entry[1]
                else:
                    _, base, name, value = entry
                    code = variants.get((base, name, value))
                    if code is None:
                        code = VARIANT_BASE + len(variants) + 1
                        variants[(base, name, value)] = code
                        row = js.variant_row(code, base, [(name, value)])
                        kind = test.mod.get("grow")
                        if grown and kind in ("atk", "both"):
                            row[4] += grown if row[4] >= 0 else 0
                            row[5] += grown if row[5] >= 0 and kind == "both" else 0
                        lines.append(row_text(row))
                        lines.append(f"variant {code} {base} {js.ROWS[base][1]} 1 {name}{f':{grown}' if grown else ''} {value}")
            (extras if is_extra else decks)[p].append(code)
        # the engine does not shuffle: the same order for the same duel number whatever the buff
        random.Random(args.seed + k * 2 + p).shuffle(decks[p])
    n = 0
    if args.depth:
        p_atk = pressure(args.depth)
        for p in (0, 1):
            n += 1
            lines.append(row_text((RULE_BASE + n, 0, 0, 2, 0, 0, 0, 0, 0)))
            lines.append(f"rulecard {RULE_BASE + n} X24 1 nil {args.boost if p == treated else p_atk}")
            lines.append(f"rule {p} {RULE_BASE + n}")
        n += 1
        lines.append(row_text((RULE_BASE + n, 0, 0, 2, 0, 0, 0, 0, 0)))
        lines.append(f"rulecard {RULE_BASE + n} MAXLP {own_lp(args.depth)}" + (" {1}" if args.depth > 20 else ""))
        lines.append(f"rule {treated} {RULE_BASE + n}")
    for p in (0, 1):
        for env, value in rules[p]:
            n += 1
            code = RULE_BASE + n
            lines.append(row_text((code, 0, 0, 2, 0, 0, 0, 0, 0)))
            lines.append(f"rulecard {code} {env} {value}")
            lines.append(f"rule {p} {code}")
    for p in (0, 1):
        lines.append(f"deck {p} " + " ".join(map(str, decks[p])))
        if extras[p]:
            lines.append(f"extra {p} " + " ".join(map(str, extras[p])))
    return "\n".join(lines), dict(treated=treated, copies=copies, deck=deck.name)


CATALOG = None


def grown_after(mod, lv, args):
    """What a growing modifier has collected after --duels duels (the later half of them at the present depth's numbers)."""
    v, total = mod["levels"][lv]["v"], 0.0
    for k in range(args.duels):
        depth = 2 * (k + 1)
        atk = 1800 + pressure(depth)
        if mod["id"] == "soul_eater":
            total += GROWS[mod["id"]] * v / 100 * atk
        elif mod["id"] == "bloodlust":
            total += GROWS[mod["id"]] * v / 100 * min(atk + total, deep(mod["cap"], "atk", depth))
        else:
            total += GROWS[mod["id"]] * deep(v, mod.get("scale") if args.scaled else None, depth, True)
    return int(total)


def cat_fits(test, code):
    m = test.mod
    return CATALOG.fits(m, code) and CATALOG.max_level(m, code) >= test.lv


# ---------------------------------------------------------------- results

def empty():
    return dict(n=0, w=0.0, d=0, bad=0, margin=0.0, margin2=0.0, turns=0, copies=0, done=0, ends=0, errors=0, bad_how={})


def result_file(args):
    os.makedirs(OUT, exist_ok=True)
    return os.path.join(OUT, f"results_lp{args.lp}_dose{args.dose}{args.tag}.json")


def load_results(args):
    path = result_file(args)
    if os.path.exists(path) and not args.fresh:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    return {}


def save_results(res, args):
    with open(result_file(args), "w", encoding="utf-8") as f:
        json.dump(res, f, indent=1, sort_keys=True)


def record(stat, r, info, args):
    stat["done"] += 1
    stat["errors"] = stat.get("errors", 0) + r.get("errors", 0)
    ok = r.get("winner") is not None and r.get("how") in ("win", "turn-limit", "prompt-limit", "duel-ended")
    if not ok:
        stat["bad"] += 1
        how = stat.setdefault("bad_how", {})
        how[r.get("how", "?")] = how.get(r.get("how", "?"), 0) + 1
        return
    t = info["treated"]
    if r["winner"] == 2:
        stat["d"] += 1
        stat["w"] += 0.5
    elif r["winner"] == t:
        stat["w"] += 1
    stat["n"] += 1
    lps = (r["lp0"], r["lp1"])
    margin = (lps[t] - lps[1 - t]) / args.lp
    margin = max(-3.0, min(3.0, margin))
    stat["margin"] += margin
    stat["margin2"] += margin * margin
    stat["turns"] += r["turns"]
    stat["copies"] += info["copies"]
    if r["how"] != "win":
        stat["ends"] += 1


def cmd_run(args):
    global CATALOG
    import batch
    CATALOG = Catalog()
    tests = build_tests(CATALOG, args)
    results = load_results(args)
    # more duels for tests that have fewer than --n
    plan = []
    for t in tests:
        have = results.setdefault(t.key, empty())["done"]
        plan.append((t, have, max(0, args.n - have)))
    total = sum(x[2] for x in plan)
    print(f"{len(tests)} tests, {total} duels to play (lp {args.lp}, dose {args.dose}, {args.decks} decks per test)")
    batch.prepare()
    started = time.time()
    done = 0
    queue = []
    for t, have, need in plan:
        queue += [(t, have + i) for i in range(need)]
    # tests are interleaved so that a stop in the middle leaves comparable numbers everywhere
    queue.sort(key=lambda x: (x[1], x[0].key))
    chunk = args.chunk
    for at in range(0, len(queue), chunk):
        part = queue[at:at + chunk]
        built = [make_duel(t, k, args) for t, k in part]
        out = batch.run_scenarios([b[0] for b in built])
        for (t, k), (text, info), r in zip(part, built, out):
            record(results[t.key], r, info, args)
        done += len(part)
        save_results(results, args)
        speed = done / max(1e-9, time.time() - started)
        eta = (total - done) / max(1e-9, speed)
        print(f"  {done}/{total} duels  {speed:.1f}/s  còn ~{eta / 60:.0f} phút", flush=True)
    cmd_report(args, tests, results)


def cmd_calibrate(args):
    """The ATK every monster of the treated side needs for an even duel at --depth against the LP and the pressure there."""
    global CATALOG
    import batch
    CATALOG = Catalog()
    batch.prepare()
    test = Test("null", "null", "", panel=pick_panel(CATALOG, args.decks, 1))
    low, high = -1500, pressure(args.depth) * 4 + 6000
    for _ in range(9):
        args.boost = round((low + high) / 2)
        built = [make_duel(test, k, args) for k in range(args.n)]
        out = batch.run_scenarios([b[0] for b in built])
        won = sum(1 for (_, i), r in zip(built, out) if r.get("winner") == i["treated"]) / args.n
        turns = sum(r.get("turns", 0) for r in out) / args.n
        print(f"depth {args.depth}: LP {own_lp(args.depth)} against {round(foe_lp(args.depth))}, foe +{pressure(args.depth)}, own +{args.boost}: {won:.1%}, {turns:.1f} turns", flush=True)
        low, high = (args.boost, high) if won < 0.5 else (low, args.boost)


def cmd_list(args):
    global CATALOG
    CATALOG = Catalog()
    tests = build_tests(CATALOG, args)
    for t in tests:
        print(f"{t.key:28} {t.label:44} decks={len(t.panel)} {t.cls}")
    print(len(tests), "tests")


# ---------------------------------------------------------------- statistics and report

def summarize(stat):
    n = stat["n"]
    if n == 0:
        return None
    wr = stat["w"] / n
    se = math.sqrt(max(wr * (1 - wr), 0.01) / n)
    mm = stat["margin"] / n
    var = max(stat["margin2"] / n - mm * mm, 1e-9)
    return dict(n=n, wr=wr, delta=wr - 0.5, se=se, margin=mm, margin_se=math.sqrt(var / n),
                copies=stat["copies"] / n, turns=stat["turns"] / n, bad=stat["bad"], timeouts=stat["ends"] / n,
                errors=stat.get("errors", 0), done=stat["done"])


def atk_curve(results, key_prefix, base_bias):
    pts = []
    for k, st in results.items():
        if k.startswith(key_prefix):
            s = summarize(st)
            if s:
                pts.append((int(k.split(":")[1]), s["delta"] - base_bias))
    pts.sort()
    best = 0
    mono = []
    for v, d in pts:  # not allowed to fall
        best = max(best, d)
        mono.append((v, best))
    return mono


def atk_equiv(curve, delta):
    """ATK worth of a win-rate gain, by interpolating the calibration curve (None: cannot tell)."""
    if not curve or delta <= 0:
        return 0
    prev = (0, 0.0)
    for v, d in curve:
        if delta <= d:
            if d == prev[1]:
                return v
            return prev[0] + (v - prev[0]) * (delta - prev[1]) / (d - prev[1])
        prev = (v, d)
    return None  # beyond the strongest calibration point


def pct(x, digits=1):
    return f"{x * 100:+.{digits}f}%"


def cmd_report(args, tests=None, results=None):
    global CATALOG
    if CATALOG is None:
        CATALOG = Catalog()
    if tests is None:
        tests = build_tests(CATALOG, argparse.Namespace(**{**vars(args), "what": "all", "only": None, "levels": "all"}))
    if results is None:
        results = load_results(args)
    null = summarize(results.get("null", empty()))
    bias = 0.0  # the null test only checks that the setup is fair (it should be near 0); it is not subtracted
    curve_card = atk_curve(results, "refatk:", bias)
    curve_env = atk_curve(results, "reffervor:", bias)
    rows = []
    for t in tests:
        if t.kind in ("null",):
            continue
        s = summarize(results.get(t.key, empty()))
        if not s:
            continue
        d = s["delta"] - bias
        rows.append(dict(test=t, s=s, delta=d, z=d / s["se"]))
    lines = ["# Báo cáo cân bằng buff Hành Trình", "",
             f"_Tạo lúc {time.strftime('%Y-%m-%d %H:%M')} — LP mỗi bên {args.lp}, liều {args.dose} bản bài/buff thẻ, mỗi test chơi gương (cùng bộ bài hai bên), bot giống nhau._", "",
             "**Cách đọc:** *Δ thắng* = tỉ lệ thắng của bên có buff trừ 50% (hòa tính nửa). *±* là sai số chuẩn: Δ nhỏ hơn 2× sai số thì chưa phân biệt được với nhiễu. "
             "*Tương đương* = lượng +ATK trên cùng số bản bài (thẻ) hoặc Fervor (Ấn ký) cho ra cùng Δ — thước đo để so sánh các buff khác loại.", ""]
    if null:
        lines.append(f"Kiểm chứng (hai bên không buff, {null['n']} ván): Δ = {pct(null['delta'])} ± {null['se'] * 100:.1f}% — nên gần 0. "
                     f"Số ván không ra kết quả sạch: {null['bad']}. Ván kết thúc do hết lượt/prompt: {null['timeouts'] * 100:.0f}%. Số lượt trung bình: {null['turns']:.1f}.")
        lines.append("")
    broken = [(r["test"].key, r["s"]["errors"]) for r in rows if r["s"]["errors"]]
    flaky = [(r["test"].key, r["s"]["bad"], r["s"]["done"]) for r in rows if r["s"]["bad"] > 0.05 * r["s"]["done"]]
    if broken:
        lines.append(f"⚠ Lỗi script Lua trong {len(broken)} test (có thể là lỗi thật của buff): " + ", ".join(f"{k} ({n})" for k, n in broken[:12]) + ("…" if len(broken) > 12 else "") + ".")
    if flaky:
        lines.append(f"⚠ {len(flaky)} test có hơn 5% ván không ra kết quả sạch (bot kẹt/prompt lạ): " + ", ".join(f"{k}" for k, _, _ in flaky[:12]) + ".")
    if broken or flaky:
        lines.append("")
    if curve_card or curve_env:
        lines += ["## Thước đo chuẩn", "", "| Buff chuẩn | Δ thắng |", "|---|---|"]
        for k in sorted((k for k in results if k.startswith("refatk:")), key=lambda x: int(x.split(":")[1])):
            s = summarize(results[k])
            if s:
                lines.append(f"| +{k.split(':')[1]} ATK trên {args.dose} bản bài | {pct(s['delta'] - bias)} ± {s['se'] * 100:.1f}% |")
        for k in sorted((k for k in results if k.startswith("reffervor:")), key=lambda x: int(x.split(":")[1])):
            s = summarize(results[k])
            if s:
                lines.append(f"| Ấn ký Fervor +{k.split(':')[1]} ATK mọi quái | {pct(s['delta'] - bias)} ± {s['se'] * 100:.1f}% |")
        lines.append("")

    def eq_text(r, curve):
        e = atk_equiv(curve, r["delta"])
        if e is None:
            return f">{curve[-1][0]}"
        return "0" if e <= 0 else f"{e:.0f}"

    def peer_flag(r, peers):
        """Compares with the same-tier peers of the same sign."""
        if len(peers) < 4:
            return ""
        med = statistics.median(p["delta"] for p in peers)
        r_se = r["s"]["se"]
        if r["test"].sign < 0:
            # a handicap should cost; flag weak (costs nothing) or crushing ones
            return ""
        if med > 0 and r["delta"] < 0.35 * med and (med - r["delta"]) > 1.5 * r_se:
            return "⬇ yếu"
        if med > 0 and r["delta"] > 2.5 * med and (r["delta"] - med) > 1.5 * r_se:
            return "⬆ mạnh"
        if abs(r["z"]) < 1.0:
            return "· nhiễu"
        return ""

    def table(title, group_rows, curve, with_copies):
        group_rows = sorted(group_rows, key=lambda r: -r["delta"] * r["test"].sign if r["test"].sign > 0 else r["delta"])
        out = [f"### {title}", "", "| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK |" + (" Bản bài |" if with_copies else "") + " Nhận xét |",
               "|---|---|---|---|---|---|---|" + ("---|" if with_copies else "") + "---|"]
        for r in group_rows:
            t, s = r["test"], r["s"]
            line = (f"| {t.label} | {t.group} | {t.cls} | {pct(r['delta'])} | {s['se'] * 100:.1f} | {s['margin']:+.2f} | {eq_text(r, curve)} |"
                    + (f" {s['copies']:.1f} |" if with_copies else "") + f" {peer_flag(r, group_rows)} |")
            out.append(line)
        out.append("")
        return out

    mod_rows = [r for r in rows if r["test"].kind == "mod"]
    env_rows = [r for r in rows if r["test"].kind == "env"]
    if mod_rows:
        lines += ["## Buff thẻ bài", ""]
        for sign, name in ((1, "buff"), (-1, "debuff")):
            for tier in range(4):
                part = [r for r in mod_rows if r["test"].sign == sign and r["test"].tier == tier]
                if part:
                    lines += table(f"{name.capitalize()} hạng {TIERS[tier]}", part, curve_card, True)
    if env_rows:
        lines += ["## Ấn ký (môi trường)", ""]
        for sign, name in ((1, "có lợi"), (-1, "bất lợi")):
            for tier in range(4):
                part = [r for r in env_rows if r["test"].sign == sign and r["test"].tier == tier]
                if part:
                    lines += table(f"Ấn ký {name} — bậc {ENV_TIERS[tier]}", part, curve_env, False)

    def by_class(rs, title, curve):
        groups = collections.defaultdict(list)
        for r in rs:
            groups[(r["test"].cls)].append(r)
        out = [f"### {title}", "", "| Loại hiệu ứng | Số buff | Δ thắng trung vị | Δ trung bình | Δ lớn nhất |", "|---|---|---|---|---|"]
        for cls, g in sorted(groups.items(), key=lambda kv: -statistics.median(r["delta"] for r in kv[1])):
            ds = [r["delta"] for r in g]
            out.append(f"| {cls} | {len(g)} | {pct(statistics.median(ds))} | {pct(statistics.mean(ds))} | {pct(max(ds))} |")
        out.append("")
        return out

    lines += ["## Tóm tắt theo loại hiệu ứng", ""]
    good_mods = [r for r in mod_rows if r["test"].sign > 0]
    good_env = [r for r in env_rows if r["test"].sign > 0]
    if good_mods:
        lines += by_class(good_mods, "Buff thẻ bài (mọi bậc)", curve_card)
    if good_env:
        lines += by_class(good_env, "Ấn ký có lợi (mọi bậc)", curve_env)
    for name, rs in (("buff thẻ bài", good_mods), ("Ấn ký có lợi", good_env)):
        if rs:
            quiet = [r for r in rs if r["z"] < 1.0]
            lines.append(f"- {name}: {len(quiet)}/{len(rs)} mục chưa phân biệt được với nhiễu (z < 1) — với số ván hiện tại hoặc vì chúng thực sự quá yếu. Chạy thêm ván (`run --n` lớn hơn) để chắc chắn.")
    lines.append("")
    for name, rs in (("buff thẻ bài", good_mods), ("Ấn ký có lợi", good_env)):
        if len(rs) >= 20:
            top = sorted(rs, key=lambda r: -r["delta"])[:20]
            share = collections.Counter(r["test"].cls for r in top)
            lines.append(f"- 20 {name} mạnh nhất (theo Δ thắng): " + ", ".join(f"{c} ×{n}" for c, n in share.most_common()) + ".")
    lines += ["", "## Giới hạn của phép đo", "",
              "- Bot là heuristic đơn giản (xem sim.cpp): triệu hồi/úp bài, dùng phép bẫy, tấn công khi có lợi; không chơi combo. Dùng để so sánh *tương đối* các buff, không để dự đoán tỉ lệ thắng thật.",
              "- Hai bên cùng bộ bài mẫu (từ templates.json + starter) và cùng LP; buff thẻ chỉ gắn lên một số bản bài (liều), buff Ấn ký là một dòng đơn.",
              "- Buff chỉ có ích với bộ bài hợp (hệ/chủng tộc, thẻ liên tục...) được thử trên các bộ bài hợp nhất trong templates; cột *Bản bài* cho biết thực tế gắn được bao nhiêu bản.",
              "- Sai số chuẩn ~ 50/√n % cho mỗi test; Δ dưới 2× sai số là nhiễu. Chạy lại `run` để cộng dồn thêm ván."]
    text = "\n".join(lines)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f"report{args.tag}.md")
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    csv = os.path.join(OUT, f"results{args.tag}.csv")
    with open(csv, "w", encoding="utf-8") as f:
        f.write("key,label,class,group,tier,value,n,delta,se,margin,copies\n")
        for r in rows:
            t, s = r["test"], r["s"]
            f.write(f"{t.key},\"{t.label}\",{t.cls},{t.group},{t.tier},{t.value},{s['n']},{r['delta']:.4f},{s['se']:.4f},{s['margin']:.3f},{s['copies']:.1f}\n")
    print(f"report: {path}\ncsv:    {csv}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["run", "report", "list", "calibrate"])
    ap.add_argument("--what", default="all", choices=["mods", "sigils", "ref", "controls", "all"])
    ap.add_argument("--n", type=int, default=300, help="duels per test (added up with earlier runs)")
    ap.add_argument("--dose", type=int, default=10, help="copies of the deck that get the card modifier")
    ap.add_argument("--lp", type=int, default=4000)
    ap.add_argument("--decks", type=int, default=8, help="decks in each test's panel")
    ap.add_argument("--levels", default="all", choices=["all", "first", "mid", "last"], help="which level/tier of each buff")
    ap.add_argument("--only", default="", help="comma list: buff ids, kinds (buff/debuff/pool/harm/signature) or groups")
    ap.add_argument("--turns", type=int, default=25, help="turn limit (then the higher LP wins)")
    ap.add_argument("--prompts", type=int, default=6000)
    ap.add_argument("--seed", type=int, default=100000)
    ap.add_argument("--chunk", type=int, default=2000, help="duels per round trip to the emulator")
    ap.add_argument("--depth", type=int, default=0, help="play in the endless tower at this depth: both sides under the same pressure")
    ap.add_argument("--boost", type=int, default=0, help="with --depth: ATK of the treated side's monsters (calibrate finds it)")
    ap.add_argument("--duels", type=int, default=0, help="duels a growing modifier has behind it")
    ap.add_argument("--scaled", type=int, default=1, help="0: modifiers keep their fixed numbers in the endless tower")
    ap.add_argument("--fresh", action="store_true", help="ignore saved results")
    ap.add_argument("--tag", default="", help="suffix of the results file (to keep separate experiments, e.g. _test)")
    args = ap.parse_args()
    if args.command == "run":
        cmd_run(args)
    elif args.command == "calibrate":
        cmd_calibrate(args)
    elif args.command == "list":
        cmd_list(args)
    else:
        cmd_report(args)


if __name__ == "__main__":
    main()
