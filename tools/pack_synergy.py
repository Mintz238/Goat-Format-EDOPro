"""What ties the Journey's cards and starting packs together (used by build_journey_data.py).

* PACK_SWAPS   cards that leave / join the packs of build_packs(), so every pack can destroy monsters, remove Spells and
               Traps, and hold cards that replace themselves.
* STYLES/EASY  how a pack plays, and which ones are easy for a newcomer.
* FORMULAS     two packs that make a known deck together, with the bridge cards the link card offers.
* build_synergy()  data/journey/synergy.json: for every card a run can get, its jobs (`r`), what it gives to other cards
               (`g`) and what it needs from them (`n`). app/src/journey/synergy.ts reads it.

The lists are by hand, from the card texts and the research on the real format (docs/journey/PACK_LINKS.md).
"""

import re

TYPE_MONSTER, TYPE_SPELL, TYPE_TRAP, TYPE_FLIP, TYPE_EQUIP = 0x1, 0x2, 0x4, 0x200000, 0x40000


def names(text):
    return [n.strip() for n in text.strip().split("|") if n.strip()]


# ---------------------------------------------------------------- packs

PACK_SWAPS = {
    "dragon": ("One-Eyed Shield Dragon|Lesser Dragon|Koumori Dragon|Castle Walls",
               "Dust Tornado|Nobleman of Extermination|Smashing Ground|Jar of Greed"),
    "warrior": ("Elemental HERO Avian|Elemental HERO Burstinatrix|Skull Dice|Graceful Dice",
                "Hayabusa Knight|D.D. Warrior Lady|Dust Tornado|Giant Trunade"),
    "caster": ("Illusionist Faceless Mage|Frontier Wiseman|Reload|Invitation to a Dark Sleep|Lord of D.",
               "Royal Magical Library|Smashing Ground|Nobleman of Extermination|Gemini Elf|A Man with Wdjat"),
    "fiend": ("Dark King of the Abyss|Grand Tiki Elder|Melchid the Four-Face Beast", "Dust Tornado|Giant Trunade|Skull Knight #2"),
    "machine": ("Acrobat Monkey|Guardian of the Throne Room|Metalmorph|Ancient Gear Soldier",
                "Dust Tornado|Nobleman of Extermination|Helping Robo for Combat|Jar of Greed"),
    "beast": ("Ancient One of the Deep Forest", "Berserk Gorilla"),
    "sea": ("Liquid Beast|Turtle Bird", "Night Assailant|Giant Trunade|Jar of Greed"),
    "swarm": ("Worm Drake", "Nimble Momonga"),
    "fairy": ("Bio-Mage|Doma The Angel of Silence|Dark Witch", "Dust Tornado|Smashing Ground|Nobleman of Extermination|Jar of Greed"),
    "zombie": ("Clown Zombie|Master Kyonshee|Waboku", "Double Coston|Dust Tornado|Giant Trunade|Jar of Greed"),
    "sky": ("Wattkid|Skull Red Bird|United Resistance|Peacock", "Tornado Bird|Nobleman of Extermination|Slate Warrior|Twin-Headed Behemoth"),
    "earth": ("Elephant Statue of Disaster|Kabazauls|Crawling Dragon #2|Solemn Wishes", "Dust Tornado|Nobleman of Extermination|UFO Turtle|Jar of Greed"),
    "burn": ("", "Penguin Soldier|Dust Tornado|UFO Turtle"),
    "flip": ("", "Swarm of Locusts|Swarm of Scarabs|Dust Tornado"),
    "monarch": ("", "Precious Cards from Beyond|Kaiser Sea Horse"),
    "chaos": ("", "Nobleman of Extermination"),
    "equip": ("Little-Winguard|Vampire Lady|Mask of Brutality", "Iron Blacksmith Kotetsu|Dust Tornado|Giant Trunade|Smashing Ground|Enemy Controller"),
    "zoo": ("", "Giant Trunade|Big Bang Shot"),
    "ninja": ("", ""),
    "skilldrain": ("", "Giant Rat|Dust Tornado|Nobleman of Extermination|Jar of Greed"),
    "pacman": ("", "Dust Tornado"),
    "goat": ("", "Dust Tornado|Thunder Dragon"),
}

# How a pack wants to win. aggro: attack early; big: Tribute Summon strong monsters; control: answer everything and win
# later; burn: damage without attacks.
STYLES = {
    "dragon": "big", "warrior": "aggro", "caster": "control", "fiend": "big", "machine": "big", "beast": "aggro", "sea": "big",
    "swarm": "control", "fairy": "big", "zombie": "control", "sky": "aggro", "earth": "big", "burn": "burn", "flip": "control",
    "monarch": "big", "chaos": "control", "equip": "aggro", "zoo": "aggro", "ninja": "aggro", "skilldrain": "aggro",
    "pacman": "burn", "goat": "control",
}
EASY = {"dragon", "warrior", "beast", "zoo", "skilldrain", "equip", "sky", "burn"}

