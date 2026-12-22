#ifndef DUEL_FX_H
#define DUEL_FX_H

// Goat Pro: feedback of the duel screen (particles, shake, hit-stop, lunges, landing cards, LP trail).
// Everything here is only visual. Call it with Game::gMutex held, like every other drawing state.

#include <cstdint>
#include <irrlicht.h>

namespace ygo {

class ClientCard;

namespace DuelFx {

enum Level { OFF = 0, LIGHT = 1, FULL = 2 };

// how the effects of one interface look
struct Style {
	irr::u32 mine{ 0xff5cc8ff };    // the human's side
	irr::u32 theirs{ 0xffff6a5a };  // the opponent's side
	irr::u32 accent{ 0xffffd76a };  // summons, victory
	irr::u32 dust{ 0xffc9a873 };    // landing cards
	irr::u32 hit{ 0xffff5a3c };     // battle impact
	irr::u32 heal{ 0xff7ef09a };
	irr::u32 banish{ 0xffb48cff };
	bool additive{ true };          // light adds up on dark mats; ink on light mats does not
	float shake{ 1.0f };
};

void Setup(irr::video::IVideoDriver* driver, int level, const Style& style, const irr::io::path& dir, const irr::io::path& fallbackDir);
int GetLevel();
const Style& GetStyle();
void Clear();                           // a new duel starts, the old cards are gone

// Once per frame. Takes the real time, gives the time the duel's animations may advance (hit-stop, slow motion).
uint32_t BeginFrame(uint32_t realMs);
irr::core::vector3df ShakeOffset();     // world units
irr::core::vector2di ShakePixels(irr::s32 screenHeight);

// events
void Declare(const ClientCard* attacker);
// The attacker jumps at (x, y); returns the frames until it hits, Impact() is due then.
int Lunge(const ClientCard* attacker, float x, float y);
void Impact(float x, float y, int power);        // power 0..2
void Damage(int player, int amount, int startLp, bool lethal);
void Recover(int player);
void PayCost(int player);
void Land(const ClientCard* card, float x, float y, int player, int power); // summoned or set card drops on its zone
void Break(float x, float y, int player);        // destroyed
void Vanish(float x, float y);                   // banished
void Chain(float x, float y, int player, int link);
void Negate(float x, float y);
void Flip(float x, float y, int player);
void Turn(int player);
void Finish(int result);                         // 0 win, 1 lose, 2 draw
void Tap(irr::s32 x, irr::s32 y);                // screen pixels

// card poses: added to the card's own transform while an effect runs
bool Pose(const ClientCard* card, irr::core::vector3df& offset, float& scale, float& roll);

// values read by the HUD
float LpTrail(int player, int lp);               // where the pale part of the LP bar ends
float LpKick(int player);                        // 1 just hit .. 0 at rest
float LpPop();                                   // scale of the damage number
float LpFade();                                  // and its alpha
float ChainPop(int link);
float Press(const void* element, bool down);     // 0 up .. 1 pressed, springs back

// marks: drawn by the next DrawWorld() only, so call them every frame
// a breathing glow around a card or zone that can be picked; chosen: steady and brighter
void MarkPick(float x, float y, float w, float h, irr::u32 color, bool chosen);
// arrows streaming from the attacker to its target, with a reticle on the target
void MarkStrike(float x0, float y0, float x1, float y1, int player);

void DrawWorld();
void DrawOverlay(const irr::core::recti& field);
void DrawRipples(irr::s32 screenHeight);
// rays and a glow behind the card shown in the middle; t: 0..1 of its entrance
void DrawRays(irr::s32 x, irr::s32 y, irr::s32 radius, float t);

// easing, 0..1 in and out
float OutCubic(float t);
float OutBack(float t);

}

}

#endif // DUEL_FX_H
