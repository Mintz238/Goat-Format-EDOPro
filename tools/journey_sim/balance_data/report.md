# Báo cáo cân bằng buff Hành Trình

_Tạo lúc 2026-12-12 03:04 — LP mỗi bên 4000, liều 10 bản bài/buff thẻ, mỗi test chơi gương (cùng bộ bài hai bên), bot giống nhau._

**Cách đọc:** *Δ thắng* = tỉ lệ thắng của bên có buff trừ 50% (hòa tính nửa). *±* là sai số chuẩn: Δ nhỏ hơn 2× sai số thì chưa phân biệt được với nhiễu. *Tương đương* = lượng +ATK trên cùng số bản bài (thẻ) hoặc Fervor (Ấn ký) cho ra cùng Δ — thước đo để so sánh các buff khác loại.

Kiểm chứng (hai bên không buff, 1196 ván): Δ = -0.5% ± 1.4% — nên gần 0. Số ván không ra kết quả sạch: 4. Ván kết thúc do hết lượt/prompt: 12%. Số lượt trung bình: 10.4.

⚠ Lỗi script Lua trong 4 test (có thể là lỗi thật của buff): env:B11:0 (31), env:B11:1 (31), env:B11:2 (31), env:B11:3 (31).

## Thước đo chuẩn

| Buff chuẩn | Δ thắng |
|---|---|
| +100 ATK trên 10 bản bài | +2.9% ± 1.4% |
| +200 ATK trên 10 bản bài | +5.4% ± 1.4% |
| +300 ATK trên 10 bản bài | +9.3% ± 1.4% |
| +500 ATK trên 10 bản bài | +11.6% ± 1.4% |
| +800 ATK trên 10 bản bài | +16.0% ± 1.4% |
| +1200 ATK trên 10 bản bài | +18.7% ± 1.3% |
| +1800 ATK trên 10 bản bài | +17.3% ± 1.4% |
| Ấn ký Fervor +100 ATK mọi quái | +6.1% ± 1.4% |
| Ấn ký Fervor +200 ATK mọi quái | +11.2% ± 1.4% |
| Ấn ký Fervor +300 ATK mọi quái | +15.8% ± 1.4% |
| Ấn ký Fervor +500 ATK mọi quái | +20.3% ± 1.3% |
| Ấn ký Fervor +800 ATK mọi quái | +24.5% ± 1.3% |
| Ấn ký Fervor +1200 ATK mọi quái | +27.5% ± 1.2% |

## Buff thẻ bài

### Buff hạng C

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Tithe (tithe) 200 | continuous | Sát thương | +15.2% | 1.4 | +0.24 | 746 | 6.1 | ⬆ mạnh |
| Fire Formation (host_burn) 300 | spelltrap | Sát thương | +13.2% | 1.4 | +0.20 | 608 | 10.0 | ⬆ mạnh |
| Fire Dice (dice_burn) 100 | spelltrap | Sát thương | +11.8% | 1.4 | +0.19 | 514 | 10.0 | ⬆ mạnh |
| Blessing (blessing) 500 | spelltrap | Hồi LP | +11.7% | 1.4 | +0.24 | 508 | 10.0 | ⬆ mạnh |
| Regroup (host_heal) 300 | spelltrap | Hồi LP | +11.4% | 1.4 | +0.24 | 485 | 10.0 | ⬆ mạnh |
| Watchtower (watchtower) 300 | continuous | Sát thương | +11.0% | 1.4 | +0.17 | 449 | 6.1 | ⬆ mạnh |
| Scorch (scorch) 300 | spelltrap | Sát thương | +9.3% | 1.4 | +0.13 | 299 | 10.0 | ⬆ mạnh |
| Sacred Fire (ritual_burst) 800 | ritual_monster | Sát thương | +8.8% | 1.4 | +0.14 | 288 | 3.0 | ⬆ mạnh |
| Restoration (heal_on_summon) 500 | monster | Hồi LP | +8.8% | 1.4 | +0.15 | 287 | 10.0 | ⬆ mạnh |
| Upkeep (upkeep) 200 | persistent | Hồi LP | +8.3% | 1.4 | +0.26 | 275 | 5.4 | ⬆ mạnh |
| Impact (impact) 300 | monster | Sát thương | +6.9% | 1.4 | +0.08 | 239 | 10.0 | ⬆ mạnh |
| Dusk (dusk) 200 | monster | Sát thương | +6.6% | 1.4 | +0.09 | 231 | 10.0 | ⬆ mạnh |
| Hand Scorch (hand_burn) 100 | spelltrap | Sát thương | +6.6% | 1.4 | +0.11 | 230 | 10.0 | ⬆ mạnh |
| Lingering Spirit (spirit_flame) 500 | spirit_monster | Sát thương | +5.8% | 1.4 | +0.07 | 210 | 3.0 | ⬆ mạnh |
| Lifeline (lifeline) 200 | monster | Hồi LP | +5.7% | 1.4 | +0.10 | 206 | 10.0 | ⬆ mạnh |
| Thorn Field (thorn_field) 300 | continuous | Sát thương | +5.4% | 1.4 | +0.10 | 200 | 6.1 | ⬆ mạnh |
| Last Prayer (last_prayer) 600 | monster | Hồi LP | +5.4% | 1.4 | +0.10 | 198 | 10.0 | ⬆ mạnh |
| Mana Well (mana_well) 300 | persistent | Hồi LP | +5.3% | 1.4 | +0.14 | 195 | 5.4 | ⬆ mạnh |
| Last Gasp (last_gasp) 400 | monster | Sát thương | +4.8% | 1.4 | +0.06 | 177 | 10.0 | ⬆ mạnh |
| Chain Renewal (chain_renewal) 800 | quick | Hồi LP | +4.6% | 1.4 | +0.11 | 167 | 8.4 | ⬆ mạnh |
| Might (power) 300 | monster | ATK | +4.3% | 1.4 | +0.09 | 157 | 10.0 | ⬆ mạnh |
| Giant Slayer (giant_slayer) 800 | monster | ATK | +4.2% | 1.4 | +0.09 | 153 | 10.0 | ⬆ mạnh |
| Intimidate (intimidate) 500 | monster | Giảm ATK địch | +3.7% | 1.4 | +0.07 | 132 | 10.0 | ⬆ mạnh |
| Chain Burn (chain_burn) 500 | quick | Sát thương | +3.6% | 1.4 | +0.07 | 128 | 8.4 | ⬆ mạnh |
| Cornered (desperate) 500 | monster | ATK | +3.4% | 1.4 | +0.05 | 118 | 10.0 |  |
| Fertile Land (fertile_land) 300 | field | Hồi LP | +3.4% | 1.4 | +0.07 | 118 | 3.0 |  |
| Gift of Steel (blade_gift) 300 | spelltrap | ATK | +3.2% | 1.4 | +0.05 | 112 | 10.0 |  |
| Veteran (veteran) 300 | normal_monster | ATK | +3.1% | 1.4 | +0.05 | 107 | 4.6 |  |
| Frostbite (frost) 400 | monster | Giảm ATK địch | +3.1% | 1.4 | +0.07 | 107 | 10.0 |  |
| Hex (hex) 300 | spelltrap | Giảm ATK địch | +3.1% | 1.4 | +0.04 | 107 | 10.0 |  |
| Purity (purity) 400 | normal_monster | ATK | +2.9% | 1.4 | +0.06 | 100 | 4.6 |  |
| Counter Stance (counter_stance) 500 | monster | ATK | +2.8% | 1.4 | +0.07 | 97 | 10.0 |  |
| War Drums (war_drum) 400 | continuous | ATK | +2.6% | 1.4 | +0.06 | 89 | 6.1 |  |
| Flip Inferno (flip_burn) 800 | flip_monster | Sát thương | +2.5% | 1.4 | +0.07 | 84 | 5.1 |  |
| Lone Wolf (lone_wolf) 400 | monster | ATK | +2.0% | 1.4 | +0.05 | 67 | 10.0 |  |
| Aegis (aegis) 300 | continuous | DEF | +1.5% | 1.4 | +0.01 | 50 | 6.1 |  |
| Regal Entrance (regal) 600 | tribute_monster | Sát thương | +1.5% | 1.4 | +0.04 | 50 | 5.1 |  |
| Spoils (spoils) 500 | monster | Hồi LP | +1.4% | 1.4 | +0.04 | 49 | 10.0 | · nhiễu |
| Enfeeble (enfeeble) 500 | spelltrap | Giảm ATK địch | +1.4% | 1.4 | +0.03 | 49 | 10.0 | · nhiễu |
| Lightened (lighten) 1 | monster | Khác | +1.3% | 1.4 | +0.05 | 44 | 9.8 | · nhiễu |
| Grave Strength (grave_power) 50 | monster | ATK | +1.3% | 1.4 | +0.03 | 44 | 10.0 | · nhiễu |
| Flip Renewal (flip_heal) 800 | flip_monster | Hồi LP | +1.2% | 1.4 | +0.07 | 43 | 5.1 | · nhiễu |
| Tactician (hand_power) 100 | monster | ATK | +1.1% | 1.4 | +0.04 | 37 | 10.0 | · nhiễu |
| Stagger (stagger) 1 | spelltrap | DEF | +1.0% | 1.4 | +0.02 | 34 | 10.0 | · nhiễu |
| Pack Hunter (pack) 100 | monster | ATK | +0.9% | 1.4 | +0.03 | 31 | 10.0 | · nhiễu |
| Momentum (dominance) 300 | monster | ATK | +0.8% | 1.4 | +0.03 | 29 | 10.0 | · nhiễu |
| Zeal (zeal) 300 | monster | Hồi LP | +0.8% | 1.4 | +0.04 | 29 | 10.0 | · nhiễu |
| Fusion Burst (fusion_burst) 500 | fusion_monster | Sát thương | +0.8% | 1.4 | +0.00 | 27 | 7.0 | · nhiễu |
| Flame Charge (flame_charge) 200 | monster | Sát thương | +0.8% | 1.4 | +0.01 | 27 | 10.0 | · nhiễu |
| Veteran Blade (battle_hardened) 300 | monster | ATK | +0.7% | 1.4 | +0.03 | 26 | 10.0 | · nhiễu |
| Passing the Torch (torch) 300 | monster | ATK | +0.7% | 1.4 | +0.03 | 26 | 10.0 | · nhiễu |
| Piercing (pierce) 1 | monster | Năng lực tấn công | +0.7% | 1.4 | +0.03 | 23 | 10.0 | · nhiễu |
| Venom (venom) 500 | monster | Giảm ATK địch | +0.6% | 1.4 | +0.02 | 20 | 10.0 | · nhiễu |
| Fusion Renewal (fusion_heal) 1000 | fusion_monster | Hồi LP | +0.6% | 1.4 | +0.01 | 20 | 7.0 | · nhiễu |
| Bounty (bounty) 300 | monster | Sát thương | +0.4% | 1.4 | +0.01 | 14 | 10.0 | · nhiễu |
| Chain Enfeeble (chain_enfeeble) 500 | quick | Giảm ATK địch | +0.3% | 1.4 | +0.01 | 11 | 8.4 | · nhiễu |
| Vampiric (vampire) 500 | monster | Hồi LP | +0.2% | 1.4 | +0.04 | 9 | 10.0 | · nhiễu |
| War Trophy (war_trophy) 500 | equip | Sát thương | +0.2% | 1.4 | +0.02 | 7 | 5.0 | · nhiễu |
| Rampage (rampage) 300 | monster | ATK | +0.1% | 1.4 | +0.02 | 3 | 10.0 | · nhiễu |
| Rally (rally) 300 | spelltrap | ATK | +0.0% | 1.4 | +0.00 | 1 | 10.0 | · nhiễu |
| Fortify (fortify) 500 | spelltrap | DEF | +0.0% | 1.4 | +0.01 | 1 | 10.0 | · nhiễu |
| Void (void) 2 | spelltrap | Phá hoại/Gây rối | -0.1% | 1.4 | +0.00 | 0 | 10.0 | · nhiễu |
| Thorns (thorns) 300 | monster | Sát thương | -0.2% | 1.4 | +0.01 | 0 | 10.0 | · nhiễu |
| Erosion (erosion) 1 | spelltrap | Phá hoại/Gây rối | -0.3% | 1.4 | -0.00 | 0 | 10.0 | · nhiễu |
| Bulwark (bulwark) 400 | monster | DEF | -0.4% | 1.4 | +0.01 | 0 | 10.0 | · nhiễu |
| Exile (exile) 1 | spelltrap | Phá hoại/Gây rối | -0.5% | 1.4 | -0.01 | 0 | 10.0 | · nhiễu |
| Gnawing (gnaw) 2 | monster | Sát thương | -0.6% | 1.4 | +0.00 | 0 | 10.0 | · nhiễu |
| Thick Hide (armor) 300 | monster | DEF | -0.7% | 1.4 | +0.01 | 0 | 10.0 | · nhiễu |
| Prey Hunter (hunter) 500 | monster | ATK | -0.8% | 1.4 | +0.00 | 0 | 10.0 | ⬇ yếu |
| Thick Hide (armor) 500 | monster | DEF | -0.8% | 1.4 | -0.00 | 0 | 10.0 | ⬇ yếu |
| Tempered (tempered) 300 | monster | DEF | -0.8% | 1.4 | +0.00 | 0 | 10.0 | ⬇ yếu |
| Homecoming (homecoming) 500 | monster | Hồi LP | -1.0% | 1.4 | +0.00 | 0 | 10.0 | ⬇ yếu |
| Blood Blade (blood_blade) 500 | equip | Hồi LP | -1.0% | 1.4 | -0.01 | 0 | 5.0 | ⬇ yếu |
| Guard Plate (guard_plate) 300 | equip | DEF | -1.5% | 1.4 | -0.04 | 0 | 5.0 | ⬇ yếu |
| Forged (forge) 300 | equip | ATK | -2.0% | 1.4 | -0.05 | 0 | 5.0 | ⬇ yếu |
| Reclaim (reclaim) 2 | spelltrap | Phá hoại/Gây rối | -2.3% | 1.4 | -0.04 | 0 | 10.0 | ⬇ yếu |