# (pack, pack, name vi, name en, bridge cards, how it wins vi, en)
FORMULAS = [
    ("dragon", "equip", "Rồng Giáp Sắt", "Iron Dragons", "Spear Dragon|Big Bang Shot|Fairy Meteor Crush",
     "Trang bị cho Rồng rồi đánh xuyên thủ.", "Equip the Dragons and pierce every wall."),
    ("dragon", "sky", "Bá Chủ Bầu Trời", "Rulers of the Sky", "Mountain|Flying Kamakiri #1|Winged Sage Falcos",
     "Núi cho Rồng, Thú Có Cánh và Sấm Sét thêm 200 ATK cùng lúc.", "Mountain gives Dragons, Winged Beasts and Thunder 200 ATK at once."),
    ("dragon", "monarch", "Long Đế", "Dragon Emperor", "Kaiser Sea Horse|Masked Dragon|Soul Exchange",
     "Rồng nhỏ làm vật tế, Rồng lớn và Đế vương dọn sân.", "Small Dragons are the Tributes; big ones and Monarchs clear the field."),
    ("warrior", "chaos", "Chiến Binh Hỗn Mang", "Chaos Warriors", "D.D. Warrior Lady|Blade Knight|Don Zaloog",
     "Chiến Binh ÁNH SÁNG và BÓNG TỐI đánh trước, rồi vào Mộ gọi Hỗn mang.", "LIGHT and DARK Warriors attack first, then feed Chaos from the Graveyard."),
    ("warrior", "equip", "Một Nhát Quyết Định", "One-Strike Samurai", "Armed Samurai - Ben Kei|Axe of Despair|Marauding Captain",
     "Dồn Trang Bị lên một chiến binh rồi kết thúc trong một lượt.", "Stack Equips on one Warrior and end it in a turn."),
    ("warrior", "ninja", "Đội Đặc Nhiệm", "Special Forces", "D.D. Assailant|D.D. Survivor|Strike Ninja",
     "Quái nào đụng vào cũng bị loại khỏi trận.", "Whatever touches them is removed from play."),
    ("caster", "flip", "Ảo Thuật Lật Bài", "Card Tricks", "Magician of Faith|Old Vindictive Magician|Tsukuyomi",
     "Lật pháp sư để phá quái và dùng lại Phép.", "Flip the Spellcasters to destroy monsters and reuse Spells."),
    ("caster", "fiend", "Bóng Đêm", "Nightfall", "Yami|Mystic Tomato|Kycoo the Ghost Destroyer",
     "Yami cho cả Pháp Sư lẫn Ác Quỷ thêm 200 ATK.", "Yami gives Spellcasters and Fiends 200 ATK together."),
    ("caster", "equip", "Kiếm Phép", "Spellblades", "Maha Vailo|Magical Marionette|Mage Power",
     "Càng dùng Phép, pháp sư càng mạnh.", "The more Spells you use, the stronger the Spellcasters."),
    ("fiend", "skilldrain", "Quỷ Đứt Xích", "Unchained Fiends", "Giant Orc|Zombyra the Dark|Skill Drain",
     "Skill Drain xóa điểm yếu của những con quái to rẻ.", "Skill Drain wipes the drawbacks of cheap giants."),
    ("fiend", "zombie", "Nghĩa Địa Thức Giấc", "Waking Graves", "Mystic Tomato|Pyramid Turtle|Ryu Kokki",
     "Quái nhỏ chết đi gọi quái to ra thay.", "Small monsters fall and call the big ones."),
    ("machine", "monarch", "Cỗ Máy Đế Chế", "Imperial Machines", "D.D. Scout Plane|Brain Control|Fusilier Dragon, the Dual-Mode Beast",
     "Cướp quái địch làm vật tế cho cỗ máy lớn.", "Steal a monster and Tribute it for a big Machine."),
    ("machine", "skilldrain", "Cỗ Máy Vô Cảm", "Numb Engines", "Fusilier Dragon, the Dual-Mode Beast|Skill Drain|Limiter Removal",
     "Rồng Máy 2800 ATK ra sân không cần vật tế khi có Skill Drain.", "A 2800 ATK Machine needs no Tribute under Skill Drain."),
    ("machine", "burn", "Pháo Đài", "The Fortress", "Cannon Soldier|Bowganian|Dark Room of Nightmare",
     "Máy bắn mỗi lượt, địch cháy dần.", "Machines shoot every turn and the enemy burns down."),
    ("beast", "swarm", "Rừng Rậm", "Deep Jungle", "Forest|Giant Rat|Nimble Momonga",
     "Forest cho Thú, Côn Trùng và Thực Vật thêm 200 ATK.", "Forest gives Beasts, Insects and Plants 200 ATK."),
    ("beast", "zoo", "Bầy Thú Hoang", "Wild Pack", "Enraged Battle Ox|Berserk Gorilla|Bazoo the Soul-Eater",
     "Bò Nổi Giận cho cả đàn đánh xuyên thủ.", "Enraged Battle Ox lets the whole pack pierce."),
    ("beast", "skilldrain", "Thú Dữ Đứt Cương", "Loose Beasts", "Berserk Gorilla|Goblin Attack Force|Big Bang Shot",
     "Toàn quái từ 1700 ATK, đánh từ lượt đầu.", "Nothing under 1700 ATK, attacking from turn one."),
    ("sea", "monarch", "Thủy Triều Đế Vương", "Tidal Monarchs", "Mother Grizzly|Mobius the Frost Monarch|Night Assailant",
     "Quái NƯỚC tự gọi nhau làm vật tế cho Đế vương.", "WATER monsters call each other as Tributes for the Monarchs."),
    ("sea", "flip", "Vực Sâu", "The Abyss", "Penguin Soldier|Nightmare Penguin|Book of Taiyou",
     "Lật chim cánh cụt, trả cả sân địch về tay.", "Flip the penguins and return the enemy's field to the hand."),
    ("sea", "swarm", "Đầm Lầy", "The Swamp", "A Legendary Ocean|Mother Grizzly|Penguin Soldier",
     "Đại Dương giảm cấp mọi quái NƯỚC, kể cả thằn lằn to.", "The Ocean lowers the Level of every WATER monster, big lizards too."),
    ("swarm", "pacman", "Bọ Úp Lật", "Flipping Swarm", "Swarm of Locusts|Swarm of Scarabs|Book of Taiyou",
     "Mỗi lượt lật một con bọ, mỗi lượt phá một lá.", "Flip a bug every turn, destroy a card every turn."),
    ("fairy", "chaos", "Thiên Thần Sa Ngã", "Fallen Angels", "Shining Angel|Airknight Parshath|Thunder Dragon",
     "Quái Tiên ÁNH SÁNG nuôi Mộ cho Hỗn mang.", "LIGHT Fairies fill the Graveyard for Chaos."),
    ("fairy", "burn", "Lửa Thiên Đường", "Heaven's Fire", "Fire Princess|Solemn Wishes|Dark Room of Nightmare",
     "Mỗi lần bạn hồi LP, địch bị đốt.", "Every time you gain LP the enemy burns."),
    ("fairy", "goat", "Kỵ Sĩ Trời", "Airknights", "Airknight Parshath|Shining Angel|Enemy Controller",
     "Dọn đường cho Kỵ Sĩ Trời đánh để rút bài.", "Clear the way so the Airknight hits and draws."),
    ("zombie", "earth", "Hoang Mạc", "The Wasteland", "Wasteland|Pyramid Turtle|Giant Rat",
     "Hoang Mạc cho Xác Sống, Đá và Khủng Long thêm 200 ATK.", "Wasteland gives Zombies, Rocks and Dinosaurs 200 ATK."),
    ("zombie", "pacman", "Kim Tự Tháp", "The Pyramid", "Des Lacooda|Book of Taiyou|Guardian Sphinx",
     "Úp rồi lật mỗi lượt: rút bài, trả quái, đốt máu.", "Set and flip every turn: draw, bounce, burn."),
    ("sky", "monarch", "Sấm Sét Đế Vương", "Thunder Monarchs", "Zaborg the Thunder Monarch|Thunder Dragon|Flying Kamakiri #1",
     "Chim nhỏ làm vật tế, Sấm Đế phá quái ngay khi ra sân.", "Small birds are the Tributes; Zaborg destroys a monster on arrival."),
    ("sky", "chaos", "Bão Hỗn Mang", "Chaos Storm", "Thunder Dragon|Sacred Crane|Kycoo the Ghost Destroyer",
     "Rồng Sấm vừa thêm bài vừa bỏ quái ÁNH SÁNG vào Mộ.", "Thunder Dragon adds cards and puts LIGHT in the Graveyard."),
    ("earth", "zoo", "Đất Nổi Giận", "Angry Earth", "Giant Rat|Granmarg the Rock Monarch|Enraged Battle Ox",
     "Chuột gọi quái ĐẤT, quái ĐẤT đánh liên tục.", "The Rat calls EARTH monsters and they never stop attacking."),
    ("earth", "burn", "Núi Lửa", "The Volcano", "Solar Flare Dragon|UFO Turtle|Thestalos the Firestorm Monarch",
     "Rùa gọi Rồng Mặt Trời, mỗi lượt địch cháy thêm.", "The Turtle calls Solar Flare Dragons that burn every turn."),
    ("burn", "zoo", "Gấu Trúc Đốt Nhà", "Panda Burn", "Gyaku-Gire Panda|Des Koala|Just Desserts",
     "Địch càng đông quái, Gấu Trúc càng khỏe và càng cháy đau.", "The more monsters they have, the stronger the Panda and the burn."),
    ("burn", "pacman", "Khóa Và Đốt", "Lock Burn", "Stealth Bird|Wave-Motion Cannon|Threatening Roar",
     "Cầm chân địch, Chim Tàng Hình đốt 1000 mỗi lần lật.", "Hold them off while Stealth Bird burns 1000 on every flip."),
    ("flip", "goat", "Dê Lật Bài", "Flipping Goats", "Scapegoat|Tsukuyomi|Magician of Faith",
     "Dê che cho quái Lật, quái Lật kéo bài về tay.", "The goats cover the Flip monsters, which bring cards back."),
    ("flip", "pacman", "Lật Không Ngừng", "Endless Flips", "Des Lacooda|Book of Taiyou|Guardian Sphinx",
     "Quái tự úp lại, lượt nào cũng lật.", "They set themselves again and flip every turn."),
    ("monarch", "goat", "Đế Vương Cướp Hồn", "Soul Control", "Soul Exchange|Brain Control|Airknight Parshath",
     "Dùng chính quái địch làm vật tế.", "Tribute their own monsters."),
    ("chaos", "goat", "Hỗn Mang Kiểm Soát", "Chaos Control", "Kycoo the Ghost Destroyer|Thunder Dragon|Metamorphosis",
     "Đổi từng lá với địch, kết thúc bằng Hỗn mang.", "Trade card for card and finish with Chaos."),
    ("chaos", "ninja", "Trở Về Từ Dị Giới", "Chaos Return", "Dimension Fusion|D.D. Scout Plane|Strike Ninja",
     "Loại quái của mình ra ngoài rồi gọi tất cả về một lúc.", "Remove your own monsters, then call them all back at once."),
    ("ninja", "zoo", "Thú Dị Giới", "Beasts from Beyond", "Bazoo the Soul-Eater|Dimension Fusion|D.D. Survivor",
     "Bazoo ăn Mộ để to lên, Dimension Fusion gọi chúng về.", "Bazoo eats the Graveyard to grow; Dimension Fusion returns it all."),
]

