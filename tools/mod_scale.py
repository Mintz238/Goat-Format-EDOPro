"""Which modifiers carry a fixed number, and of what kind. In the endless chapters these numbers follow the enemies, as those of the
sigils do (app/src/journey/abyss.ts modScaled): 'atk' ATK/DEF, 'hit' LP the other side loses, 'heal' LP of its owner, 'harm' what
weakens its owner's card, 'share' a % that comes back turn after turn (less there: duels are longer), 'cap' only the most that counts at once. Shares in %, counts and Levels are the same everywhere.
build_journey_data.py writes them into modifiers.json."""

_ATK = """power armor forge intimidate banner kinship command drain veteran comrades enfeeble morale aura sentinel homeland pack
grave_power frost blade_gift hex dread war_drum wasteland riposte plated blood_pact soul_link fx_revive_power phoenix
devour ascend blood_memory veteran_path endure attuned flip_growth tribute_pride master_smith quenched foundation gold_atk
momentum rainbow swarm reborn_deck aging lucky_die hibernate survivor mentor legend dread_lord spirit_gift
glass_blade gambler"""
_HIT = """impact scorch thorns chain_burn fusion_burst last_gasp regal flip_burn ritual_burst spirit_flame host_burn hand_burn siphon
dice_burn watchtower toll_gate thorn_field grave_tax fx_retort overload ember storm"""
_HEAL = "spring brittle backlash mercy toll unstable bleeder herald"
_SHARE = "upkeep chain_renewal tithe"
_SLOW = "weak frail decay tremor lonely hesitant sap rust"

SCALE = {i: k for k, ids in (("atk", _ATK), ("hit", _HIT), ("heal", _HEAL), ("harm", _SLOW), ("share", _SHARE), ("cap", "bloodlust")) for i in ids.split()}