### Buff hạng B

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Fire Dice (dice_burn) 200 | spelltrap | Sát thương | +24.2% | 1.3 | +0.40 | >1800 | 10.0 | ⬆ mạnh |
| Blessing (blessing) 1000 | spelltrap | Hồi LP | +19.0% | 1.3 | +0.48 | >1800 | 10.0 | ⬆ mạnh |
| Tithe (tithe) 400 | continuous | Sát thương | +19.0% | 1.3 | +0.32 | >1800 | 6.1 | ⬆ mạnh |
| Regroup (host_heal) 600 | spelltrap | Hồi LP | +17.7% | 1.3 | +0.52 | 1052 | 10.0 | ⬆ mạnh |
| Fire Formation (host_burn) 500 | spelltrap | Sát thương | +17.2% | 1.4 | +0.29 | 985 | 10.0 | ⬆ mạnh |
| Scorch (scorch) 600 | spelltrap | Sát thương | +16.6% | 1.4 | +0.25 | 892 | 10.0 | ⬆ mạnh |
| Sacred Fire (ritual_burst) 1500 | ritual_monster | Sát thương | +15.7% | 1.4 | +0.26 | 783 | 3.0 | ⬆ mạnh |
| Siphon (siphon) 300 | spelltrap | Sát thương | +15.1% | 1.4 | +0.27 | 738 | 10.0 | ⬆ mạnh |
| Watchtower (watchtower) 600 | continuous | Sát thương | +15.0% | 1.4 | +0.27 | 735 | 6.1 | ⬆ mạnh |
| Restoration (heal_on_summon) 1000 | monster | Hồi LP | +13.7% | 1.4 | +0.31 | 642 | 10.0 | ⬆ mạnh |
| Hand Scorch (hand_burn) 200 | spelltrap | Sát thương | +12.8% | 1.4 | +0.22 | 585 | 10.0 | ⬆ mạnh |
| Impact (impact) 600 | monster | Sát thương | +12.3% | 1.4 | +0.17 | 545 | 10.0 | ⬆ mạnh |
| Upkeep (upkeep) 400 | persistent | Hồi LP | +11.6% | 1.4 | +0.49 | 503 | 5.4 | ⬆ mạnh |
| Dusk (dusk) 400 | monster | Sát thương | +10.2% | 1.4 | +0.14 | 376 | 10.0 | ⬆ mạnh |
| Last Prayer (last_prayer) 1200 | monster | Hồi LP | +10.0% | 1.4 | +0.19 | 365 | 10.0 | ⬆ mạnh |
| Grave Tax (grave_tax) 200 | continuous | Sát thương | +9.5% | 1.4 | +0.13 | 322 | 6.1 | ⬆ mạnh |
| Lingering Spirit (spirit_flame) 1000 | spirit_monster | Sát thương | +9.1% | 1.4 | +0.12 | 295 | 3.0 | ⬆ mạnh |
| Last Gasp (last_gasp) 800 | monster | Sát thương | +8.7% | 1.4 | +0.13 | 284 | 10.0 | ⬆ mạnh |
| Thorn Field (thorn_field) 500 | continuous | Sát thương | +8.2% | 1.4 | +0.14 | 272 | 6.1 | ⬆ mạnh |
| Aura (aura) 300 | continuous | ATK | +8.0% | 1.4 | +0.14 | 268 | 6.1 | ⬆ mạnh |
| Lifeline (lifeline) 400 | monster | Hồi LP | +7.8% | 1.4 | +0.19 | 261 | 10.0 | ⬆ mạnh |
| Mana Well (mana_well) 500 | persistent | Hồi LP | +7.1% | 1.4 | +0.23 | 244 | 5.4 | ⬆ mạnh |
| Chain Renewal (chain_renewal) 1500 | quick | Hồi LP | +7.0% | 1.4 | +0.21 | 242 | 8.4 | ⬆ mạnh |
| Flanking (flank) 1 | monster | Năng lực tấn công | +6.6% | 1.4 | +0.12 | 231 | 10.0 | ⬆ mạnh |
| Chain Burn (chain_burn) 1000 | quick | Sát thương | +6.5% | 1.4 | +0.13 | 229 | 8.4 | ⬆ mạnh |
| Homeland (homeland) 200 | field | ATK | +6.4% | 1.4 | +0.14 | 226 | 3.0 | ⬆ mạnh |
| Wasteland (wasteland) 200 | field | Giảm ATK địch | +6.4% | 1.4 | +0.14 | 225 | 3.0 | ⬆ mạnh |
| Fertile Land (fertile_land) 600 | field | Hồi LP | +6.3% | 1.4 | +0.17 | 224 | 3.0 | ⬆ mạnh |
| Frostbite (frost) 700 | monster | Giảm ATK địch | +6.0% | 1.4 | +0.11 | 216 | 10.0 | ⬆ mạnh |
| Might (power) 500 | monster | ATK | +6.0% | 1.4 | +0.13 | 215 | 10.0 | ⬆ mạnh |
| Intimidate (intimidate) 1000 | monster | Giảm ATK địch | +5.4% | 1.4 | +0.09 | 200 | 10.0 | ⬆ mạnh |
| Flip Inferno (flip_burn) 1500 | flip_monster | Sát thương | +5.4% | 1.4 | +0.13 | 200 | 5.1 | ⬆ mạnh |
| Giant Slayer (giant_slayer) 1200 | monster | ATK | +5.3% | 1.4 | +0.11 | 197 | 10.0 |  |
| Sentinel (sentinel) 200 | continuous | Giảm ATK địch | +5.3% | 1.4 | +0.09 | 195 | 6.1 |  |
| Counter Stance (counter_stance) 800 | monster | ATK | +5.2% | 1.4 | +0.11 | 192 | 10.0 |  |
| Disrupt (disrupt) 1 | spelltrap | Phá hoại/Gây rối | +4.7% | 1.4 | +0.09 | 173 | 10.0 |  |
| Cornered (desperate) 800 | monster | ATK | +4.7% | 1.4 | +0.07 | 170 | 10.0 |  |
| Recruiter (recruit) 1 | normal_monster | Rút/Tìm bài | +4.7% | 1.4 | +0.11 | 170 | 5.1 |  |
| Gift of Steel (blade_gift) 500 | spelltrap | ATK | +4.5% | 1.4 | +0.07 | 162 | 10.0 |  |
| War Drums (war_drum) 700 | continuous | ATK | +3.9% | 1.4 | +0.10 | 140 | 6.1 |  |
| Toll Gate (toll_gate) 500 | continuous | Sát thương | +3.5% | 1.4 | +0.08 | 123 | 6.1 |  |
| Draining Aura (drain) 200 | monster | Giảm ATK địch | +3.4% | 1.4 | +0.06 | 120 | 10.0 |  |
| Grave Strength (grave_power) 100 | monster | ATK | +3.3% | 1.4 | +0.06 | 115 | 10.0 |  |
| Lone Wolf (lone_wolf) 700 | monster | ATK | +3.1% | 1.4 | +0.07 | 108 | 10.0 |  |
| Purity (purity) 700 | normal_monster | ATK | +3.1% | 1.4 | +0.07 | 107 | 4.6 |  |
| Veteran (veteran) 500 | normal_monster | ATK | +3.0% | 1.4 | +0.07 | 105 | 4.6 |  |
| Pack Hunter (pack) 200 | monster | ATK | +3.0% | 1.4 | +0.06 | 105 | 10.0 |  |
| Growth (growth) 200 | monster | ATK | +3.0% | 1.4 | +0.06 | 103 | 10.0 |  |
| Regal Entrance (regal) 1200 | tribute_monster | Sát thương | +3.0% | 1.4 | +0.07 | 103 | 5.1 |  |
| Lightened (lighten) 2 | monster | Khác | +3.0% | 1.4 | +0.08 | 102 | 9.8 |  |
| Tactician (hand_power) 150 | monster | ATK | +3.0% | 1.4 | +0.08 | 102 | 10.0 |  |
| Legacy (legacy) 1 | monster | Rút/Tìm bài | +2.9% | 1.4 | +0.06 | 99 | 9.6 |  |
| Flip Renewal (flip_heal) 1500 | flip_monster | Hồi LP | +2.7% | 1.4 | +0.16 | 93 | 5.1 |  |
| Enfeeble (enfeeble) 1000 | spelltrap | Giảm ATK địch | +2.6% | 1.4 | +0.04 | 90 | 10.0 |  |
| Ambush (ambush) 1000 | monster | Năng lực tấn công | +2.6% | 1.4 | +0.06 | 89 | 10.0 |  |
| Clamp Down (clamp) 1 | spelltrap | Phá hoại/Gây rối | +2.5% | 1.4 | +0.05 | 86 | 10.0 |  |
| Flame Charge (flame_charge) 400 | monster | Sát thương | +2.5% | 1.4 | +0.04 | 84 | 10.0 |  |
| Parting Gift (parting_gift) 1 | persistent | Rút/Tìm bài | +2.4% | 1.4 | +0.06 | 83 | 5.4 |  |
| Hex (hex) 500 | spelltrap | Giảm ATK địch | +2.2% | 1.4 | +0.04 | 76 | 10.0 |  |
| Commander (command) 100 | monster | ATK | +2.1% | 1.4 | +0.05 | 73 | 10.0 |  |
| Aegis (aegis) 500 | continuous | DEF | +2.1% | 1.4 | +0.02 | 71 | 6.1 |  |
| Momentum (dominance) 500 | monster | ATK | +2.0% | 1.4 | +0.06 | 70 | 10.0 |  |
| Zeal (zeal) 600 | monster | Hồi LP | +2.0% | 1.4 | +0.09 | 70 | 10.0 |  |
| Bounty (bounty) 600 | monster | Sát thương | +1.9% | 1.4 | +0.04 | 66 | 10.0 |  |
| War Trophy (war_trophy) 1000 | equip | Sát thương | +1.8% | 1.4 | +0.07 | 61 | 5.0 |  |
| Venom (venom) 1000 | monster | Giảm ATK địch | +1.7% | 1.4 | +0.04 | 57 | 10.0 |  |
| Vanguard (vanguard) 1 | spelltrap | Năng lực tấn công | +1.6% | 1.4 | +0.04 | 56 | 10.0 |  |
| Passing the Torch (torch) 600 | monster | ATK | +1.5% | 1.4 | +0.04 | 51 | 10.0 |  |
| Comrades (comrades) 300 | normal_monster | ATK | +1.5% | 1.4 | +0.02 | 50 | 4.6 |  |
| Spoils (spoils) 1000 | monster | Hồi LP | +1.4% | 1.4 | +0.08 | 49 | 10.0 | · nhiễu |
| Morale (morale) 200 | spelltrap | ATK | +1.2% | 1.4 | +0.02 | 43 | 10.0 | · nhiễu |
| Revelation (revelation) 1 | ritual_monster | Rút/Tìm bài | +1.2% | 1.4 | +0.01 | 41 | 3.0 | · nhiễu |
| Fusion Burst (fusion_burst) 1000 | fusion_monster | Sát thương | +1.2% | 1.4 | +0.01 | 41 | 7.0 | · nhiễu |
| Shield Bearer (shield_bearer) 1 | monster | Sát thương | +1.1% | 1.4 | +0.03 | 37 | 10.0 | · nhiễu |
| Fusion Renewal (fusion_heal) 2000 | fusion_monster | Hồi LP | +1.1% | 1.4 | +0.03 | 37 | 7.0 | · nhiễu |
| Rampage (rampage) 500 | monster | ATK | +1.0% | 1.4 | +0.04 | 33 | 10.0 | · nhiễu |
| In the Shadows (bodyguard) 1 | monster | Bảo vệ | +1.0% | 1.4 | +0.02 | 33 | 10.0 | · nhiễu |
| Dread (dread) 300 | spelltrap | Giảm ATK địch | +1.0% | 1.4 | +0.02 | 33 | 10.0 | · nhiễu |
| Rally (rally) 600 | spelltrap | ATK | +0.9% | 1.4 | +0.02 | 31 | 10.0 | · nhiễu |
| Vampiric (vampire) 1000 | monster | Hồi LP | +0.9% | 1.4 | +0.07 | 31 | 10.0 | · nhiễu |
| Chain Salvage (chain_salvage) 1 | quick | Rút/Tìm bài | +0.9% | 1.4 | +0.02 | 31 | 8.4 | · nhiễu |
| Chain Enfeeble (chain_enfeeble) 1000 | quick | Giảm ATK địch | +0.9% | 1.4 | +0.01 | 30 | 8.4 | · nhiễu |
| Thorns (thorns) 600 | monster | Sát thương | +0.8% | 1.4 | +0.03 | 27 | 10.0 | · nhiễu |
| Fortune (fortune) 1 | spelltrap | Rút/Tìm bài | +0.8% | 1.4 | +0.02 | 27 | 10.0 | · nhiễu |
| Muster (muster) 1 | spelltrap | Rút/Tìm bài | +0.7% | 1.4 | +0.01 | 23 | 10.0 | · nhiễu |
| Veteran Blade (battle_hardened) 500 | monster | ATK | +0.6% | 1.4 | +0.03 | 21 | 10.0 | · nhiễu |
| Banner (banner) 200 | monster | ATK | +0.6% | 1.4 | +0.03 | 20 | 10.0 | · nhiễu |
| Kinship (kinship) 200 | monster | ATK | +0.6% | 1.4 | +0.03 | 20 | 10.0 | · nhiễu |
| Reclaim (reclaim) 4 | spelltrap | Phá hoại/Gây rối | +0.6% | 1.4 | -0.01 | 20 | 10.0 | · nhiễu |
| Coronation (enthrone) 1 | tribute_monster | Rút/Tìm bài | +0.5% | 1.4 | +0.03 | 16 | 5.1 | · nhiễu |
| Comeback (comeback) 1 | spelltrap | Rút/Tìm bài | +0.4% | 1.4 | +0.01 | 13 | 10.0 | · nhiễu |
| Fortify (fortify) 1000 | spelltrap | DEF | +0.2% | 1.4 | +0.01 | 9 | 10.0 | · nhiễu |
| Void (void) 4 | spelltrap | Phá hoại/Gây rối | +0.0% | 1.4 | +0.00 | 1 | 10.0 | · nhiễu |
| Empty Hand (empty_hand) 1 | spelltrap | Rút/Tìm bài | +0.0% | 1.4 | -0.00 | 1 | 10.0 | · nhiễu |
| Retaliation (retaliate) 1 | spelltrap | Rút/Tìm bài | +0.0% | 1.4 | +0.00 | 0 | 10.0 | ⬇ yếu |
| Rallying Cry (rally_cry) 1 | monster | Rút/Tìm bài | -0.0% | 1.4 | +0.02 | 0 | 9.6 | ⬇ yếu |
| Exile (exile) 3 | spelltrap | Phá hoại/Gây rối | -0.1% | 1.4 | -0.00 | 0 | 10.0 | ⬇ yếu |
| Slayer (slayer) 1 | monster | Rút/Tìm bài | -0.2% | 1.4 | +0.00 | 0 | 9.6 | ⬇ yếu |
| Quick Set (ambush_trap) 1 | spelltrap | Khác | -0.2% | 1.4 | +0.00 | 0 | 7.4 | ⬇ yếu |
| Farewell (farewell) 1 | spirit_monster | Rút/Tìm bài | -0.3% | 1.4 | -0.02 | 0 | 3.0 | ⬇ yếu |
| Prey Hunter (hunter) 1000 | monster | ATK | -0.3% | 1.4 | +0.01 | 0 | 10.0 | ⬇ yếu |
| Thick Hide (armor) 800 | monster | DEF | -0.5% | 1.4 | +0.00 | 0 | 10.0 | ⬇ yếu |
| Flip Gale (flip_bounce) 1 | flip_monster | Phá hoại/Gây rối | -0.5% | 1.4 | -0.03 | 0 | 5.1 | ⬇ yếu |
| Bulwark (bulwark) 800 | monster | DEF | -0.5% | 1.4 | +0.00 | 0 | 10.0 | ⬇ yếu |
| Exile's Gift (exile_gift) 1 | monster | Rút/Tìm bài | -0.5% | 1.4 | +0.01 | 0 | 9.6 | ⬇ yếu |
| Gnawing (gnaw) 4 | monster | Sát thương | -0.7% | 1.4 | -0.00 | 0 | 10.0 | ⬇ yếu |
| Erosion (erosion) 3 | spelltrap | Phá hoại/Gây rối | -0.8% | 1.4 | -0.02 | 0 | 10.0 | ⬇ yếu |
| Homecoming (homecoming) 1000 | monster | Hồi LP | -0.9% | 1.4 | +0.01 | 0 | 10.0 | ⬇ yếu |
| Blood Blade (blood_blade) 1000 | equip | Hồi LP | -0.9% | 1.4 | +0.02 | 0 | 5.0 | ⬇ yếu |
| Keen Edge (keen_edge) 1 | equip | Năng lực tấn công | -1.0% | 1.4 | -0.03 | 0 | 5.0 | ⬇ yếu |
| Tempered (tempered) 500 | monster | DEF | -1.0% | 1.4 | -0.00 | 0 | 10.0 | ⬇ yếu |
| Testament (testament) 1 | monster | Rút/Tìm bài | -1.1% | 1.4 | -0.00 | 0 | 9.6 | ⬇ yếu |
| Offering (offering) 1 | monster | Rút/Tìm bài | -1.2% | 1.4 | -0.00 | 0 | 9.6 | ⬇ yếu |
| Guard Plate (guard_plate) 500 | equip | DEF | -1.6% | 1.4 | -0.05 | 0 | 5.0 | ⬇ yếu |
| Wind Wings (wind_wings) 1500 | equip | Năng lực tấn công | -1.8% | 1.4 | -0.05 | 0 | 5.0 | ⬇ yếu |
| Forged (forge) 500 | equip | ATK | -1.8% | 1.4 | -0.04 | 0 | 5.0 | ⬇ yếu |
| Hidden Ward (veiled) 1 | persistent | Bảo vệ | -1.8% | 1.4 | +0.00 | 0 | 5.4 | ⬇ yếu |
| Flip Memory (flip_salvage) 1 | flip_monster | Rút/Tìm bài | -2.3% | 1.4 | -0.04 | 0 | 5.1 | ⬇ yếu |