# ---------------------------------------------------------------- jobs

KILL = names("""D.D. Warrior Lady|D.D. Assailant|Exiled Force|Man-Eater Bug|Penguin Soldier|Hane-Hane|Old Vindictive Magician|Tsukuyomi|
Zaborg the Thunder Monarch|Granmarg the Rock Monarch|Ninja Grandmaster Sasuke|Tribe-Infecting Virus|Magical Marionette|Blowback Dragon|
Barrel Dragon|Time Wizard|Desertapir|Dark Cat with White Tail|4-Starred Ladybug of Doom|Swarm of Scarabs|Golem Sentry|Guardian Sphinx|
Legendary Jujitsu Master|Dark Dust Spirit|Possessed Dark Soul|Cyber Jar|Newdoria|Relinquished|Abyss Soldier|
Black Luster Soldier - Envoy of the Beginning|Chaos Sorcerer|Mystic Swordsman LV2|Gravekeeper's Assailant|Gravekeeper's Guard|Lava Golem|
Wall of Illusion|Smashing Ground|Fissure|Hammer Shot|Nobleman of Crossout|Brain Control|Soul Exchange|Enemy Controller|Creature Swap|
Book of Moon|Snatch Steal|Different Dimension Gate|Raigeki Break|Phoenix Wing Wind Blast|Sakuretsu Armor|Trap Hole|Bottomless Trap Hole|
Widespread Ruin|Compulsory Evacuation Device|Ring of Destruction|Mirror Force|Torrential Tribute|Spellbinding Circle|Shadow Spell|
Nightmare Wheel|Deck Devastation Virus|Blast Held by a Tribute|Tyrant Dragon|Dark Magician of Chaos|Amazoness Swords Woman|Levia-Dragon - Daedalus|
Armed Dragon LV5|Armed Dragon LV7|Ojama Delta Hurricane!!|Burst Stream of Destruction|Triangle Ecstasy Spark""")
KILL_ST = names("""Dust Tornado|Nobleman of Extermination|Giant Trunade|Mystical Space Typhoon|Heavy Storm|Breaker the Magical Warrior|
Mobius the Frost Monarch|Chiron the Mage|Swarm of Locusts|Lady Ninja Yae|Armed Ninja|Crimson Ninja|Nightmare Penguin|Tornado Bird|De-Spell|
Royal Decree|Jinzo|Raigeki Break|Phoenix Wing Wind Blast|Infernal Flame Emperor|Byser Shock|Stamping Destruction|Dark Magic Attack|
Harpies' Hunting Ground|Levia-Dragon - Daedalus|Cold Wave""")
RECRUIT = names("""Masked Dragon|Mystic Tomato|Giant Rat|Mother Grizzly|Howling Insect|Flying Kamakiri #1|Shining Angel|Pyramid Turtle|UFO Turtle|
Apprentice Magician|Troop Dragon|Giant Germ|Nimble Momonga""")
PLUS = RECRUIT + names("""Magician of Faith|Mask of Darkness|Magical Merchant|Airknight Parshath|Des Lacooda|Thunder Dragon|Sacred Crane|
Night Assailant|Morphing Jar|Sinister Serpent|Freed the Matchless General|Pot of Greed|Graceful Charity|Upstart Goblin|Jar of Greed|Sangan|
Dekoichi the Battlechanted Locomotive|Gravekeeper's Spy|Reinforcement of the Army|The Warrior Returning Alive|Monster Reincarnation|Cyber Jar|
Card Destruction|Helping Robo for Combat|Iron Blacksmith Kotetsu|Precious Cards from Beyond|Royal Magical Library|Premature Burial|
Call of the Haunted|Return from the Different Dimension|Dimension Fusion|Behemoth the King of All Animals|Dark Magician of Chaos|Don Zaloog|
Manju of the Ten Thousand Hands|Senju of the Thousand Hands|Sonic Bird|Twin-Headed Behemoth|Emissary of the Afterlife|Salvage|Book of Life|
Vampire Lord|Skull Knight #2|Terraforming|Toon Table of Contents|Delinquent Duo|The Creator|Marauding Captain|Skilled Dark Magician|
Masked Sorcerer|Birdface|Thestalos the Firestorm Monarch|The Shallow Grave|Heart of the Underdog|Dark Factory of Mass Production|
Black Luster Soldier - Envoy of the Beginning""")
GUARD = names("""Waboku|Threatening Roar|Spirit Reaper|Scapegoat|Swords of Concealing Light|Swords of Revealing Light|Gravity Bind|
Level Limit - Area B|Messenger of Peace|Nightmare Wheel|Spellbinding Circle|Gora Turtle|Des Lacooda|Kuriboh|Winged Kuriboh|Revival Jam|
Giant Soldier of Stone|Time Seal|Big-Tusked Mammoth|Royal Keeper|Wandering Mummy|Neo Aqua Madoor|Magic Cylinder|Solemn Judgment|Draining Shield|
Mirror Wall|Gravekeeper's Guard|Gravekeeper's Spy|B.E.S. Big Core|Monk Fighter|Moai Interceptor Cannons|Castle Walls|Stealth Bird|
Two Thousand Needles|Mystical Elf|Labyrinth Wall|Wall of Illusion|Castle of Dark Illusions|Guardian Sphinx|Hieracosphinx|Insect Barrier|
Jam Defender|Fairy Box|Shadow Spell|Desert Sunlight|Invitation to a Dark Sleep""")

