#ifndef DUEL_SCENE_H
#define DUEL_SCENE_H

// Goat Pro: the short scenes over the duel field: the cut-in band of sigils and modifiers, summon scenes,
// damage figures, chain and combo counters. duel_fx.h does the particles, the card poses and the shaking.
// Everything here is only visual. Call it with Game::gMutex held; the times are times of the duel's animations.

#include <cstdint>
#include <string>
#include <irrlicht.h>

namespace ygo {

namespace DuelScene {

// What an activation does: its icon, colour and motion. The order is the one of ICONS in tools/make_duel_fx.py.
enum Kind : uint8_t {
	BURN, HEAL, DRAW, DESTROY, ATKUP, ATKDOWN, SHIELD, SUMMON, STEAL, CURSE, GROWTH, GOLD, SPELL, TRAP, FLIP, BANISH, CONTROL, LOCK, RAGE,
	ANY, KIND_COUNT
};
enum SummonHow { NORMAL_SUMMON, SPECIAL_SUMMON, FLIP_SUMMON };

// colours that differ per interface; duel.json, "fx"
struct Look {
	irr::u32 ink[2]{ 0xffffe9a8, 0xffffd8c8 };  // name on the band: the human's, the opponent's
	irr::u32 sub[2]{ 0xfff0e4cc, 0xfff2d0c8 };  // what it does
	irr::u32 edge[2]{ 0xff140c04, 0xff1a0404 }; // around icons
	irr::u32 back{ 0xc4060402 };                // over the field during a summon
	bool paper{ false };                        // ink on white paper instead of light on dark
};

void Setup(irr::video::IVideoDriver* driver, const Look& look, const irr::io::path& dir, const irr::io::path& fallbackDir);
void Reset(); // a new duel starts

// A sigil or modifier fired. Returns the frames the duel should wait: long for the first one, short for those right behind it.
int Activate(uint32_t code, size_t line, bool mine, bool modify, const std::wstring& name, const std::wstring& text);
// A monster arrives. Returns the frames to wait, 0 when this one gets no scene. x, y: its zone.
int Summon(uint32_t code, SummonHow how, int player, float x, float y);
// The next number over the field: which part of the starting LP it is (its size).
void NumberSize(float part, bool lethal);
// false: the pictures are missing, draw it with a font
bool DrawNumber(const std::wstring& text, const irr::core::recti& where, irr::video::SColor color, irr::video::SColor edge, float pop, float alpha);

// The toss before a duel: heads, the human chooses who goes first; tails, the opponent (foe: its name) does.
// Its times are real times: it is as long as its sound at every speed of the duel.
void CoinToss(bool heads, const std::wstring& foe);
bool CoinVerdict(bool first);          // what the opponent chose; false: there is no toss to add it to
bool CoinBusy();                       // still something to see: the duel waits
bool CoinShown();
void CoinEnd();                        // it fades out
void CoinClear();

// counters at the side of the field
void ChainLink(int player, int link);  // a link was added
void ChainSolve(int link);             // it resolves now
void ChainEnd();
void Count(int player);                // one more activation in this turn
void NewTurn();

// number of modifiers of a card, and the row of gems at its lower edge (world transform of the card already set)
int ModifierCount(uint32_t code);
// plate: whose numbers stand over the lower edge (0 the human's, 1 the opponent's, -1 none), plateHeight in pixels
void DrawGems(int count, int plate, float plateHeight);

void DrawField(); // under the windows: counters
void DrawTop();   // over them: scenes; call it once per frame, it advances the time

}

}

#endif // DUEL_SCENE_H