### Buff hạng A

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Siphon (siphon) 500 | spelltrap | Sát thương | +21.1% | 1.3 | +0.46 | >1800 | 10.0 | ⬆ mạnh |
| Hand Scorch (hand_burn) 300 | spelltrap | Sát thương | +17.3% | 1.4 | +0.30 | 997 | 10.0 | ⬆ mạnh |
| Impact (impact) 900 | monster | Sát thương | +17.0% | 1.4 | +0.27 | 942 | 10.0 | ⬆ mạnh |
| Restoration (heal_on_summon) 1500 | monster | Hồi LP | +16.5% | 1.4 | +0.47 | 868 | 10.0 | ⬆ mạnh |
| Last Gasp (last_gasp) 1200 | monster | Sát thương | +13.2% | 1.4 | +0.20 | 610 | 10.0 | ⬆ mạnh |
| Grave Tax (grave_tax) 400 | continuous | Sát thương | +12.8% | 1.4 | +0.22 | 585 | 6.1 | ⬆ mạnh |
| Aura (aura) 500 | continuous | ATK | +10.4% | 1.4 | +0.19 | 398 | 6.1 | ⬆ mạnh |
| Homeland (homeland) 400 | field | ATK | +10.0% | 1.4 | +0.22 | 362 | 3.0 | ⬆ mạnh |
| Might (power) 800 | monster | ATK | +10.0% | 1.4 | +0.19 | 358 | 10.0 | ⬆ mạnh |
| Sentinel (sentinel) 400 | continuous | Giảm ATK địch | +8.8% | 1.4 | +0.15 | 288 | 6.1 | ⬆ mạnh |
| Wasteland (wasteland) 300 | field | Giảm ATK địch | +8.3% | 1.4 | +0.18 | 274 | 3.0 | ⬆ mạnh |
| Frostbite (frost) 1000 | monster | Giảm ATK địch | +7.6% | 1.4 | +0.15 | 256 | 10.0 | ⬆ mạnh |
| Giant Slayer (giant_slayer) 1800 | monster | ATK | +7.3% | 1.4 | +0.14 | 248 | 10.0 | ⬆ mạnh |
| Ambush (ambush) 1500 | monster | Năng lực tấn công | +6.4% | 1.4 | +0.11 | 226 | 10.0 | ⬆ mạnh |
| Draining Aura (drain) 400 | monster | Giảm ATK địch | +6.0% | 1.4 | +0.12 | 214 | 10.0 |  |
| Veteran (veteran) 700 | normal_monster | ATK | +5.9% | 1.4 | +0.13 | 212 | 4.6 |  |
| Stalwart (stalwart) 1 | monster | Bảo vệ | +5.8% | 1.4 | +0.11 | 211 | 10.0 |  |
| Gift of Steel (blade_gift) 800 | spelltrap | ATK | +5.6% | 1.4 | +0.11 | 205 | 10.0 |  |
| Avenger (avenger) 1 | monster | Phá hoại/Gây rối | +5.4% | 1.4 | +0.10 | 200 | 10.0 |  |
| Summons (summons_call) 1 | spelltrap | Rút/Tìm bài | +5.1% | 1.4 | +0.08 | 187 | 10.0 |  |
| Toll Gate (toll_gate) 800 | continuous | Sát thương | +5.0% | 1.4 | +0.12 | 182 | 6.1 |  |
| Grave Strength (grave_power) 150 | monster | ATK | +4.7% | 1.4 | +0.09 | 173 | 10.0 |  |
| Cornered (desperate) 1200 | monster | ATK | +4.7% | 1.4 | +0.08 | 172 | 10.0 |  |
| Purity (purity) 1000 | normal_monster | ATK | +4.3% | 1.4 | +0.10 | 157 | 4.6 |  |
| Commander (command) 200 | monster | ATK | +4.3% | 1.4 | +0.09 | 155 | 10.0 |  |
| Pack Hunter (pack) 300 | monster | ATK | +4.2% | 1.4 | +0.09 | 153 | 10.0 |  |
| Tactician (hand_power) 200 | monster | ATK | +4.2% | 1.4 | +0.09 | 152 | 10.0 |  |
| Harass (harass) 1 | spelltrap | Phá hoại/Gây rối | +4.0% | 1.4 | +0.07 | 145 | 10.0 |  |
| Lone Wolf (lone_wolf) 1000 | monster | ATK | +3.7% | 1.4 | +0.09 | 132 | 10.0 |  |
| Stoic (stoic) 1 | normal_monster | Bảo vệ | +3.2% | 1.4 | +0.08 | 110 | 4.6 |  |
| Vengeance (revenge) 1 | monster | Phá hoại/Gây rối | +3.1% | 1.4 | +0.06 | 108 | 10.0 |  |
| Flame Charge (flame_charge) 600 | monster | Sát thương | +3.0% | 1.4 | +0.06 | 105 | 10.0 |  |
| Growth (growth) 300 | monster | ATK | +3.0% | 1.4 | +0.07 | 103 | 10.0 |  |
| Hex (hex) 800 | spelltrap | Giảm ATK địch | +3.0% | 1.4 | +0.06 | 103 | 10.0 |  |
| Soul Call (necro) 1 | spelltrap | Rút/Tìm bài | +3.0% | 1.4 | +0.04 | 103 | 10.0 |  |
| Salvage (salvage) 1 | spelltrap | Rút/Tìm bài | +2.9% | 1.4 | +0.04 | 99 | 10.0 |  |
| Sweep Away (sweep) 1 | spelltrap | Phá hoại/Gây rối | +2.7% | 1.4 | +0.06 | 94 | 10.0 |  |
| Insight (insight) 1 | spelltrap | Rút/Tìm bài | +2.6% | 1.4 | +0.06 | 90 | 10.0 |  |
| Fortune (fortune) 2 | spelltrap | Rút/Tìm bài | +2.6% | 1.4 | +0.06 | 90 | 10.0 |  |
| Bounty (bounty) 900 | monster | Sát thương | +2.6% | 1.4 | +0.05 | 89 | 10.0 |  |
| Legacy (legacy) 2 | monster | Rút/Tìm bài | +2.5% | 1.4 | +0.07 | 84 | 9.6 |  |
| Rampage (rampage) 800 | monster | ATK | +2.1% | 1.4 | +0.06 | 71 | 10.0 |  |
| Chain Break (chain_break) 1 | quick | Phá hoại/Gây rối | +2.1% | 1.4 | +0.03 | 71 | 8.4 |  |
| Descent (descent) 1 | tribute_monster | Phá hoại/Gây rối | +2.0% | 1.4 | +0.05 | 67 | 5.1 |  |
| Momentum (dominance) 800 | monster | ATK | +1.9% | 1.4 | +0.06 | 66 | 10.0 |  |
| Unyielding (unyielding) 1 | monster | Bảo vệ | +1.8% | 1.4 | +0.04 | 61 | 10.0 |  |
| Holy Ward (holy_ward) 1 | ritual_monster | Bảo vệ | +1.7% | 1.4 | +0.02 | 60 | 3.0 |  |
| Revelation (revelation) 2 | ritual_monster | Rút/Tìm bài | +1.7% | 1.4 | +0.02 | 59 | 3.0 |  |
| Empty Hand (empty_hand) 2 | spelltrap | Rút/Tìm bài | +1.7% | 1.4 | +0.02 | 57 | 10.0 |  |
| Comrades (comrades) 500 | normal_monster | ATK | +1.5% | 1.4 | +0.03 | 53 | 4.6 |  |
| Comeback (comeback) 2 | spelltrap | Rút/Tìm bài | +1.5% | 1.4 | +0.03 | 53 | 10.0 |  |
| Kinship (kinship) 400 | monster | ATK | +1.4% | 1.4 | +0.05 | 49 | 10.0 | · nhiễu |
| Chain Harass (chain_harass) 1 | quick | Phá hoại/Gây rối | +1.3% | 1.4 | +0.02 | 46 | 8.4 | · nhiễu |
| Dread (dread) 600 | spelltrap | Giảm ATK địch | +1.2% | 1.4 | +0.04 | 43 | 10.0 | · nhiễu |
| Morale (morale) 400 | spelltrap | ATK | +1.1% | 1.4 | +0.03 | 39 | 10.0 | · nhiễu |
| Muster (muster) 2 | spelltrap | Rút/Tìm bài | +1.1% | 1.4 | +0.03 | 37 | 10.0 | · nhiễu |
| Trapbreaker (trapbreaker) 1 | spelltrap | Phá hoại/Gây rối | +1.1% | 1.4 | +0.03 | 37 | 10.0 | · nhiễu |
| Banner (banner) 400 | monster | ATK | +1.0% | 1.4 | +0.04 | 36 | 10.0 | · nhiễu |
| Fusion Ruin (fusion_ruin) 1 | fusion_monster | Phá hoại/Gây rối | +1.0% | 1.4 | +0.01 | 36 | 7.0 | · nhiễu |
| Shatter (shatter) 1 | monster | Phá hoại/Gây rối | +0.8% | 1.4 | +0.03 | 27 | 10.0 | · nhiễu |
| Retaliation (retaliate) 2 | spelltrap | Rút/Tìm bài | +0.7% | 1.4 | +0.01 | 26 | 10.0 | · nhiễu |
| Coronation (enthrone) 2 | tribute_monster | Rút/Tìm bài | +0.7% | 1.4 | +0.03 | 24 | 5.1 | · nhiễu |
| Scavenger (scavenger) 1 | monster | Rút/Tìm bài | +0.6% | 1.4 | +0.01 | 21 | 10.0 | · nhiễu |
| Recollection (recollect) 1 | spelltrap | Rút/Tìm bài | +0.6% | 1.4 | +0.02 | 20 | 10.0 | · nhiễu |
| Divine Punishment (ritual_ruin) 1 | ritual_monster | Phá hoại/Gây rối | +0.5% | 1.4 | +0.02 | 19 | 3.0 | · nhiễu |
| Fusion Insight (fusion_insight) 1 | fusion_monster | Rút/Tìm bài | +0.4% | 1.4 | -0.00 | 14 | 7.0 | · nhiễu |
| Counter Insight (chain_insight) 1 | quick | Rút/Tìm bài | +0.4% | 1.4 | +0.04 | 14 | 8.0 | · nhiễu |
| Pickpocket (pickpocket) 1 | monster | Sát thương | +0.2% | 1.4 | +0.02 | 6 | 10.0 | ⬇ yếu |
| Library (library) 1 | continuous | Rút/Tìm bài | +0.0% | 1.4 | +0.03 | 1 | 6.1 | ⬇ yếu |
| Veil (veil) 1 | monster | Bảo vệ | -0.3% | 1.4 | +0.02 | 0 | 10.0 | ⬇ yếu |
| Flip Ambush (flip_destroy) 1 | flip_monster | Phá hoại/Gây rối | -0.3% | 1.4 | -0.01 | 0 | 5.1 | ⬇ yếu |
| Sunder (sunder) 1 | monster | Sát thương | -0.4% | 1.4 | +0.01 | 0 | 10.0 | ⬇ yếu |
| Recycle (recycle) 1 | spelltrap | Phá hoại/Gây rối | -0.5% | 1.4 | +0.01 | 0 | 7.9 | ⬇ yếu |
| Slayer (slayer) 2 | monster | Rút/Tìm bài | -0.8% | 1.4 | +0.00 | 0 | 9.6 | ⬇ yếu |
| Sturdy (sturdy) 1 | persistent | Bảo vệ | -1.2% | 1.4 | +0.00 | 0 | 5.4 | ⬇ yếu |
| Double Strike (double_attack) 1 | monster | Năng lực tấn công | -1.2% | 1.4 | -0.00 | 0 | 10.0 | ⬇ yếu |
| Returner (returner) 1 | monster | Phá hoại/Gây rối | -1.2% | 1.4 | -0.00 | 0 | 9.6 | ⬇ yếu |
| Wind Wings (wind_wings) 2200 | equip | Năng lực tấn công | -1.2% | 1.4 | -0.03 | 0 | 5.0 | ⬇ yếu |
| Flip Insight (flip_draw) 1 | flip_monster | Rút/Tìm bài | -1.8% | 1.4 | -0.03 | 0 | 5.1 | ⬇ yếu |
| Charm (charm) 1 | equip | Bảo vệ | -1.9% | 1.4 | -0.04 | 0 | 5.0 | ⬇ yếu |