# ---------------------------------------------------------------- gives and needs

# What a card can bring to others. `t` id, icon, what a card GIVES, what a card NEEDS (vi, en).
TAGS = [
    ("fodder", "🕯", "Vật tế dễ kiếm", "Easy Tributes", "Vật tế", "Tributes"),
    ("big", "🐘", "Quái Cấp 5 trở lên", "Level 5+ monster", "Quái Cấp 5 trở lên", "Level 5+ monsters"),
    ("flip", "🎭", "Quái muốn được lật", "Wants to be flipped", "Quái Lật", "Flip monsters"),
    ("equip", "🗡", "Trang Bị", "Equip Spell", "Trang Bị", "Equip Spells"),
    ("hitter", "💪", "Quái đánh khỏe", "Strong attacker", "Quái từ 1700 ATK", "monsters with 1700+ ATK"),
    ("wild", "🐗", "Công cao, có điểm yếu", "High ATK with a drawback", "Quái to có điểm yếu", "big monsters with drawbacks"),
    ("crowd", "🐏", "Nhiều quái một lúc", "Several monsters at once", "Sân đông quái", "a wide field"),
    ("grave", "⚰", "Đưa bài vào Mộ", "Fills the Graveyard", "Mộ nhiều quái", "monsters in the Graveyard"),
    ("spare", "♻", "Bỏ đi vẫn có lợi", "Good to discard", "Lá để bỏ", "cards to discard"),
    ("banish", "🌀", "Loại bài khỏi trận", "Removes from play", "Quái đã bị loại", "banished monsters"),
    ("burn", "🔥", "Đốt máu", "Burns", "Bài đốt máu", "burn cards"),
    ("stall", "🛡", "Cầm chân địch", "Holds them off", "Lá cầm chân", "cards that hold them off"),
    ("heal", "💚", "Hồi LP", "Gains LP", "Lá hồi LP", "cards that gain LP"),
    ("spell", "📜", "Bài Phép", "Spell", "Bài Phép", "Spells"),
    ("trap", "🪤", "Bẫy", "Trap", "Bẫy", "Traps"),
]
FODDER = RECRUIT + names("""Sinister Serpent|D.D. Scout Plane|D.D. Survivor|Spirit Reaper|Soul Exchange|Brain Control|Snatch Steal|Enemy Controller|
Kaiser Sea Horse|Marauding Captain|Revival Jam|Pinch Hopper|Zolga|Ultimate Offering|Cobra Jar|Magician of Faith|Winged Kuriboh|Night Assailant|
Regenerating Mummy|Skull Knight #2|Sangan|Gravekeeper's Spy|Morphing Jar|Premature Burial|Call of the Haunted|Kuriboh|Double Coston""")
FLIPPERS = names("""Stealth Bird|Des Lacooda|Swarm of Locusts|Swarm of Scarabs|Golem Sentry|Guardian Sphinx|Moai Interceptor Cannons|Royal Keeper|
Wandering Mummy|Hieracosphinx""")
WILD = names("""Goblin Attack Force|Zombyra the Dark|Giant Orc|Berserk Gorilla|Fusilier Dragon, the Dual-Mode Beast|Spear Dragon|Granadora|
Jirai Gumo|Goblin Elite Attack Force|The Fiend Megacyber|Hino-Kagu-Tsuchi|Yamata Dragon|Enraged Battle Ox|Zolga|Different Dimension Dragon""")
CROWD = names("""Scapegoat|Giant Germ|Nimble Momonga|Marauding Captain|Troop Dragon|Cobra Jar|Pinch Hopper|Ultimate Offering|Dimension Fusion|
Return from the Different Dimension|Ojama Trio|Jam Breeding Machine|Revival Jam""")
GRAVE = RECRUIT + names("""Thunder Dragon|Graceful Charity|Card Destruction|Morphing Jar|Magical Merchant|Cyber Jar|Sinister Serpent|Exiled Force|
Night Assailant|Monster Gate|Reasoning|Don Zaloog|The Creator|Raigeki Break|Phoenix Wing Wind Blast|Lady Ninja Yae""")
SPARE = names("""Thunder Dragon|Sinister Serpent|Night Assailant|Regenerating Mummy|Elephant Statue of Blessing|Elephant Statue of Disaster|
Despair from the Dark|Roc from the Valley of Haze|Twin-Headed Behemoth""")
BANISH = names("""D.D. Warrior Lady|D.D. Assailant|Strike Ninja|Bazoo the Soul-Eater|Kycoo the Ghost Destroyer|Chaos Sorcerer|
Black Luster Soldier - Envoy of the Beginning|Different Dimension Gate|Soul Release|Lady Assailant of Flames|Infernal Flame Emperor|
D.D. Scout Plane|D.D. Survivor|Dark Magician of Chaos""")
HEAL = names("""Solemn Wishes|Nimble Momonga|Hysteric Fairy|Guardian Angel Joan|Zolga|Darklord Marie|Poison of the Old Man|Dian Keto the Cure Master|
Granadora|Draining Shield|Emergency Provisions|Mystik Wok|The Forgiving Maiden|Cestus of Dagla|Kelbek""")

