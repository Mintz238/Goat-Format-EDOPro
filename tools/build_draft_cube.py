#!/usr/bin/env python3
"""Builds data/draft/cube.json: the cards of the draft table (docs/journey/AI_MODIFY.md, app/src/draft/cup.ts).

  cards   id -> [group, power 1-100, copies that may be in one cup]; groups: m (level 1-4), h (level 5+), s, t
  extra   the Extra Deck everybody at the table shares (Metamorphosis)
  tastes  duelist -> what they like to draft, read from their own decks of the campaign

Only cards that stand on their own are in it: no Fusions, no Rituals, nothing that needs another card by name.
Run: python tools/build_draft_cube.py [--show]
"""
import collections
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)
load = lambda *a: json.load(open(P(*a), encoding='utf-8'))

# What a card is worth in a deck of whatever came along. Cards that are not here get a value from their stats.
POWER = """
100 Pot of Greed
98 Graceful Charity; Black Luster Soldier - Envoy of the Beginning
95 Delinquent Duo
93 Snatch Steal
90 Heavy Storm; Mirror Force
88 Ring of Destruction; Tribe-Infecting Virus
86 Premature Burial; Call of the Haunted; Breaker the Magical Warrior
85 Jinzo
84 Torrential Tribute; Mystical Space Typhoon; Dark Magician of Chaos
82 Airknight Parshath; D.D. Warrior Lady; Card Destruction
80 D.D. Assailant; Chaos Sorcerer; Brain Control
78 Sinister Serpent; Sangan; Book of Moon; Injection Fairy Lily
76 Spirit Reaper; Exiled Force; Nobleman of Crossout; Smashing Ground
74 Zaborg the Thunder Monarch; Vampire Lord; Slate Warrior
72 Fissure; Swords of Revealing Light; Mobius the Frost Monarch; Magician of Faith; Cyber Jar
70 Sakuretsu Armor; Hammer Shot; Tribute to The Doomed
68 Bottomless Trap Hole; Lightning Vortex; Reflect Bounder
66 Magic Cylinder; Lava Golem; Thestalos the Firestorm Monarch; Tsukuyomi
64 Scapegoat; Enemy Controller; Solemn Judgment; United We Stand; Mage Power; Blowback Dragon; Widespread Ruin
62 Creature Swap; Dust Tornado; Granmarg the Rock Monarch; Dekoichi the Battlechanted Locomotive; Kycoo the Ghost Destroyer; Mystic Tomato; Fusilier Dragon, the Dual-Mode Beast; Compulsory Evacuation Device; Raigeki Break
60 Metamorphosis; Trap Hole; Don Zaloog; Asura Priest; Berserk Gorilla; Summoned Skull; Skull Archfiend of Lightning
58 Morphing Jar; Man-Eater Bug; Old Vindictive Magician; Spear Dragon; Dark Ruler Ha Des; Big Koala; Swords of Concealing Light; Abyss Soldier
56 Gemini Elf; Archfiend Soldier; Skilled Dark Magician; Penguin Soldier; Zombyra the Dark; Dark Driceratops; Luster Dragon; Mad Dog of Darkness; Insect Knight; Gravekeeper's Spy; Barrel Dragon; Ceasefire; Mind Control; Phoenix Wing Wind Blast; Nightmare Wheel; Ancient Gear Golem; Chiron the Mage; Horn of Heaven
54 Blade Knight; Mechanicalchaser; Night Assailant; Axe of Despair; Vampire Lady; Swarm of Locusts; Mystic Swordsman LV2; Freed the Matchless General; Sacred Phoenix of Nephthys; Ninja Grandmaster Sasuke; Skilled White Magician; Command Knight; Chaos Command Magician
52 Goblin Attack Force; Giant Rat; Newdoria; Blue-Eyes White Dragon; Tyrant Dragon; Buster Blader; Guardian Angel Joan; Neo Bug; Sasuke Samurai #4; Strike Ninja; Opticlops; Dark Blade; Hysteric Fairy; Giga Gagagigo; Kaiser Glider; Marauding Captain; The Creator
50 Shining Angel; Monster Reincarnation; Offerings to the Doomed; Ancient Gear Beast; Magical Marionette; Theban Nightmare; Pitch-Black Warwolf; Bazoo the Soul-Eater; Obnoxious Celtic Guard; Solar Flare Dragon; Gearfried the Iron Knight; La Jinn the Mystical Genie of the Lamp; 7 Colored Fish; Amazoness Swords Woman; Wall of Illusion; Nobleman of Extermination; Rope of Life
48 Mask of Darkness; Seven Tools of the Bandit; Spellbinding Circle; Dark Necrofear; Hayabusa Knight; Dark Dust Spirit; Gravekeeper's Spear Soldier; Giant Orc; Mudora; Rush Recklessly; Penumbral Soldier Lady; Chaosrider Gustaph; Susa Soldier; The Fiend Megacyber; Swarm of Scarabs; Hane-Hane
46 Giant Germ; UFO Turtle; Pyramid Turtle; Gravekeeper's Guard; Black Pendant; Magic Jammer; Divine Wrath; Des Koala; Stealth Bird; Big Shield Gardna; Mataza the Zapper; Lady Ninja Yae; Exile of the Wicked; Des Lacooda; Mystik Wok; Reaper of the Cards
44 Mother Grizzly; Flying Kamakiri #1; Dark Magician; Despair from the Dark; Wave-Motion Cannon; Waboku; Giant Trunade; Legendary Jujitsu Master; Guardian Sphinx; Apprentice Magician; Upstart Goblin; D.D. Survivor; Soul Exchange; Nobleman-Eater Bug; Draining Shield; Big Bang Shot; Reinforcement of the Army; Cannon Soldier; Magic Drain; Shadow Spell; Megamorph
42 Gravity Bind; Level Limit - Area B; Fairy Meteor Crush; Fusion Sword Murasame Blade; Jar of Greed; Horn of the Unicorn; Threatening Roar; Book of Taiyou; Magical Merchant; Emissary of the Afterlife; Robbin' Goblin; Interdimensional Matter Transporter; Trap Dustshoot; Dark Mirror Force; D.D. Scout Plane; Royal Magical Library
40 Red-Eyes Black Dragon; Malevolent Nuzzler; Block Attack; Riryoku; Rescue Cat; Time Seal; Masked Dragon; Autonomous Action Unit; Snake Fang; Skull Dice; Winged Sage Falcos; Mirror Wall; Reinforcements; Castle Walls
38 Cosmo Queen; Messenger of Peace; Poison of the Old Man; Meteor of Destruction; Pikeru's Circle of Enchantment; Negate Attack; Swift Gaia the Fierce Knight; Pixie Knight; Token Feastevil; Kuriboh; Winged Kuriboh; Card of Safe Return; Just Desserts
34 Limiter Removal; Ookazi; Tremendous Fire; Secret Barrel; Sebek's Blessing; Card of Sanctity; Sword of Dragon's Soul; Beast Fangs; Shield & Sword; Stop Defense; Graceful Dice; Dark Room of Nightmare; Spell Shield Type-8; Curse of Anubis; Cemetary Bomb; Covering Fire; Last Will
28 Hinotama; Dian Keto the Cure Master; Solemn Wishes; Soul of the Pure; Laser Cannon Armor; Dragon Treasure; Legendary Sword; Power of Kaishin; Silver Bow and Arrow; Raise Body Heat; Book of Secret Arts; Violet Crystal; Dark Energy; Follow Wind; Cestus of Dagla; Spell Reproduction; Time Wizard
"""
# Two (or three) of these may be in one cup.
COPIES = {
    3: "Smashing Ground; Fissure; Sakuretsu Armor; Trap Hole; Waboku; Book of Moon; Dust Tornado; Enemy Controller; Hammer Shot; Bottomless Trap Hole; "
       "Widespread Ruin; Compulsory Evacuation Device; Axe of Despair; Raigeki Break; Rush Recklessly; Nightmare Wheel; Magic Jammer",
    2: "Mage Power; United We Stand; Reinforcements; Seven Tools of the Bandit; Draining Shield; Black Pendant; Monster Reincarnation; Spellbinding Circle; Magic Cylinder; "
       "Offerings to the Doomed; Threatening Roar; Malevolent Nuzzler; Phoenix Wing Wind Blast; Tribute to The Doomed; Jar of Greed; Upstart Goblin; Creature Swap; Mind Control; "
       "Scapegoat; Swords of Concealing Light; Big Bang Shot; Mystik Wok; Horn of the Unicorn; Magic Drain; Divine Wrath; Ceasefire; Horn of Heaven; Solemn Judgment; Shadow Spell; "
       "Gemini Elf; Archfiend Soldier; Mechanicalchaser; D.D. Assailant; Mystic Tomato; Dekoichi the Battlechanted Locomotive; Kycoo the Ghost Destroyer; Reflect Bounder; Spear Dragon; "
       "Man-Eater Bug; Old Vindictive Magician; Penguin Soldier; Giant Rat; Shining Angel; Skilled Dark Magician; Insect Knight; Luster Dragon; Mad Dog of Darkness; Zombyra the Dark; "
       "Asura Priest; Don Zaloog; Berserk Gorilla; Gravekeeper's Spy; Newdoria; Night Assailant; Summoned Skull; Zaborg the Thunder Monarch; Mobius the Frost Monarch; Dark Driceratops",
}
# These need a deck built around them, or the opponent program cannot use them.
OUT = """
Left Arm of the Forbidden One; Left Leg of the Forbidden One; Right Arm of the Forbidden One; Right Leg of the Forbidden One; Slifer the Sky Dragon; Obelisk the Tormentor;
The Winged Dragon of Ra; Manju of the Ten Thousand Hands; Senju of the Thousand Hands; Sonic Bird; King of the Swamp; Castle of Dark Illusions; Lord of D.; Level Up!; Polymerization;
Ojama Black; Ojama Green; Ojama Yellow; Ojama Trio; Ojama King; Heavy Mech Support Platform; Union Rider; Melchid the Four-Face Beast; Grand Tiki Elder; Thousand-Eyes Idol; Parasite Paracide;
Milus Radiant; Hoshiningen; Pinch Hopper; Troop Dragon; Cobra Jar; Humanoid Slime; Worm Drake; Kojikocy; Petit Angel; Shining Friendship; Emes the Infinity; Megarock Dragon; Kazejin; Suijin;
Sanga of the Thunder; Insect Queen; Metal Armored Bug; Invader of Darkness; Dimension Fusion; Return from the Different Dimension; Different Dimension Dragon; Wasteland; Forest; Mountain; Yami; Sogen;
A Legendary Ocean; The Sanctuary in the Sky; Terraforming; Toon World; Necrovalley; Call of the Mummy; Book of Life; Stamping Destruction; Jam Breeding Machine; Infinite Cards; Ectoplasmer; Cold Wave;
Mask of Brutality; Mask of the Accursed; Mask of Dispel; Mask of Restrict; 7 Completed; Cost Down; Diffusion Wave-Motion; Insect Barrier; Salvage; Second Coin Toss; The A. Forces; Ultra Evolution Pill;
De-Spell; Jade Insect Whistle; Dark Factory of Mass Production; Monster Gate; Reasoning; Serial Spell; The Shallow Grave; Different Dimension Gate; Double Spell; Exchange; Final Flame; Flint; Machine Conversion Factory;
Machine Duplication; Necklace of Command; Nitro Unit; Question; Salamandra; Seal of the Ancients; Soul Reversal; Spell Absorption; A Feather of the Phoenix; Soul Release; Emergency Provisions; Reload;
The Warrior Returning Alive; Embodiment of Apophis; Deck Devastation Virus; Dragon's Rage; Destiny Board; Blast Held by a Tribute; Desert Sunlight; Backup Soldier; Cursed Seal of the Forbidden Spell; DNA Surgery;
Fairy Box; Metalmorph; Rare Metalmorph; Zero Gravity; Drop Off; Royal Decree; Skill Drain; Acid Trap Hole; Anti-Spell Fragrance; Aqua Chorus; Assault on GHQ; Chain Burst; Chain Destruction; Coffin Seller;
Cross Counter; Dramatic Rescue; Enervating Mist; Fiend Comedian; Forced Ceasefire; Goblin Fan; Greed; Hallowed Life Barrier; Hero Signal; Judgment of Anubis; Kozaky's Self-Destruct Button; Last Turn; Muko;
Penalty Game!; Royal Command; Royal Surrender; Shift; Solar Ray; Spell-Stopping Statute; Spirit Barrier; Taunt; Tragedy; Ultimate Offering; Windstorm of Etaqua; Cyber-Stein; Otohime; Needle Worm;
Total Defense Shogun; Labyrinth Wall; Mind on Air; Darklord Marie; Shadow Ghoul; Thunder Dragon; Byser Shock; Mystic Swordsman LV6; Darkfire Soldier #1; Gyaku-Gire Panda; Revival Jam;
Elephant Statue of Blessing; Elephant Statue of Disaster; Desertapir; Rafflesia Seduction; Ray & Temperature; Oscillo Hero; Wattkid; Ultimate Baseball Kid; Dark Cat with White Tail; Dark Bat; Bio-Mage; Liquid Beast;
Ryu-Kishin; Lizard Soldier; One-Eyed Shield Dragon; A-Team: Trap Disposal Unit; Brain Jacker; Granadora; Flame Manipulator; Armed Ninja; The Kick Man; Yamata Dragon; Hino-Kagu-Tsuchi; Serpent Night Dragon
"""
ADD = """UFO Turtle; Mystic Swordsman LV2; Theban Nightmare; Raigeki Break; Nobleman of Extermination; Tribute to The Doomed; Skilled White Magician; Opticlops; Dark Blade; Robbin' Goblin; Magic Drain; Chaosrider Gustaph;
Shield & Sword; Fusion Sword Murasame Blade; Autonomous Action Unit; Freed the Brave Wanderer; Susa Soldier; Dancing Fairy; Nobleman-Eater Bug; Amazoness Archers"""
# Fusions for Metamorphosis, one or two of every level that has a useful one.
EXTRA = "Thousand-Eyes Restrict; Dragoness the Wicked Knight; Darkfire Dragon; Dark Balter the Terrible; Fiend Skull Dragon; Dark Flare Knight; Ryu Senshi; Dark Blade the Dragon Knight; King Dragun; St. Joan; Gatling Dragon; Dark Paladin; Master of Oz; Black Skull Dragon"