### Buff hạng S

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Harass (harass) 2 | spelltrap | Phá hoại/Gây rối | +8.0% | 1.4 | +0.15 | 267 | 10.0 | ⬆ mạnh |
| Commander (command) 300 | monster | ATK | +7.0% | 1.4 | +0.13 | 241 | 10.0 | ⬆ mạnh |
| Purge (purge) 1 | spelltrap | Phá hoại/Gây rối | +6.0% | 1.4 | +0.12 | 216 | 10.0 | ⬆ mạnh |
| Insight (insight) 2 | spelltrap | Rút/Tìm bài | +4.9% | 1.4 | +0.11 | 178 | 10.0 | ⬆ mạnh |
| Scout (scout) 1 | monster | Rút/Tìm bài | +1.9% | 1.4 | +0.04 | 64 | 9.6 |  |
| Unyielding (unyielding) 2 | monster | Bảo vệ | +1.0% | 1.4 | +0.03 | 36 | 10.0 | · nhiễu |
| Plunder (plunder) 1 | monster | Sát thương | -0.3% | 1.4 | +0.01 | 0 | 9.6 | · nhiễu |
| Steadfast (steadfast) 1 | spelltrap | Bảo vệ | -0.5% | 1.4 | -0.00 | 0 | 10.0 | · nhiễu |
| Spell Ward (spell_ward) 1 | monster | Bảo vệ | -0.6% | 1.4 | +0.02 | 0 | 10.0 | · nhiễu |
| Harvest (harvest) 1 | equip | Sát thương | -1.1% | 1.4 | -0.02 | 0 | 5.0 | · nhiễu |
| Overrun (overrun) 1 | monster | Năng lực tấn công | -1.2% | 1.4 | -0.00 | 0 | 10.0 | · nhiễu |
| Twin Blades (twin_blades) 1 | equip | Năng lực tấn công | -1.5% | 1.4 | -0.04 | 0 | 5.0 |  |

### Debuff hạng C

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Misplaced Mercy (mercy) 500 | spelltrap | Hồi LP | -11.7% | 1.4 | -0.23 | 0 | 10.0 |  |
| Unstable (unstable) 200 | persistent | Sát thương | -11.7% | 1.4 | -0.18 | 0 | 5.4 |  |
| Herald (herald) 500 | monster | Hồi LP | -9.8% | 1.4 | -0.16 | 0 | 10.0 |  |
| Backlash (backlash) 300 | spelltrap | Sát thương | -9.0% | 1.4 | -0.13 | 0 | 10.0 |  |
| Burdened (heavy) 1 | monster | Khác | -8.3% | 1.4 | -0.17 | 0 | 10.0 |  |
| Toll (toll) 300 | monster | Sát thương | -7.0% | 1.4 | -0.08 | 0 | 10.0 |  |
| Rust (rust) 200 | persistent | Giảm ATK địch | -6.7% | 1.4 | -0.10 | 0 | 5.4 |  |
| Bleeder (bleeder) 200 | monster | Sát thương | -6.4% | 1.4 | -0.09 | 0 | 10.0 |  |
| Sluggish (sluggish) 1 | monster | Khác | -5.3% | 1.4 | -0.08 | 0 | 10.0 |  |
| Timid (timid) 1 | monster | Năng lực tấn công | -4.4% | 1.4 | -0.06 | 0 | 10.0 |  |
| Weakened (weak) 300 | monster | Giảm ATK địch | -4.2% | 1.4 | -0.07 | 0 | 10.0 |  |
| Brittle (brittle) 300 | monster | Sát thương | -4.1% | 1.4 | -0.04 | 0 | 10.0 |  |
| Hesitant (hesitant) 300 | monster | Giảm ATK địch | -4.1% | 1.4 | -0.06 | 0 | 10.0 |  |
| Lonely (lonely) 400 | monster | Giảm ATK địch | -3.4% | 1.4 | -0.06 | 0 | 10.0 |  |
| Frail (frail) 300 | monster | DEF | -3.3% | 1.4 | -0.03 | 0 | 10.0 |  |
| Decay (decay) 200 | monster | Giảm ATK địch | -3.0% | 1.4 | -0.04 | 0 | 10.0 |  |
| Frozen (frozen) 1 | monster | Khác | -1.7% | 1.4 | -0.01 | 0 | 10.0 |  |
| Tremor (tremor) 500 | spelltrap | Giảm ATK địch | -1.5% | 1.4 | -0.03 | 0 | 10.0 |  |
| Sap (sap) 300 | spelltrap | Giảm ATK địch | -1.3% | 1.4 | -0.01 | 0 | 10.0 |  |
| Aid the Enemy (tribute_foe) 500 | spelltrap | Giảm ATK địch | -1.1% | 1.4 | -0.02 | 0 | 10.0 |  |
| Cowardly (cowardly) 1 | monster | Khác | -0.8% | 1.4 | -0.00 | 0 | 10.0 |  |
| Fade Away (fade) 1 | spelltrap | Phá hoại/Gây rối | -0.1% | 1.4 | +0.01 | 0 | 9.6 |  |
| Attrition (attrition) 1 | spelltrap | Phá hoại/Gây rối | +0.8% | 1.4 | +0.01 | 27 | 10.0 |  |

### Debuff hạng B

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Misplaced Mercy (mercy) 1000 | spelltrap | Hồi LP | -18.5% | 1.3 | -0.46 | 0 | 10.0 |  |
| Backlash (backlash) 600 | spelltrap | Sát thương | -16.1% | 1.4 | -0.26 | 0 | 10.0 |  |
| Herald (herald) 1000 | monster | Hồi LP | -16.0% | 1.4 | -0.32 | 0 | 10.0 |  |
| Unstable (unstable) 400 | persistent | Sát thương | -15.1% | 1.4 | -0.27 | 0 | 5.4 |  |
| Toll (toll) 600 | monster | Sát thương | -11.3% | 1.4 | -0.18 | 0 | 10.0 |  |
| Bleeder (bleeder) 400 | monster | Sát thương | -9.6% | 1.4 | -0.14 | 0 | 10.0 |  |
| Rust (rust) 300 | persistent | Giảm ATK địch | -8.0% | 1.4 | -0.13 | 0 | 5.4 |  |
| Glass (glass) 1 | monster | Phá hoại/Gây rối | -7.5% | 1.4 | -0.12 | 0 | 10.0 |  |
| Brittle (brittle) 600 | monster | Sát thương | -6.3% | 1.4 | -0.08 | 0 | 10.0 |  |
| Hesitant (hesitant) 600 | monster | Giảm ATK địch | -5.7% | 1.4 | -0.10 | 0 | 10.0 |  |
| Lonely (lonely) 700 | monster | Giảm ATK địch | -5.2% | 1.4 | -0.09 | 0 | 10.0 |  |
| Fumble (fumble) 1 | spelltrap | Phá hoại/Gây rối | -4.9% | 1.4 | -0.07 | 0 | 10.0 |  |
| Weakened (weak) 600 | monster | Giảm ATK địch | -4.4% | 1.4 | -0.09 | 0 | 10.0 |  |
| Frail (frail) 600 | monster | DEF | -3.4% | 1.4 | -0.04 | 0 | 10.0 |  |
| Leak (leak) 1 | spelltrap | Rút/Tìm bài | -3.1% | 1.4 | -0.05 | 0 | 10.0 |  |
| Sap (sap) 600 | spelltrap | Giảm ATK địch | -2.6% | 1.4 | -0.03 | 0 | 10.0 |  |
| Tremor (tremor) 1000 | spelltrap | Giảm ATK địch | -2.5% | 1.4 | -0.04 | 0 | 10.0 |  |
| Decay (decay) 300 | monster | Giảm ATK địch | -2.5% | 1.4 | -0.03 | 0 | 10.0 |  |
| Turncoat (turncoat) 1 | monster | Rút/Tìm bài | -2.2% | 1.4 | -0.02 | 0 | 10.0 |  |
| Burden (burden) 1 | monster | Phá hoại/Gây rối | -2.2% | 1.4 | -0.03 | 0 | 10.0 |  |
| Reckless (reckless) 1 | monster | Sát thương | -2.0% | 1.4 | -0.02 | 0 | 10.0 |  |
| Attrition (attrition) 2 | spelltrap | Phá hoại/Gây rối | -0.9% | 1.4 | -0.00 | 0 | 10.0 |  |
| Aid the Enemy (tribute_foe) 1000 | spelltrap | Giảm ATK địch | -0.8% | 1.4 | -0.01 | 0 | 10.0 |  |
| Windfall (windfall) 1 | spelltrap | Rút/Tìm bài | -0.7% | 1.4 | -0.01 | 0 | 10.0 |  |

## Ấn ký (môi trường)