# card -> tags it needs around it (beside the Types and Attributes of WANTS)
NEEDS = {
    "flip": names("Book of Taiyou|Swords of Concealing Light|Book of Moon|Tsukuyomi|Soul Reversal|Hieracosphinx|Desert Sunlight|Scapegoat"),
    "spell": names("Magician of Faith|Magical Marionette|Royal Magical Library|Skilled Dark Magician|Dark Magician of Chaos|Chiron the Mage|"
                   "Spell Reproduction|Apprentice Magician|Breaker the Magical Warrior|Magical Merchant"),
    "trap": names("Mask of Darkness"),
    "heal": names("Fire Princess"),
    "equip": names("Armed Samurai - Ben Kei|Mataza the Zapper|Hayabusa Knight|Maha Vailo|Iron Blacksmith Kotetsu|The Kick Man|Tyrant Dragon"),
    "hitter": names("Big Bang Shot|Fairy Meteor Crush|Axe of Despair|Horn of the Unicorn|Malevolent Nuzzler|Mage Power|Black Pendant|Megamorph|"
                    "Mask of Brutality|Rush Recklessly|Giant Trunade|Cestus of Dagla"),
    "crowd": names("United We Stand|Cannon Soldier|Catapult Turtle|Metamorphosis|Creature Swap|Hysteric Fairy|Mage Power|Shift|Command Knight"),
    "stall": names("Wave-Motion Cannon|Stealth Bird|Bowganian|Solar Flare Dragon|Des Lacooda|Royal Magical Library|Coffin Seller|Lava Golem|"
                   "Dark Room of Nightmare|Destiny Board"),
    "banish": names("Dimension Fusion|Return from the Different Dimension|D.D. Scout Plane|D.D. Survivor"),
    "grave": names("Bazoo the Soul-Eater|Monster Reincarnation|Strike Ninja|Shadow Ghoul|Mudora|The Creator|Behemoth the King of All Animals|"
                   "Chaos Sorcerer|Black Luster Soldier - Envoy of the Beginning|Infernal Flame Emperor|Call of the Haunted|Premature Burial|"
                   "Freed the Matchless General|The Warrior Returning Alive|Book of Life"),
    "spare": names("Tribe-Infecting Virus|Graceful Charity|Monster Reincarnation|The Creator|Raigeki Break|Phoenix Wing Wind Blast|"
                   "Card Destruction|Abyss Soldier|Lightning Vortex"),
    "wild": names("Skill Drain"),
    "big": names("Soul Exchange|Kaiser Sea Horse|Precious Cards from Beyond|Ultimate Offering|Catapult Turtle|Brain Control|D.D. Scout Plane|"
                 "Zolga|Skull Knight #2|Double Coston|Call of the Haunted|Premature Burial|The Creator"),
}
# card -> Types ("r") / Attributes ("a") of monsters it needs, with an ATK cap for the recruiters. cdb bits.
_R = {"warrior": 1, "caster": 2, "fairy": 4, "fiend": 8, "zombie": 0x10, "machine": 0x20, "aqua": 0x40, "pyro": 0x80, "rock": 0x100, "bird": 0x200,
      "plant": 0x400, "insect": 0x800, "thunder": 0x1000, "dragon": 0x2000, "beast": 0x4000, "bw": 0x8000, "dino": 0x10000}
