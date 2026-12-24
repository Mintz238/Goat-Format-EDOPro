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
	bool mono{ false };             // black and white pages: attributes keep the page's own colours
};

void Setup(irr::video::IVideoDriver* driver, int level, const Style& style, const irr::io::path& dir, const irr::io::path& fallbackDir);
int GetLevel();
void SetLevel(int level);
// Speed of the duel as the player sees it: 1, 1.5, 2 or 5. x1 plays the animations at PACE of the speed they are written
// for, so every animation and every Game::WaitFrameSignal() of the duel takes 1 / (PACE * factor) times as long.
// Safe to call from any thread.
constexpr float PACE = 0.5f;
void SetSpeed(float factor);
float UiSpeed();                        // the factor alone: for what answers the player's own hand
const Style& GetStyle();
void Clear();                           // a new duel starts, the old cards are gone

// Once per frame. Takes the real time, gives the time the duel's animations may advance (hit-stop, slow motion).
uint32_t BeginFrame(uint32_t realMs);
float RealStep();                       // the real milliseconds of this frame
irr::core::matrix4 Camera(const irr::core::matrix4& steady); // the view with the shake and the zoom of a finishing blow
bool Zoomed();                          // the camera is off its place: labels bound to cards would float
void Shake(float amount);               // 0..1
irr::core::vector2di ShakePixels(irr::s32 screenHeight);

// events
void Declare(const ClientCard* attacker);
// The attacker jumps at (x, y); returns the frames until it hits, Impact() is due then.
int Lunge(const ClientCard* attacker, float x, float y);
void Rush(float x0, float y0, float x1, float y1, int player); // streaks along its way
// power 0..2; attribute: ATTRIBUTE_* of the attacker, 0 unknown; angle: the way it came
void Impact(float x, float y, int power, uint32_t attribute = 0, float angle = 0);
void Damage(int player, int amount, int startLp, bool lethal);
void Recover(int player);
void PayCost(int player);
void Land(const ClientCard* card, float x, float y, int player, int power); // summoned or set card drops on its zone
void Break(float x, float y, int player);        // destroyed
void Vanish(float x, float y);                   // banished
void Chain(float x, float y, int player, int link);
void Resolve(float x, float y, int player, int link); // the link takes effect
void Negate(float x, float y);
void Flip(float x, float y, int player);
void Turn(int player);
void Finish(int result);                         // 0 win, 1 lose, 2 draw
void Tap(irr::s32 x, irr::s32 y);                // screen pixels

// how a card travels (ClientCard::travel); its whole way takes one move
enum Travel : uint8_t { PLAIN, DRAWN, TO_GRAVE, TO_BANISHED, SETTING };
void TravelPose(uint8_t travel, float t, int player, irr::core::vector3df& offset, float& scale, float& roll); // t: 0..1 of the way
void Trail(uint8_t travel, float x, float y, int player); // while it moves, every frame
void Arrive(uint8_t travel, float x, float y, int player);

// card poses: added to the card's own transform while an effect runs
bool Pose(const ClientCard* card, irr::core::vector3df& offset, float& scale, float& roll);

// values read by the HUD
float LpTrail(int player, int lp);               // where the pale part of the LP bar ends
float LpKick(int player);                        // 1 just hit .. 0 at rest
float LpPop();                                   // scale of the damage number
float LpAge();                                   // ms since it appeared; slow motion does not hold it back
float LpFade();                                  // and its alpha
float ChainPop(int link);
float Press(const void* element, bool down);     // 0 up .. 1 pressed, springs back

// marks: drawn by the next DrawWorld() only, so call them every frame
// a breathing glow around a card or zone that can be picked; chosen: steady and brighter
void MarkPick(float x, float y, float w, float h, irr::u32 color, bool chosen);
// arrows streaming from the attacker to its target, with a reticle on the target
void MarkStrike(float x0, float y0, float x1, float y1, int player);

// the light string from one chain link to the next; sparks run back along it, the way the chain resolves
void MarkString(float x0, float y0, float x1, float y1, int player0, int player1);

void DrawWorld();
// Draws triangles with the material that is set, each corner in its own colour. Use it instead of
// drawVertexPrimitiveList for anything tinted or faded by its corners: the phone's driver ignores those colours there.
void DrawMesh(irr::video::IVideoDriver* driver, const irr::video::S3DVertex* v, irr::u32 vertices, const irr::u16* idx, irr::u32 triangles);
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