### Ấn ký có lợi — bậc Thường

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Wild Heart (B45) 300 | pool | ATK/DEF | +20.4% | 1.3 | +0.36 | 506 | ⬆ mạnh |
| Great Wave (B37) 200 | pool | ATK/DEF | +19.6% | 1.3 | +0.34 | 469 | ⬆ mạnh |
| Legion (B40) 300 | pool | ATK/DEF | +14.3% | 1.4 | +0.26 | 268 | ⬆ mạnh |
| Dragon Pride (B42) 300 | pool | ATK/DEF | +13.6% | 1.4 | +0.27 | 253 | ⬆ mạnh |
| Bedrock (B38) 200 | pool | ATK/DEF | +13.5% | 1.4 | +0.25 | 251 | ⬆ mạnh |
| Ironworks (B44) 300 | pool | ATK/DEF | +13.4% | 1.4 | +0.25 | 248 | ⬆ mạnh |
| Nightfall (B34) 200 | pool | ATK/DEF | +13.1% | 1.4 | +0.20 | 241 | ⬆ mạnh |
| Mausoleum (S17) 200 | signature | Sát thương | +12.0% | 1.4 | +0.15 | 219 | ⬆ mạnh |
| Undead Army (B46) 300 | pool | ATK/DEF | +9.9% | 1.4 | +0.19 | 175 | ⬆ mạnh |
| Gale (B39) 200 | pool | ATK/DEF | +9.1% | 1.4 | +0.18 | 160 | ⬆ mạnh |
| Wellspring (B01) 200 | pool | LP/Sát thương | +8.7% | 1.4 | +0.20 | 152 | ⬆ mạnh |
| Fervor (B05) 200 | pool | ATK/DEF | +8.6% | 1.4 | +0.16 | 150 | ⬆ mạnh |
| Light Infantry (B32) 200 | pool | ATK/DEF | +8.4% | 1.4 | +0.16 | 146 | ⬆ mạnh |
| Labyrinth (S20) 1 | signature | Khác | +8.4% | 1.4 | +0.17 | 145 | ⬆ mạnh |
| Amplify (S11) 30 | signature | Sát thương | +8.0% | 1.4 | +0.16 | 138 | ⬆ mạnh |
| Rescue (B23) 1 | pool | Rút/Tìm bài | +8.0% | 1.4 | +0.14 | 137 | ⬆ mạnh |
| Venom Web (S05) 200 | signature | ATK/DEF | +7.5% | 1.4 | +0.08 | 128 | ⬆ mạnh |
| Shadow Game (S24) 100 | signature | Sát thương | +7.4% | 1.4 | +0.13 | 126 | ⬆ mạnh |
| Embers (B02) 150 | pool | Sát thương | +6.6% | 1.4 | +0.11 | 111 | ⬆ mạnh |
| Black Arts (S19) 100 | signature | Sát thương | +6.5% | 1.4 | +0.11 | 107 | ⬆ mạnh |
| Vengeful Spirits (S15) 100 | signature | Sát thương | +5.5% | 1.4 | +0.09 | 90 |  |
| Radiance (B35) 200 | pool | ATK/DEF | +5.2% | 1.4 | +0.10 | 86 |  |
| Conclave (B41) 300 | pool | ATK/DEF | +5.2% | 1.4 | +0.10 | 86 |  |
| Millennium Eye (S23) 500 | signature | ATK/DEF | +4.7% | 1.4 | +0.07 | 78 |  |
| Unity (B26) 50 | pool | ATK/DEF | +4.6% | 1.4 | +0.09 | 76 |  |
| Logistics (B18) 150 | pool | LP/Sát thương | +4.5% | 1.4 | +0.08 | 74 |  |
| Reinforcements (B13) 2 | pool | Khác | +4.5% | 1.4 | +0.09 | 73 |  |
| Devil's Dice (S12) 300 | signature | Sát thương | +4.5% | 1.4 | +0.06 | 73 |  |
| Lucky Streak (S13) 300 | signature | ATK/DEF | +4.3% | 1.4 | +0.09 | 71 |  |
| Underdog (B27) 300 | pool | ATK/DEF | +4.2% | 1.4 | +0.07 | 69 |  |
| Last Card (B24) 0 | pool | Rút/Tìm bài | +4.0% | 1.4 | +0.06 | 66 |  |
| Vengeance (B10) 200 | pool | Sát thương | +3.9% | 1.4 | +0.06 | 64 |  |
| Netherworld (B43) 300 | pool | ATK/DEF | +3.8% | 1.4 | +0.08 | 62 |  |
| Sanctuary (S18) 10 | signature | Sát thương | +3.8% | 1.4 | +0.06 | 62 |  |
| Wildfire (B36) 200 | pool | ATK/DEF | +3.3% | 1.4 | +0.07 | 55 |  |
| Vitality (B14) 500 | pool | LP/Sát thương | +3.2% | 1.4 | +0.08 | 53 |  |
| Hymn (S01) 300 | signature | LP/Sát thương | +3.0% | 1.4 | +0.12 | 49 |  |
| Checkpoint (B19) 150 | pool | Sát thương | +2.9% | 1.4 | +0.06 | 48 |  |
| Foresight (B48) 1 | pool | Rút/Tìm bài | +2.8% | 1.4 | +0.05 | 46 |  |
| Scrap (S10) 200 | signature | Sát thương | +2.8% | 1.4 | +0.06 | 46 |  |
| Mirror Ward (B17) 25 | pool | Sát thương | +2.7% | 1.4 | +0.05 | 45 |  |
| Mind Reading (S14) 200 | signature | Sát thương | +2.5% | 1.4 | +0.06 | 40 |  |
| Supplies (B12) 1 | pool | Khác | +2.3% | 1.4 | +0.04 | 38 |  |
| Spell Tax (B30) 100 | pool | Sát thương | +2.3% | 1.4 | +0.04 | 38 |  |
| Dragon Scales (S04) 400 | signature | ATK/DEF | +2.3% | 1.4 | +0.05 | 38 |  |
| Side by Side (S03) 200 | signature | ATK/DEF | +2.3% | 1.4 | +0.05 | 38 |  |
| Heart of the Cards (S22) 1 | signature | LP/Sát thương | +2.3% | 1.4 | +0.03 | 38 |  |
| Charge (B07) 300 | pool | ATK/DEF | +2.2% | 1.4 | +0.04 | 36 |  |
| Spoils of War (B08) 300 | pool | LP/Sát thương | +2.1% | 1.4 | +0.03 | 35 |  |
| Overwhelm (B28) 200 | pool | ATK/DEF | +2.0% | 1.4 | +0.03 | 33 |  |
| Slime (S16) 300 | signature | ATK/DEF | +1.9% | 1.4 | +0.04 | 32 |  |
| Spearhead (B21) 100 | pool | Sát thương | +1.7% | 1.4 | +0.03 | 27 |  |
| Darkness (S08) 500 | signature | ATK/DEF | +1.6% | 1.4 | +0.03 | 27 |  |
| Prosperity (B47) 200 | pool | LP/Sát thương | +1.5% | 1.4 | +0.02 | 25 |  |
| Retribution (B16) 20 | pool | Sát thương | +1.3% | 1.4 | +0.04 | 22 | · nhiễu |
| Grave Miasma (S07) 200 | signature | Sát thương | +1.2% | 1.4 | +0.03 | 21 | · nhiễu |
| Dragon's Majesty (S21) 300 | signature | Sát thương | +1.2% | 1.4 | +0.02 | 21 | · nhiễu |
| Aftershock (B09) 300 | pool | Sát thương | +1.2% | 1.4 | +0.01 | 20 | · nhiễu |
| Restless Dead (B25) 30 | pool | ATK/DEF | +1.2% | 1.4 | +0.02 | 19 | · nhiễu |
| Lifesteal (B11) 25 | pool | Sát thương | +1.0% | 1.4 | +0.06 | 16 | · nhiễu |
| Barrier (B31) 1 | pool | Khác | +1.0% | 1.4 | +0.01 | 16 | · nhiễu |
| Opening Guard (B22) 2 | pool | Sát thương | +0.9% | 1.4 | +0.01 | 14 | · nhiễu |
| Stampede (S02) 200 | signature | Sát thương | +0.7% | 1.4 | +0.01 | 12 | · nhiễu |
| First Strike (B15) 300 | pool | Sát thương | +0.7% | 1.4 | +0.03 | 12 | · nhiễu |
| Cyclone (S09) 200 | signature | Sát thương | +0.6% | 1.4 | +0.01 | 10 | · nhiễu |
| Chaos (F10) 200 | pool | ATK/DEF | +0.3% | 1.4 | +0.01 | 5 | · nhiễu |
| War Plate (B03) 10 | pool | Sát thương | +0.2% | 1.4 | -0.00 | 3 | ⬇ yếu |
| Spell Screen (B04) 40 | pool | Sát thương | -0.5% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Sealed Gate (F04) 200 | pool | LP/Sát thương | -0.5% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Shared Spring (F07) 200 | pool | LP/Sát thương | -0.7% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Shield Line (B20) 2 | pool | Khác | -0.8% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Blood Moon (F12) 300 | pool | ATK/DEF | -0.8% | 1.4 | -0.01 | 0 | ⬇ yếu |
| Furnace (F01) 30 | pool | Sát thương | -0.8% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Truce (F06) 20 | pool | Sát thương | -1.1% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Titans (B33) 300 | pool | ATK/DEF | -1.2% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Gravity (F03) 300 | pool | ATK/DEF | -1.3% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Quicksand (F08) 300 | pool | ATK/DEF | -1.3% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Thunderstorm (F09) 100 | pool | Sát thương | -1.3% | 1.4 | -0.02 | 0 | ⬇ yếu |
| High Tide (S06) 200 | signature | ATK/DEF | -1.3% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Giant Land (F11) 300 | pool | ATK/DEF | -1.5% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Erosion (B29) 1 | pool | Khác | -1.5% | 1.4 | -0.04 | 0 | ⬇ yếu |
| Rampart (B06) 300 | pool | ATK/DEF | -1.5% | 1.4 | -0.04 | 0 | ⬇ yếu |
| Frenzy (F02) 300 | pool | ATK/DEF | -1.8% | 1.4 | -0.04 | 0 | ⬇ yếu |
| Colosseum (F05) 25 | pool | Sát thương | -2.0% | 1.4 | -0.03 | 0 | ⬇ yếu |