_A = {"earth": 1, "water": 2, "fire": 4, "wind": 8, "light": 16, "dark": 32}


def _r(*keys):
    return [{"r": sum(_R[k] for k in keys)}]


def _a(*keys, cap=None):
    return [{"a": _A[k], **({"cap": cap} if cap else {})} for k in keys]


WANTS = {
    **{n: _r("warrior") for n in names("Command Knight|The Warrior Returning Alive|Freed the Matchless General|Legendary Sword|Marauding Captain|"
                                       "Reinforcement of the Army|Frontier Wiseman|The A. Forces")},
    **{n: _r("dragon") for n in names("Lord of D.|Dragon Treasure|Masked Dragon|Stamping Destruction|Dragon's Rage|The Flute of Summoning Dragon")},
    **{n: _r("insect") for n in names("Laser Cannon Armor|Pinch Hopper|Howling Insect|Insect Queen|Insect Barrier")},
    **{n: _r("machine") for n in names("Limiter Removal|Machine Conversion Factory|Perfect Machine King|Heavy Mech Support Platform")},
    **{n: _r("caster") for n in names("Apprentice Magician|Book of Secret Arts")},
    **{n: _r("fiend") for n in names("Dark Ruler Ha Des|Dark Energy|Skull Knight #2")},
    **{n: _r("zombie") for n in names("Violet Crystal|Pyramid Turtle|Call of the Mummy|Book of Life")},
    **{n: _r("fairy") for n in names("Mudora|Silver Bow and Arrow")},
    "Enraged Battle Ox": _r("beast", "bw", "bird"), "Beast Fangs": _r("beast"), "Behemoth the King of All Animals": _r("beast"),
    "Follow Wind": _r("bird"), "Power of Kaishin": _r("aqua"), "Raise Body Heat": _r("dino"), "Fairy King Truesdale": _r("plant"),
    "Mountain": _r("dragon", "bird", "thunder"), "Wasteland": _r("dino", "zombie", "rock"), "Yami": _r("fiend", "caster"),
    "Forest": _r("insect", "beast", "plant", "bw"), "Sogen": _r("warrior", "bw"),
    "Mystic Tomato": _a("dark", cap=1500), "Giant Rat": _a("earth", cap=1500), "Mother Grizzly": _a("water", cap=1500),
    "Shining Angel": _a("light", cap=1500), "Flying Kamakiri #1": _a("wind", cap=1500), "UFO Turtle": _a("fire", cap=1500),
    "Chaos Sorcerer": _a("light", "dark"), "Black Luster Soldier - Envoy of the Beginning": _a("light", "dark"),
    "Kaiser Sea Horse": _a("light"), "Solar Ray": _a("light"), "Hoshiningen": _a("light"), "Infernal Flame Emperor": _a("fire"),
    "Lady Ninja Yae": _a("wind"), "A Legendary Ocean": _a("water"), "Nightmare Penguin": _a("water"), "Ultimate Baseball Kid": _a("fire"),
    "Strike Ninja": _a("dark"), "Solar Flare Dragon": _r("pyro"),
}

