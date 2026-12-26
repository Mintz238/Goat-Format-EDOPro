#ifndef DUEL_SCENE_H
#define DUEL_SCENE_H

// Goat Pro: the short scenes over the duel field: the cut-in band of sigils and modifiers, summon scenes,
// damage figures, chain and combo counters. duel_fx.h does the particles, the card poses and the shaking.
// Everything here is only visual. Call it with Game::gMutex held; the times are times of the duel's animations.

#include <cstdint>
#include <string>
#include <vector>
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
// look: its tier mark (LookOf), -1 without one
int Activate(uint32_t code, size_t line, bool mine, bool modify, int look, const std::wstring& name, const std::wstring& text);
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
void CoinClear();                      // and what an effect tosses

// Coins and dice of a card, a sigil or a modifier (name: which one), in a box like the one before the duel.
// They fly in real time, like their sounds; how long the result stays follows the speed of the duel.
void AskToss(const std::wstring& name); // the player calls heads or tails: the box waits above the window with the answers
void TossAnswer(int call);              // 1 heads, 0 tails
// results: 1 heads and 0 tails, or the faces of the dice; mine: the human's; call: what this player called, -1 without a call
void TossPieces(bool dice, const std::vector<uint8_t>& results, bool mine, const std::wstring& name, int call);
bool TossBusy();                        // the duel waits
bool TossShown();
bool TossCloses();                      // closes it; false once the field can be seen again

// Rule BREAK: the engine cut a combo that repeated by itself. The word falls on the field, cracks and bursts.
// cause: the effect it was about. Returns the frames the duel waits.
int Break(const std::wstring& cause);

// counters at the side of the field
void ChainLink(int player, int link);  // a link was added
void ChainSolve(int link);             // it resolves now
void ChainEnd();
void Count(int player);                // one more activation in this turn
void NewTurn();

// The lobby puts a mark in front of the text of each sigil and modifier: U+E000 + look. A look is 0..3, common to legendary,
// and 4 more when it is harmful. Its sign is a gem: the more corners, the stronger; a harmful one is red.
constexpr int LookOf(wchar_t mark) { return mark >= 0xE000 && mark <= 0xE007 ? mark - 0xE000 : -1; }
constexpr int TierOf(int look) { return look & 3; }
constexpr bool Harmful(int look) { return look > 3; }
// the looks of the modifiers of a card: the best first, the harmful ones last
const std::vector<uint8_t>& ModifierLooks(uint32_t code);
// their gems under the card (its world transform is already set): upright on the screen however the card lies.
// plates: its numbers or its level stand over the lower edge
// pile: a card count stands on the lower edge; back: the card shows its back; room: how wide a row may get (a card is 0.72), shift: its middle, to the right
void DrawGems(const std::vector<uint8_t>& looks, bool plates, bool pile, bool back, float room, float shift);
bool HasGems(); // the interface has the pictures of all gems
// one gem on the screen, x and y its middle in pixels
void DrawGem(int look, float x, float y, float size, const irr::core::recti* clip = nullptr);

void DrawField(); // under the windows: counters
void DrawTop();   // over them: scenes; call it once per frame, it advances the time

}

}

#endif // DUEL_SCENE_H