### Ấn ký có lợi — bậc Hiếm

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Great Wave (B37) 300 | pool | ATK/DEF | +23.5% | 1.3 | +0.41 | 731 | ⬆ mạnh |
| Wild Heart (B45) 400 | pool | ATK/DEF | +23.3% | 1.3 | +0.42 | 713 | ⬆ mạnh |
| Bedrock (B38) 300 | pool | ATK/DEF | +19.1% | 1.3 | +0.34 | 448 | ⬆ mạnh |
| Mausoleum (S17) 300 | signature | Sát thương | +17.7% | 1.4 | +0.21 | 383 | ⬆ mạnh |
| Legion (B40) 400 | pool | ATK/DEF | +17.3% | 1.4 | +0.32 | 369 | ⬆ mạnh |
| Dragon Pride (B42) 400 | pool | ATK/DEF | +16.0% | 1.4 | +0.31 | 309 | ⬆ mạnh |
| Nightfall (B34) 300 | pool | ATK/DEF | +15.3% | 1.4 | +0.26 | 290 | ⬆ mạnh |
| Ironworks (B44) 400 | pool | ATK/DEF | +14.9% | 1.4 | +0.29 | 280 | ⬆ mạnh |
| Shadow Game (S24) 200 | signature | Sát thương | +14.4% | 1.4 | +0.21 | 270 | ⬆ mạnh |
| Gale (B39) 300 | pool | ATK/DEF | +13.7% | 1.4 | +0.27 | 255 | ⬆ mạnh |
| Undead Army (B46) 400 | pool | ATK/DEF | +13.4% | 1.4 | +0.26 | 248 | ⬆ mạnh |
| Wellspring (B01) 300 | pool | LP/Sát thương | +12.8% | 1.4 | +0.32 | 236 | ⬆ mạnh |
| Light Infantry (B32) 300 | pool | ATK/DEF | +12.1% | 1.4 | +0.22 | 220 | ⬆ mạnh |
| Fervor (B05) 300 | pool | ATK/DEF | +11.8% | 1.4 | +0.22 | 214 | ⬆ mạnh |
| Amplify (S11) 45 | signature | Sát thương | +11.6% | 1.4 | +0.24 | 209 | ⬆ mạnh |
| Embers (B02) 250 | pool | Sát thương | +11.5% | 1.4 | +0.19 | 206 | ⬆ mạnh |
| Black Arts (S19) 200 | signature | Sát thương | +9.7% | 1.4 | +0.17 | 170 |  |
| Venom Web (S05) 300 | signature | ATK/DEF | +9.5% | 1.4 | +0.12 | 168 |  |
| Unity (B26) 100 | pool | ATK/DEF | +9.2% | 1.4 | +0.17 | 161 |  |
| Vengeful Spirits (S15) 200 | signature | Sát thương | +9.2% | 1.4 | +0.15 | 161 |  |
| Labyrinth (S20) 2 | signature | Khác | +8.4% | 1.4 | +0.17 | 145 |  |
| Radiance (B35) 300 | pool | ATK/DEF | +8.1% | 1.4 | +0.16 | 139 |  |
| Rescue (B23) 1 | pool | Rút/Tìm bài | +8.0% | 1.4 | +0.14 | 137 |  |
| Lucky Streak (S13) 500 | signature | ATK/DEF | +7.5% | 1.4 | +0.16 | 127 |  |
| Vengeance (B10) 300 | pool | Sát thương | +7.4% | 1.4 | +0.10 | 125 |  |
| Checkpoint (B19) 250 | pool | Sát thương | +7.3% | 1.4 | +0.12 | 124 |  |
| Conclave (B41) 400 | pool | ATK/DEF | +7.1% | 1.4 | +0.13 | 120 |  |
| Logistics (B18) 250 | pool | LP/Sát thương | +7.0% | 1.4 | +0.15 | 117 |  |
| Underdog (B27) 500 | pool | ATK/DEF | +6.7% | 1.4 | +0.10 | 111 |  |
| Foresight (B48) 2 | pool | Rút/Tìm bài | +6.7% | 1.4 | +0.13 | 111 |  |
| Devil's Dice (S12) 450 | signature | Sát thương | +6.6% | 1.4 | +0.09 | 110 |  |
| Supplies (B12) 2 | pool | Khác | +6.5% | 1.4 | +0.11 | 108 |  |
| Vitality (B14) 800 | pool | LP/Sát thương | +6.2% | 1.4 | +0.13 | 102 |  |
| Spell Tax (B30) 200 | pool | Sát thương | +5.9% | 1.4 | +0.10 | 97 |  |
| Mirror Ward (B17) 40 | pool | Sát thương | +5.8% | 1.4 | +0.10 | 95 |  |
| Netherworld (B43) 400 | pool | ATK/DEF | +5.5% | 1.4 | +0.11 | 91 |  |
| Reinforcements (B13) 3 | pool | Khác | +5.5% | 1.4 | +0.11 | 90 |  |
| Last Card (B24) 1 | pool | Rút/Tìm bài | +5.0% | 1.4 | +0.10 | 83 |  |
| Millennium Eye (S23) 700 | signature | ATK/DEF | +5.0% | 1.4 | +0.08 | 83 |  |
| Hymn (S01) 500 | signature | LP/Sát thương | +5.0% | 1.4 | +0.19 | 82 |  |
| Heart of the Cards (S22) 2 | signature | LP/Sát thương | +4.8% | 1.4 | +0.07 | 79 |  |
| Scrap (S10) 300 | signature | Sát thương | +4.2% | 1.4 | +0.08 | 70 |  |
| Mind Reading (S14) 300 | signature | Sát thương | +4.0% | 1.4 | +0.08 | 66 |  |
| Sanctuary (S18) 15 | signature | Sát thương | +4.0% | 1.4 | +0.07 | 66 |  |
| Slime (S16) 500 | signature | ATK/DEF | +3.7% | 1.4 | +0.07 | 60 |  |
| Spoils of War (B08) 500 | pool | LP/Sát thương | +3.5% | 1.4 | +0.07 | 57 |  |
| Wildfire (B36) 300 | pool | ATK/DEF | +3.4% | 1.4 | +0.07 | 56 |  |
| Retribution (B16) 30 | pool | Sát thương | +3.3% | 1.4 | +0.07 | 54 |  |
| Side by Side (S03) 300 | signature | ATK/DEF | +3.2% | 1.4 | +0.06 | 52 |  |
| Charge (B07) 400 | pool | ATK/DEF | +3.1% | 1.4 | +0.07 | 51 |  |
| Erosion (B29) 2 | pool | Khác | +3.1% | 1.4 | -0.04 | 51 |  |
| Prosperity (B47) 300 | pool | LP/Sát thương | +3.0% | 1.4 | +0.05 | 50 |  |
| Overwhelm (B28) 300 | pool | ATK/DEF | +3.0% | 1.4 | +0.05 | 49 |  |
| Opening Guard (B22) 3 | pool | Sát thương | +2.8% | 1.4 | +0.04 | 46 |  |
| Dragon Scales (S04) 600 | signature | ATK/DEF | +2.8% | 1.4 | +0.06 | 46 |  |
| Darkness (S08) 700 | signature | ATK/DEF | +2.6% | 1.4 | +0.04 | 43 |  |
| First Strike (B15) 500 | pool | Sát thương | +2.5% | 1.4 | +0.07 | 41 |  |
| Restless Dead (B25) 50 | pool | ATK/DEF | +2.4% | 1.4 | +0.04 | 40 |  |
| Aftershock (B09) 400 | pool | Sát thương | +2.1% | 1.4 | +0.03 | 35 |  |
| Grave Miasma (S07) 300 | signature | Sát thương | +2.0% | 1.4 | +0.04 | 32 |  |
| Spearhead (B21) 200 | pool | Sát thương | +1.9% | 1.4 | +0.03 | 31 |  |
| Dragon's Majesty (S21) 500 | signature | Sát thương | +1.9% | 1.4 | +0.02 | 31 |  |
| Lifesteal (B11) 35 | pool | Sát thương | +1.5% | 1.4 | +0.09 | 25 |  |
| Cyclone (S09) 300 | signature | Sát thương | +1.4% | 1.4 | +0.03 | 23 | ⬇ yếu |
| War Plate (B03) 15 | pool | Sát thương | +1.3% | 1.4 | +0.02 | 22 | ⬇ yếu |
| Barrier (B31) 1 | pool | Khác | +1.0% | 1.4 | +0.01 | 16 | ⬇ yếu |
| Stampede (S02) 300 | signature | Sát thương | +0.7% | 1.4 | +0.01 | 12 | ⬇ yếu |
| Blood Moon (F12) 500 | pool | ATK/DEF | +0.5% | 1.4 | +0.00 | 9 | ⬇ yếu |
| Thunderstorm (F09) 200 | pool | Sát thương | -0.2% | 1.4 | -0.01 | 0 | ⬇ yếu |
| Chaos (F10) 300 | pool | ATK/DEF | -0.3% | 1.4 | +0.01 | 0 | ⬇ yếu |
| Spell Screen (B04) 55 | pool | Sát thương | -0.3% | 1.4 | -0.01 | 0 | ⬇ yếu |
| Shared Spring (F07) 300 | pool | LP/Sát thương | -0.3% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Furnace (F01) 50 | pool | Sát thương | -0.5% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Titans (B33) 500 | pool | ATK/DEF | -0.9% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Sealed Gate (F04) 300 | pool | LP/Sát thương | -1.0% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Shield Line (B20) 3 | pool | Khác | -1.2% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Quicksand (F08) 500 | pool | ATK/DEF | -1.2% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Rampart (B06) 500 | pool | ATK/DEF | -1.3% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Gravity (F03) 500 | pool | ATK/DEF | -1.3% | 1.4 | -0.02 | 0 | ⬇ yếu |
| High Tide (S06) 300 | signature | ATK/DEF | -1.3% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Giant Land (F11) 500 | pool | ATK/DEF | -1.5% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Truce (F06) 30 | pool | Sát thương | -1.7% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Colosseum (F05) 40 | pool | Sát thương | -1.9% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Frenzy (F02) 500 | pool | ATK/DEF | -2.5% | 1.4 | -0.04 | 0 | ⬇ yếu |

### Ấn ký có lợi — bậc Sử thi

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Wild Heart (B45) 600 | pool | ATK/DEF | +25.8% | 1.2 | +0.49 | 975 | ⬆ mạnh |
| Great Wave (B37) 500 | pool | ATK/DEF | +25.0% | 1.3 | +0.49 | 866 | ⬆ mạnh |
| Bedrock (B38) 500 | pool | ATK/DEF | +23.8% | 1.3 | +0.44 | 755 | ⬆ mạnh |
| Mausoleum (S17) 450 | signature | Sát thương | +22.8% | 1.3 | +0.29 | 683 | ⬆ mạnh |
| Legion (B40) 600 | pool | ATK/DEF | +21.0% | 1.3 | +0.41 | 551 | ⬆ mạnh |
| Wellspring (B01) 500 | pool | LP/Sát thương | +19.7% | 1.3 | +0.57 | 472 | ⬆ mạnh |
| Gale (B39) 500 | pool | ATK/DEF | +19.6% | 1.3 | +0.39 | 469 | ⬆ mạnh |
| Shadow Game (S24) 300 | signature | Sát thương | +18.8% | 1.3 | +0.29 | 431 | ⬆ mạnh |
| Embers (B02) 400 | pool | Sát thương | +18.7% | 1.3 | +0.30 | 428 | ⬆ mạnh |
| Nightfall (B34) 500 | pool | ATK/DEF | +18.6% | 1.3 | +0.34 | 426 | ⬆ mạnh |
| Dragon Pride (B42) 600 | pool | ATK/DEF | +17.9% | 1.3 | +0.35 | 394 | ⬆ mạnh |
| Ironworks (B44) 600 | pool | ATK/DEF | +17.0% | 1.4 | +0.36 | 356 | ⬆ mạnh |
| Undead Army (B46) 600 | pool | ATK/DEF | +16.8% | 1.4 | +0.34 | 344 | ⬆ mạnh |
| Fervor (B05) 400 | pool | ATK/DEF | +15.1% | 1.4 | +0.27 | 286 | ⬆ mạnh |
| Amplify (S11) 60 | signature | Sát thương | +14.7% | 1.4 | +0.31 | 277 | ⬆ mạnh |
| Light Infantry (B32) 400 | pool | ATK/DEF | +14.7% | 1.4 | +0.26 | 276 | ⬆ mạnh |
| Black Arts (S19) 300 | signature | Sát thương | +14.2% | 1.4 | +0.23 | 267 |  |
| Venom Web (S05) 500 | signature | ATK/DEF | +12.9% | 1.4 | +0.19 | 237 |  |
| Vengeance (B10) 500 | pool | Sát thương | +12.6% | 1.4 | +0.18 | 232 |  |
| Checkpoint (B19) 350 | pool | Sát thương | +11.4% | 1.4 | +0.19 | 205 |  |
| Rescue (B23) 2 | pool | Rút/Tìm bài | +11.4% | 1.4 | +0.18 | 205 |  |
| Radiance (B35) 500 | pool | ATK/DEF | +11.4% | 1.4 | +0.23 | 205 |  |
| Vengeful Spirits (S15) 250 | signature | Sát thương | +11.0% | 1.4 | +0.19 | 196 |  |
| Unity (B26) 150 | pool | ATK/DEF | +10.9% | 1.4 | +0.21 | 195 |  |
| Lucky Streak (S13) 700 | signature | ATK/DEF | +10.8% | 1.4 | +0.21 | 193 |  |
| Supplies (B12) 3 | pool | Khác | +10.4% | 1.4 | +0.17 | 185 |  |
| Underdog (B27) 700 | pool | ATK/DEF | +10.2% | 1.4 | +0.15 | 181 |  |
| Foresight (B48) 3 | pool | Rút/Tìm bài | +10.2% | 1.4 | +0.18 | 180 |  |
| Logistics (B18) 350 | pool | LP/Sát thương | +9.2% | 1.4 | +0.22 | 161 |  |
| Devil's Dice (S12) 650 | signature | Sát thương | +9.1% | 1.4 | +0.13 | 159 |  |
| Spell Tax (B30) 300 | pool | Sát thương | +9.0% | 1.4 | +0.16 | 157 |  |
| Mirror Ward (B17) 55 | pool | Sát thương | +8.8% | 1.4 | +0.15 | 152 |  |
| Vitality (B14) 1200 | pool | LP/Sát thương | +8.7% | 1.4 | +0.21 | 151 |  |
| Conclave (B41) 600 | pool | ATK/DEF | +8.5% | 1.4 | +0.16 | 148 |  |
| Labyrinth (S20) 2 | signature | Khác | +8.4% | 1.4 | +0.17 | 145 |  |
| Retribution (B16) 45 | pool | Sát thương | +7.4% | 1.4 | +0.12 | 125 |  |
| Last Card (B24) 2 | pool | Rút/Tìm bài | +7.3% | 1.4 | +0.16 | 125 |  |
| Netherworld (B43) 600 | pool | ATK/DEF | +7.2% | 1.4 | +0.14 | 121 |  |
| Hymn (S01) 700 | signature | LP/Sát thương | +6.6% | 1.4 | +0.26 | 110 |  |
| Mind Reading (S14) 450 | signature | Sát thương | +6.4% | 1.4 | +0.13 | 106 |  |
| First Strike (B15) 800 | pool | Sát thương | +6.2% | 1.4 | +0.14 | 103 |  |
| Heart of the Cards (S22) 3 | signature | LP/Sát thương | +5.9% | 1.4 | +0.09 | 97 |  |
| Reinforcements (B13) 5 | pool | Khác | +5.6% | 1.4 | +0.11 | 92 |  |
| Scrap (S10) 450 | signature | Sát thương | +5.6% | 1.4 | +0.11 | 92 |  |
| Charge (B07) 600 | pool | ATK/DEF | +5.6% | 1.4 | +0.11 | 92 |  |
| Spoils of War (B08) 800 | pool | LP/Sát thương | +5.1% | 1.4 | +0.14 | 84 |  |
| Millennium Eye (S23) 1000 | signature | ATK/DEF | +4.9% | 1.4 | +0.08 | 81 |  |
| Prosperity (B47) 450 | pool | LP/Sát thương | +4.8% | 1.4 | +0.09 | 79 |  |
| Opening Guard (B22) 4 | pool | Sát thương | +4.5% | 1.4 | +0.08 | 74 |  |
| Sanctuary (S18) 20 | signature | Sát thương | +4.5% | 1.4 | +0.09 | 74 |  |
| Overwhelm (B28) 500 | pool | ATK/DEF | +4.3% | 1.4 | +0.07 | 71 |  |
| Restless Dead (B25) 80 | pool | ATK/DEF | +4.3% | 1.4 | +0.06 | 71 |  |
| Wildfire (B36) 500 | pool | ATK/DEF | +4.2% | 1.4 | +0.09 | 69 |  |
| Slime (S16) 700 | signature | ATK/DEF | +4.2% | 1.4 | +0.08 | 68 |  |
| Erosion (B29) 3 | pool | Khác | +4.0% | 1.4 | -0.04 | 66 |  |
| Side by Side (S03) 500 | signature | ATK/DEF | +4.0% | 1.4 | +0.08 | 65 |  |
| Dragon Scales (S04) 800 | signature | ATK/DEF | +3.7% | 1.4 | +0.07 | 61 |  |
| Aftershock (B09) 600 | pool | Sát thương | +3.6% | 1.4 | +0.05 | 59 |  |
| Darkness (S08) 1000 | signature | ATK/DEF | +3.2% | 1.4 | +0.05 | 52 |  |
| Cyclone (S09) 450 | signature | Sát thương | +3.0% | 1.4 | +0.06 | 49 |  |
| Grave Miasma (S07) 450 | signature | Sát thương | +2.7% | 1.4 | +0.06 | 44 |  |
| Lifesteal (B11) 50 | pool | Sát thương | +2.5% | 1.4 | +0.15 | 41 |  |
| Shield Line (B20) 4 | pool | Khác | +2.2% | 1.4 | +0.03 | 37 |  |
| Dragon's Majesty (S21) 700 | signature | Sát thương | +2.2% | 1.4 | +0.03 | 36 |  |
| Spearhead (B21) 300 | pool | Sát thương | +2.0% | 1.4 | +0.04 | 34 |  |
| War Plate (B03) 20 | pool | Sát thương | +2.0% | 1.4 | +0.03 | 33 | ⬇ yếu |
| Barrier (B31) 2 | pool | Khác | +1.7% | 1.4 | +0.02 | 28 | ⬇ yếu |
| Shared Spring (F07) 500 | pool | LP/Sát thương | +1.3% | 1.4 | -0.00 | 22 | ⬇ yếu |
| Blood Moon (F12) 700 | pool | ATK/DEF | +1.2% | 1.4 | +0.00 | 20 | ⬇ yếu |
| Stampede (S02) 400 | signature | Sát thương | +0.7% | 1.4 | +0.01 | 12 | ⬇ yếu |
| Chaos (F10) 500 | pool | ATK/DEF | +0.6% | 1.4 | -0.00 | 10 | ⬇ yếu |
| Spell Screen (B04) 70 | pool | Sát thương | -0.0% | 1.4 | -0.01 | 0 | ⬇ yếu |
| Furnace (F01) 75 | pool | Sát thương | -0.2% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Truce (F06) 45 | pool | Sát thương | -0.3% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Thunderstorm (F09) 300 | pool | Sát thương | -0.4% | 1.4 | -0.00 | 0 | ⬇ yếu |
| Titans (B33) 700 | pool | ATK/DEF | -0.8% | 1.4 | -0.01 | 0 | ⬇ yếu |
| Rampart (B06) 700 | pool | ATK/DEF | -1.0% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Gravity (F03) 700 | pool | ATK/DEF | -1.0% | 1.4 | -0.02 | 0 | ⬇ yếu |
| High Tide (S06) 500 | signature | ATK/DEF | -1.2% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Giant Land (F11) 700 | pool | ATK/DEF | -1.3% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Quicksand (F08) 700 | pool | ATK/DEF | -1.3% | 1.4 | -0.04 | 0 | ⬇ yếu |
| Sealed Gate (F04) 450 | pool | LP/Sát thương | -1.4% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Frenzy (F02) 700 | pool | ATK/DEF | -2.0% | 1.4 | -0.04 | 0 | ⬇ yếu |
| Colosseum (F05) 60 | pool | Sát thương | -2.1% | 1.4 | -0.04 | 0 | ⬇ yếu |