ROLES = [
    # id, icon, vi, en, cards wanted in a deck of 30
    ("kill", "⚔", "Diệt quái", "Removal", 6),
    ("st", "🌪", "Phá Phép/Bẫy", "Spell/Trap removal", 2),
    ("plus", "🃏", "Thêm bài", "Card gain", 4),
    ("threat", "💥", "Quái mạnh", "Strong monsters", 6),
    ("guard", "🛡", "Phòng thủ", "Defense", 0),
    ("burn", "🔥", "Đốt máu", "Burn", 0),
]


def card_synergy(c, is_burn):
    n, t = c["name_en"], c["type"]
    mon = bool(t & TYPE_MONSTER)
    level, atk = c.get("level") or 0, c.get("atk") or 0
    roles, gives, needs = [], [], []
    hitter = mon and level <= 4 and atk >= 1700
    if n in KILL:
        roles.append("kill")
    if n in KILL_ST:
        roles.append("st")
    if n in PLUS:
        roles.append("plus")
    if hitter or mon and level >= 5 and atk >= 2100:
        roles.append("threat")
    if n in GUARD:
        roles.append("guard")
    if is_burn:
        roles.append("burn")
    # a Tribute Summon is needed (Thunder Dragon only goes to the Graveyard)
    big = mon and level >= 5 and n != "Thunder Dragon"
    flags = {
        "fodder": n in FODDER, "big": big, "flip": mon and (bool(t & TYPE_FLIP) or n in FLIPPERS), "equip": bool(t & TYPE_SPELL and t & TYPE_EQUIP),
        "hitter": hitter, "wild": n in WILD, "crowd": n in CROWD, "grave": n in GRAVE, "spare": n in SPARE, "banish": n in BANISH,
        "burn": is_burn, "stall": n in GUARD, "heal": n in HEAL, "spell": bool(t & TYPE_SPELL), "trap": bool(t & TYPE_TRAP),
    }
    gives = [k for k, v in flags.items() if v]
    needs = [{"t": k} for k, who in NEEDS.items() if n in who]
    if big:
        needs.append({"t": "fodder"})
    if is_burn:
        needs.append({"t": "burn"})
    needs += WANTS.get(n, [])
    return {k: v for k, v in (("r", roles), ("g", gives), ("n", needs)) if v}