names = lambda s: [n.strip() for n in s.replace('\n', ' ').split(';') if n.strip()]


def ydk(path):
    out = []
    for line in open(path, encoding='utf-8'):
        line = line.strip()
        if line in ('#extra', '!side'):
            break
        if line.isdigit():
            out.append(int(line))
    return out


def group(c):
    return 's' if c['type'] & 2 else 't' if c['type'] & 4 else 'm' if c['level'] <= 4 else 'h'


def worth(c, g):
    """A value from the stats."""
    if g in 'st':
        return 24
    best, eff = c['atk'], 5 if c['type'] & 0x20 else 0
    if g == 'm':
        v = 52 if best >= 1900 else 48 if best >= 1800 else 43 if best >= 1700 else 37 if best >= 1600 else 31 if best >= 1500 else 26 if best >= 1400 else 20
        return max(v, 38 if c['def'] >= 2000 else 30 if c['def'] >= 1800 else 0) + eff
    if c['level'] <= 6:
        return (46 if best >= 2400 else 41 if best >= 2300 else 36 if best >= 2200 else 28 if best >= 2000 else 20) + eff
    return (40 if best >= 2800 else 34 if best >= 2600 else 24) + eff


def main():
    cat = load('data', 'catalog.json')['cards']
    by_name, by_id = {c['name_en']: c for c in cat}, {c['id']: c for c in cat}
    links = {int(k) for k in load('data', 'journey', 'links.json')}
    packs = load('data', 'journey', 'packs.json')
    use = collections.Counter(i for p in glob.glob(P('data', 'bot_decks', '*strict*.ydk')) for i in set(ydk(p)))
    known = {i for p in packs for i in p['cards'] + p['boss']}
    power = {}
    for line in POWER.strip().splitlines():
        n, rest = line.split(' ', 1)
        for name in names(rest):
            if name in power:
                sys.exit(f'{name} is rated twice')
            power[name] = int(n)
    out_names, add = set(names(OUT)), set(names(ADD))
    copies = {name: n for n, s in COPIES.items() for name in names(s)}
    missing = [n for n in [*power, *copies, *add] if n not in by_name]
    if missing:
        print('not in the card pool:', ', '.join(missing))

    cards = {}
    for c in cat:
        name = c['name_en']
        if c['limit_strict'] == 0 or c['type'] & (0x40 | 0x80 | 0x400000) or name in out_names:
            continue
        rated = name in power
        if not (rated or name in add or use[c['id']] or c['id'] in known or c['rarity'] in ('S', 'SS', 'SSS')):
            continue
        if c['id'] in links and not rated:
            continue
        g = group(c)
        v = power.get(name) or worth(c, g)
        if v < (28 if g in 'mh' else 26):
            continue
        cards[c['id']] = [g, v, min(copies.get(name, 1), c['limit_strict'])]
    extra = [by_name[n]['id'] for n in names(EXTRA)]

    tastes = {}
    for ch in load('data', 'campaign.json')['characters']:
        deck = [by_id[i] for p in glob.glob(P('data', 'bot_decks', f"{ch['id']}_t*_strict.ydk")) + glob.glob(P('data', 'bot_decks', f"{ch['id']}_strict.ydk")) for i in ydk(p) if i in by_id]
        deck += [by_id[i] for i in ch.get('deck_main_strict') or [] if i in by_id]
        mon = [c for c in deck if not c['type'] & 6]
        top = lambda k, lo, n: {str(v): round(m / len(mon), 2) for v, m in collections.Counter(c[k] for c in mon).most_common(n) if m / len(mon) >= lo} if mon else {}
        tastes[ch['id']] = {
            'race': top('race', .16, 2),
            'attr': top('attribute', .3, 2),
            'traps': round(sum(1 for c in deck if c['type'] & 4) / max(1, len(deck)), 2),
            'own': sorted({c['id'] for c in deck if c['id'] in cards and cards[c['id']][1] < 90}),
        }
    data = {'_generated': 'tools/build_draft_cube.py', 'cards': {str(k): v for k, v in sorted(cards.items())}, 'extra': extra, 'tastes': tastes}
    with open(P('data', 'draft', 'cube.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('"tastes":', '\n"tastes":').replace('"extra":', '\n"extra":') + '\n')
    size = collections.Counter()
    for g, _, n in cards.values():
        size[g] += n
    print(len(cards), 'cards', dict(size))
    if '--show' in sys.argv:
        for g in 'mhst':
            print('##', g, '; '.join(f"{by_id[i]['name_en']} {v[1]}{'x%d' % v[2] if v[2] > 1 else ''}" for i, v in sorted(cards.items(), key=lambda x: -x[1][1]) if v[0] == g))
        for k, t in tastes.items():
            print(k, t['race'], t['attr'], t['traps'], len(t['own']))


if __name__ == '__main__':
    main()