### Ấn ký có lợi — bậc Huyền thoại

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Great Wave (B37) 700 | pool | ATK/DEF | +27.3% | 1.2 | +0.57 | 1178 | ⬆ mạnh |
| Mausoleum (S17) 600 | signature | Sát thương | +27.3% | 1.2 | +0.37 | 1178 | ⬆ mạnh |
| Shadow Game (S24) 500 | signature | Sát thương | +27.3% | 1.2 | +0.42 | 1178 | ⬆ mạnh |
| Wellspring (B01) 800 | pool | LP/Sát thương | +27.2% | 1.2 | +0.97 | 1162 | ⬆ mạnh |
| Bedrock (B38) 700 | pool | ATK/DEF | +26.5% | 1.2 | +0.51 | 1063 | ⬆ mạnh |
| Wild Heart (B45) 800 | pool | ATK/DEF | +26.2% | 1.2 | +0.52 | 1036 | ⬆ mạnh |
| Embers (B02) 600 | pool | Sát thương | +25.1% | 1.2 | +0.42 | 888 | ⬆ mạnh |
| Gale (B39) 700 | pool | ATK/DEF | +23.2% | 1.3 | +0.47 | 707 | ⬆ mạnh |
| Legion (B40) 800 | pool | ATK/DEF | +22.2% | 1.3 | +0.45 | 635 | ⬆ mạnh |
| Nightfall (B34) 700 | pool | ATK/DEF | +21.2% | 1.3 | +0.40 | 563 | ⬆ mạnh |
| Dragon Pride (B42) 800 | pool | ATK/DEF | +19.3% | 1.3 | +0.39 | 457 |  |
| Undead Army (B46) 800 | pool | ATK/DEF | +19.2% | 1.3 | +0.41 | 452 |  |
| Black Arts (S19) 450 | signature | Sát thương | +18.7% | 1.3 | +0.33 | 430 |  |
| Vengeance (B10) 800 | pool | Sát thương | +18.5% | 1.3 | +0.30 | 419 |  |
| Ironworks (B44) 800 | pool | ATK/DEF | +17.8% | 1.3 | +0.41 | 391 |  |
| Venom Web (S05) 700 | signature | ATK/DEF | +17.5% | 1.4 | +0.24 | 378 |  |
| Amplify (S11) 80 | signature | Sát thương | +17.2% | 1.4 | +0.39 | 365 |  |
| Fervor (B05) 500 | pool | ATK/DEF | +17.2% | 1.4 | +0.31 | 363 |  |
| Light Infantry (B32) 600 | pool | ATK/DEF | +16.8% | 1.4 | +0.33 | 346 |  |
| Checkpoint (B19) 500 | pool | Sát thương | +16.3% | 1.4 | +0.27 | 322 |  |
| Vengeful Spirits (S15) 350 | signature | Sát thương | +14.5% | 1.4 | +0.24 | 271 |  |
| Vitality (B14) 2000 | pool | LP/Sát thương | +14.1% | 1.4 | +0.38 | 263 |  |
| Spell Tax (B30) 450 | pool | Sát thương | +14.1% | 1.4 | +0.26 | 263 |  |
| Unity (B26) 200 | pool | ATK/DEF | +13.3% | 1.4 | +0.26 | 246 |  |
| Lucky Streak (S13) 1000 | signature | ATK/DEF | +13.0% | 1.4 | +0.26 | 239 |  |
| Radiance (B35) 700 | pool | ATK/DEF | +12.9% | 1.4 | +0.29 | 238 |  |
| Supplies (B12) 4 | pool | Khác | +12.7% | 1.4 | +0.22 | 234 |  |
| Logistics (B18) 500 | pool | LP/Sát thương | +12.3% | 1.4 | +0.33 | 223 |  |
| Devil's Dice (S12) 900 | signature | Sát thương | +12.1% | 1.4 | +0.17 | 221 |  |
| First Strike (B15) 1200 | pool | Sát thương | +11.9% | 1.4 | +0.22 | 215 |  |
| Mirror Ward (B17) 70 | pool | Sát thương | +11.5% | 1.4 | +0.19 | 207 |  |
| Foresight (B48) 5 | pool | Rút/Tìm bài | +11.4% | 1.4 | +0.23 | 205 |  |
| Rescue (B23) 2 | pool | Rút/Tìm bài | +11.4% | 1.4 | +0.18 | 205 |  |
| Conclave (B41) 800 | pool | ATK/DEF | +11.1% | 1.4 | +0.21 | 199 |  |
| Retribution (B16) 60 | pool | Sát thương | +11.0% | 1.4 | +0.18 | 197 |  |
| Underdog (B27) 1000 | pool | ATK/DEF | +10.7% | 1.4 | +0.16 | 190 |  |
| Labyrinth (S20) 3 | signature | Khác | +10.6% | 1.4 | +0.20 | 189 |  |
| Erosion (B29) 5 | pool | Khác | +10.0% | 1.4 | -0.03 | 177 |  |
| Last Card (B24) 3 | pool | Rút/Tìm bài | +9.8% | 1.4 | +0.20 | 173 |  |
| Netherworld (B43) 800 | pool | ATK/DEF | +9.1% | 1.4 | +0.18 | 159 |  |
| Hymn (S01) 1000 | signature | LP/Sát thương | +9.0% | 1.4 | +0.36 | 157 |  |
| Opening Guard (B22) 6 | pool | Sát thương | +8.6% | 1.4 | +0.15 | 149 |  |
| Charge (B07) 800 | pool | ATK/DEF | +8.1% | 1.4 | +0.16 | 140 |  |
| Mind Reading (S14) 600 | signature | Sát thương | +8.1% | 1.4 | +0.17 | 139 |  |
| Scrap (S10) 600 | signature | Sát thương | +7.4% | 1.4 | +0.15 | 126 |  |
| Restless Dead (B25) 120 | pool | ATK/DEF | +6.8% | 1.4 | +0.10 | 113 |  |
| Heart of the Cards (S22) 4 | signature | LP/Sát thương | +6.8% | 1.4 | +0.11 | 113 |  |
| Prosperity (B47) 600 | pool | LP/Sát thương | +6.1% | 1.4 | +0.13 | 101 |  |
| Millennium Eye (S23) 1500 | signature | ATK/DEF | +6.1% | 1.4 | +0.10 | 101 |  |
| Spoils of War (B08) 1200 | pool | LP/Sát thương | +6.1% | 1.4 | +0.22 | 100 |  |
| Sanctuary (S18) 30 | signature | Sát thương | +5.9% | 1.4 | +0.12 | 97 |  |
| Aftershock (B09) 900 | pool | Sát thương | +5.5% | 1.4 | +0.09 | 91 |  |
| Reinforcements (B13) 99 | pool | Khác | +5.3% | 1.4 | +0.10 | 87 |  |
| Overwhelm (B28) 700 | pool | ATK/DEF | +5.3% | 1.4 | +0.09 | 87 |  |
| Slime (S16) 900 | signature | ATK/DEF | +5.0% | 1.4 | +0.09 | 82 |  |
| Wildfire (B36) 700 | pool | ATK/DEF | +4.9% | 1.4 | +0.11 | 80 |  |
| Side by Side (S03) 700 | signature | ATK/DEF | +4.7% | 1.4 | +0.11 | 78 |  |
| Darkness (S08) 1400 | signature | ATK/DEF | +4.2% | 1.4 | +0.07 | 70 |  |
| Dragon Scales (S04) 1100 | signature | ATK/DEF | +4.1% | 1.4 | +0.08 | 67 |  |
| Cyclone (S09) 600 | signature | Sát thương | +4.1% | 1.4 | +0.08 | 67 |  |
| Lifesteal (B11) 70 | pool | Sát thương | +3.3% | 1.4 | +0.22 | 54 |  |
| Grave Miasma (S07) 600 | signature | Sát thương | +3.3% | 1.4 | +0.07 | 54 |  |
| War Plate (B03) 30 | pool | Sát thương | +3.2% | 1.4 | +0.06 | 53 |  |
| Spearhead (B21) 500 | pool | Sát thương | +2.6% | 1.4 | +0.04 | 42 | ⬇ yếu |
| Dragon's Majesty (S21) 900 | signature | Sát thương | +2.6% | 1.4 | +0.04 | 42 | ⬇ yếu |
| Shield Line (B20) 6 | pool | Khác | +2.4% | 1.4 | +0.03 | 39 | ⬇ yếu |
| Barrier (B31) 3 | pool | Khác | +1.7% | 1.4 | +0.02 | 27 | ⬇ yếu |
| Shared Spring (F07) 800 | pool | LP/Sát thương | +1.1% | 1.4 | -0.02 | 18 | ⬇ yếu |
| Chaos (F10) 700 | pool | ATK/DEF | +1.0% | 1.4 | +0.01 | 16 | ⬇ yếu |
| Stampede (S02) 600 | signature | Sát thương | +0.7% | 1.4 | +0.00 | 12 | ⬇ yếu |
| Furnace (F01) 100 | pool | Sát thương | +0.7% | 1.4 | -0.01 | 12 | ⬇ yếu |
| Blood Moon (F12) 1000 | pool | ATK/DEF | +0.3% | 1.4 | +0.01 | 5 | ⬇ yếu |
| Thunderstorm (F09) 400 | pool | Sát thương | +0.2% | 1.4 | -0.00 | 3 | ⬇ yếu |
| Spell Screen (B04) 85 | pool | Sát thương | +0.2% | 1.4 | -0.01 | 3 | ⬇ yếu |
| Rampart (B06) 1000 | pool | ATK/DEF | -0.8% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Titans (B33) 900 | pool | ATK/DEF | -0.8% | 1.4 | -0.01 | 0 | ⬇ yếu |
| Gravity (F03) 1000 | pool | ATK/DEF | -0.9% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Truce (F06) 60 | pool | Sát thương | -1.0% | 1.4 | -0.02 | 0 | ⬇ yếu |
| High Tide (S06) 700 | signature | ATK/DEF | -1.1% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Giant Land (F11) 1000 | pool | ATK/DEF | -1.2% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Quicksand (F08) 1000 | pool | ATK/DEF | -1.3% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Colosseum (F05) 100 | pool | Sát thương | -1.3% | 1.4 | -0.03 | 0 | ⬇ yếu |
| Frenzy (F02) 1000 | pool | ATK/DEF | -1.7% | 1.4 | -0.02 | 0 | ⬇ yếu |
| Sealed Gate (F04) 600 | pool | LP/Sát thương | -1.8% | 1.4 | -0.02 | 0 | ⬇ yếu |