def swap_pack(pid, ids, by_name, by_id):
    """The cards of a pack after PACK_SWAPS: the new ones take the places of the old ones, the rest goes to the end."""
    out, new = (names(x) for x in PACK_SWAPS[pid])
    keep = [i for i in ids if by_id[i]["name_en"] not in out]
    assert len(keep) == len(ids) - len(out), f"pack {pid}: not all of {out} were in it"
    add = [by_name[n]["id"] for n in new if by_name[n]["id"] not in keep]
    assert len(add) == len(new), f"pack {pid}: one of {new} is already in it"
    cards = keep + add
    # monsters first, as before
    return [i for i in cards if by_id[i]["type"] & TYPE_MONSTER] + [i for i in cards if not by_id[i]["type"] & TYPE_MONSTER]


def build_synergy(packs, templates, traits, by_name, by_id, is_burn, neutral):
    ids = {i for p in packs for i in p["cards"] + p["boss"]} | {i for t in templates for i in t["main"]} | {i for t in traits for i in t["cards"]}
    known = {p["id"]: p["cards"] for p in packs}
    formulas, seen = [], set()
    for a, b, vi, en, bridge, hv, he in FORMULAS:
        assert a in known and b in known and a != b and frozenset((a, b)) not in seen, (a, b)
        seen.add(frozenset((a, b)))
        cards = []
        for n in names(bridge):
            c = by_name[n]
            assert neutral(c) or c["id"] in known[a] + known[b], f"formula {vi}: {n} is not neutral"
            cards.append(c["id"])
            ids.add(c["id"])
        assert len(cards) == 3, vi
        formulas.append({"id": f"{a}+{b}", "packs": [a, b], "name_vi": vi, "name_en": en, "how_vi": hv, "how_en": he, "cards": cards})
    cards = {}
    for i in sorted(ids):
        if i in by_id:
            s = card_synergy(by_id[i], is_burn(by_id[i]))
            if s:
                cards[str(i)] = s
    every = {n for part in (KILL, KILL_ST, PLUS, GUARD, FODDER, CROWD, GRAVE, SPARE, BANISH, HEAL, *NEEDS.values()) for n in part}
    unknown = sorted(n for n in every if n not in by_name)
    if unknown:
        print("pack_synergy: not in the Goat pool:", unknown)
    return {
        "roles": [{"id": i, "icon": ic, "name_vi": v, "name_en": e, "want": w} for i, ic, v, e, w in ROLES],
        "tags": [{"id": i, "icon": ic, "give_vi": gv, "give_en": ge, "need_vi": nv, "need_en": ne} for i, ic, gv, ge, nv, ne in TAGS],
        "formulas": formulas,
        "cards": cards,
    }