### Ấn ký bất lợi — bậc Thường

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Shaky Hands (H12) 300 | harm | ATK/DEF | -10.7% | 1.4 | -0.19 | 0 |  |
| Dull Blades (H02) 200 | harm | ATK/DEF | -10.6% | 1.4 | -0.18 | 0 |  |
| Enemy Fortune (H14) 200 | harm | LP/Sát thương | -10.1% | 1.4 | -0.26 | 0 |  |
| Fired-up Foe (H17) 200 | harm | ATK/DEF | -9.5% | 1.4 | -0.17 | 0 |  |
| Bleeding (H01) 100 | harm | Sát thương | -6.8% | 1.4 | -0.12 | 0 |  |
| Backfire (H06) 100 | harm | Sát thương | -5.9% | 1.4 | -0.11 | 0 |  |
| Exposed (H18) 200 | harm | Sát thương | -5.2% | 1.4 | -0.10 | 0 |  |
| Exhaustion (H04) 1 | harm | Khác | -5.1% | 1.4 | -0.11 | 0 |  |
| Summoning Fee (H10) 100 | harm | Sát thương | -4.7% | 1.4 | -0.09 | 0 |  |
| Frail Spirit (H16) 20 | harm | Sát thương | -4.0% | 1.4 | -0.09 | 0 |  |
| Mourning (H07) 100 | harm | Sát thương | -3.6% | 1.4 | -0.06 | 0 |  |
| Hesitation (H09) 2 | harm | Khác | -3.5% | 1.4 | -0.07 | 0 |  |
| Blood Debt (H08) 300 | harm | Sát thương | -3.5% | 1.4 | -0.08 | 0 |  |
| Rotten Armor (H03) 15 | harm | Sát thương | -3.2% | 1.4 | -0.07 | 0 |  |
| Drought (H05) 30 | harm | LP/Sát thương | -2.7% | 1.4 | -0.07 | 0 |  |
| Heavy Burden (H15) 300 | harm | ATK/DEF | -1.9% | 1.4 | -0.04 | 0 |  |
| Thin Armor (H11) 200 | harm | ATK/DEF | -1.7% | 1.4 | -0.04 | 0 |  |
| Slipping Away (H13) 1 | harm | Khác | +1.0% | 1.4 | +0.03 | 16 |  |

### Ấn ký bất lợi — bậc Hiếm

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Enemy Fortune (H14) 300 | harm | LP/Sát thương | -14.2% | 1.4 | -0.38 | 0 |  |
| Dull Blades (H02) 300 | harm | ATK/DEF | -14.0% | 1.4 | -0.24 | 0 |  |
| Shaky Hands (H12) 400 | harm | ATK/DEF | -12.9% | 1.4 | -0.23 | 0 |  |
| Bleeding (H01) 200 | harm | Sát thương | -12.7% | 1.4 | -0.21 | 0 |  |
| Fired-up Foe (H17) 300 | harm | ATK/DEF | -11.6% | 1.4 | -0.22 | 0 |  |
| Exhaustion (H04) 2 | harm | Khác | -10.2% | 1.4 | -0.19 | 0 |  |
| Summoning Fee (H10) 200 | harm | Sát thương | -8.3% | 1.4 | -0.15 | 0 |  |
| Backfire (H06) 150 | harm | Sát thương | -7.3% | 1.4 | -0.15 | 0 |  |
| Exposed (H18) 300 | harm | Sát thương | -6.8% | 1.4 | -0.13 | 0 |  |
| Mourning (H07) 200 | harm | Sát thương | -6.6% | 1.4 | -0.10 | 0 |  |
| Frail Spirit (H16) 35 | harm | Sát thương | -6.6% | 1.4 | -0.14 | 0 |  |
| Blood Debt (H08) 500 | harm | Sát thương | -5.6% | 1.4 | -0.12 | 0 |  |
| Hesitation (H09) 3 | harm | Khác | -5.3% | 1.4 | -0.11 | 0 |  |
| Rotten Armor (H03) 25 | harm | Sát thương | -4.6% | 1.4 | -0.09 | 0 |  |
| Drought (H05) 50 | harm | LP/Sát thương | -3.4% | 1.4 | -0.09 | 0 |  |
| Slipping Away (H13) 2 | harm | Khác | -2.8% | 1.4 | +0.05 | 0 |  |
| Heavy Burden (H15) 500 | harm | ATK/DEF | -2.3% | 1.4 | -0.04 | 0 |  |
| Thin Armor (H11) 300 | harm | ATK/DEF | -1.8% | 1.4 | -0.04 | 0 |  |

### Ấn ký bất lợi — bậc Sử thi

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Enemy Fortune (H14) 500 | harm | LP/Sát thương | -20.6% | 1.3 | -0.62 | 0 |  |
| Shaky Hands (H12) 600 | harm | ATK/DEF | -17.5% | 1.4 | -0.31 | 0 |  |
| Dull Blades (H02) 400 | harm | ATK/DEF | -16.0% | 1.4 | -0.29 | 0 |  |
| Bleeding (H01) 300 | harm | Sát thương | -15.9% | 1.4 | -0.28 | 0 |  |
| Fired-up Foe (H17) 400 | harm | ATK/DEF | -15.0% | 1.4 | -0.28 | 0 |  |
| Exhaustion (H04) 3 | harm | Khác | -14.0% | 1.4 | -0.28 | 0 |  |
| Backfire (H06) 250 | harm | Sát thương | -12.7% | 1.4 | -0.24 | 0 |  |
| Summoning Fee (H10) 300 | harm | Sát thương | -11.0% | 1.4 | -0.20 | 0 |  |
| Exposed (H18) 500 | harm | Sát thương | -10.5% | 1.4 | -0.19 | 0 |  |
| Blood Debt (H08) 800 | harm | Sát thương | -8.9% | 1.4 | -0.18 | 0 |  |
| Frail Spirit (H16) 50 | harm | Sát thương | -8.8% | 1.4 | -0.18 | 0 |  |
| Mourning (H07) 300 | harm | Sát thương | -8.0% | 1.4 | -0.13 | 0 |  |
| Hesitation (H09) 4 | harm | Khác | -7.7% | 1.4 | -0.14 | 0 |  |
| Rotten Armor (H03) 35 | harm | Sát thương | -6.2% | 1.4 | -0.13 | 0 |  |
| Slipping Away (H13) 3 | harm | Khác | -6.0% | 1.4 | +0.02 | 0 |  |
| Drought (H05) 70 | harm | LP/Sát thương | -3.9% | 1.4 | -0.11 | 0 |  |
| Heavy Burden (H15) 700 | harm | ATK/DEF | -2.6% | 1.4 | -0.05 | 0 |  |
| Thin Armor (H11) 500 | harm | ATK/DEF | -1.9% | 1.4 | -0.04 | 0 |  |

### Ấn ký bất lợi — bậc Huyền thoại

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Enemy Fortune (H14) 700 | harm | LP/Sát thương | -26.2% | 1.2 | -0.89 | 0 |  |
| Bleeding (H01) 500 | harm | Sát thương | -24.1% | 1.3 | -0.41 | 0 |  |
| Shaky Hands (H12) 800 | harm | ATK/DEF | -21.5% | 1.3 | -0.36 | 0 |  |
| Exhaustion (H04) 4 | harm | Khác | -20.6% | 1.3 | -0.42 | 0 |  |
| Dull Blades (H02) 500 | harm | ATK/DEF | -18.1% | 1.3 | -0.33 | 0 |  |
| Fired-up Foe (H17) 500 | harm | ATK/DEF | -17.5% | 1.4 | -0.32 | 0 |  |
| Backfire (H06) 350 | harm | Sát thương | -17.5% | 1.4 | -0.32 | 0 |  |
| Summoning Fee (H10) 400 | harm | Sát thương | -14.6% | 1.4 | -0.25 | 0 |  |
| Exposed (H18) 700 | harm | Sát thương | -14.1% | 1.4 | -0.26 | 0 |  |
| Blood Debt (H08) 1200 | harm | Sát thương | -13.1% | 1.4 | -0.27 | 0 |  |
| Frail Spirit (H16) 75 | harm | Sát thương | -11.4% | 1.4 | -0.24 | 0 |  |
| Mourning (H07) 450 | harm | Sát thương | -10.6% | 1.4 | -0.17 | 0 |  |
| Hesitation (H09) 5 | harm | Khác | -9.5% | 1.4 | -0.18 | 0 |  |
| Slipping Away (H13) 4 | harm | Khác | -8.3% | 1.4 | +0.03 | 0 |  |
| Rotten Armor (H03) 50 | harm | Sát thương | -7.1% | 1.4 | -0.16 | 0 |  |
| Drought (H05) 90 | harm | LP/Sát thương | -4.8% | 1.4 | -0.13 | 0 |  |
| Heavy Burden (H15) 900 | harm | ATK/DEF | -2.8% | 1.4 | -0.05 | 0 |  |
| Thin Armor (H11) 700 | harm | ATK/DEF | -2.5% | 1.4 | -0.05 | 0 |  |

## Tóm tắt theo loại hiệu ứng

### Buff thẻ bài (mọi bậc)

| Loại hiệu ứng | Số buff | Δ thắng trung vị | Δ trung bình | Δ lớn nhất |
|---|---|---|---|---|
| Sát thương | 58 | +6.2% | +7.3% | +24.2% |
| Hồi LP | 33 | +5.3% | +5.8% | +19.0% |
| Giảm ATK địch | 22 | +3.1% | +3.7% | +8.8% |
| ATK | 67 | +3.0% | +3.1% | +10.4% |
| Khác | 3 | +1.3% | +1.3% | +3.0% |
| Phá hoại/Gây rối | 27 | +0.8% | +1.5% | +8.0% |
| Rút/Tìm bài | 39 | +0.7% | +1.1% | +5.1% |
| Bảo vệ | 12 | +0.4% | +0.7% | +5.8% |
| DEF | 14 | -0.5% | -0.2% | +2.1% |
| Năng lực tấn công | 11 | -1.0% | +0.9% | +6.6% |

### Ấn ký có lợi (mọi bậc)

| Loại hiệu ứng | Số buff | Δ thắng trung vị | Δ trung bình | Δ lớn nhất |
|---|---|---|---|---|
| Rút/Tìm bài | 12 | +8.0% | +8.0% | +11.4% |
| ATK/DEF | 144 | +5.2% | +7.8% | +27.3% |
| LP/Sát thương | 36 | +4.9% | +5.7% | +27.2% |
| Khác | 24 | +4.2% | +4.7% | +12.7% |
| Sát thương | 120 | +3.4% | +5.8% | +27.3% |

- buff thẻ bài: 124/286 mục chưa phân biệt được với nhiễu (z < 1) — với số ván hiện tại hoặc vì chúng thực sự quá yếu. Chạy thêm ván (`run --n` lớn hơn) để chắc chắn.
- Ấn ký có lợi: 85/336 mục chưa phân biệt được với nhiễu (z < 1) — với số ván hiện tại hoặc vì chúng thực sự quá yếu. Chạy thêm ván (`run --n` lớn hơn) để chắc chắn.

- 20 buff thẻ bài mạnh nhất (theo Δ thắng): Sát thương ×16, Hồi LP ×4.
- 20 Ấn ký có lợi mạnh nhất (theo Δ thắng): ATK/DEF ×14, Sát thương ×4, LP/Sát thương ×2.

## Giới hạn của phép đo

- Bot là heuristic đơn giản (xem sim.cpp): triệu hồi/úp bài, dùng phép bẫy, tấn công khi có lợi; không chơi combo. Dùng để so sánh *tương đối* các buff, không để dự đoán tỉ lệ thắng thật.
- Hai bên cùng bộ bài mẫu (từ templates.json + starter) và cùng LP; buff thẻ chỉ gắn lên một số bản bài (liều), buff Ấn ký là một dòng đơn.
- Buff chỉ có ích với bộ bài hợp (hệ/chủng tộc, thẻ liên tục...) được thử trên các bộ bài hợp nhất trong templates; cột *Bản bài* cho biết thực tế gắn được bao nhiêu bản.
- Sai số chuẩn ~ 50/√n % cho mỗi test; Δ dưới 2× sai số là nhiễu. Chạy lại `run` để cộng dồn thêm ván.