#ifndef DUEL_QOL_H
#define DUEL_QOL_H

// Goat Pro: comfort features of the duel screen: the pause menu and the settings, duel speed, the log of the last
// turns, the light on cards that can be used, the reminder before a phase is left and the battle forecast.
// Drawn over the engine's widgets in the look of the chosen interface (duel_theme.h), with its own touch handling.

#include <cstdint>
#include <string>
#include <vector>
#include <irrlicht.h>

namespace ygo {

class ClientCard;

namespace DuelQol {

enum Sheet { NONE, PAUSE, SETTINGS, RECAP, REMIND, SIDING }; // SIDING: cards are swapped between the duels of a match

void FitFonts(float factor);                // the window has another size than at the start
void Init();                                // reads ./saves/duel_prefs.json; after DuelTheme::Load
void Open(Sheet sheet);
bool AskToLeave();                          // the X of the window: "surrender now?"; false: no duel to ask about
bool OnEvent(const irr::SEvent& event);     // before the widgets; true: they must not get it
bool AskAlways();                           // the player wants every chance to respond

// client network thread, one duel message (type byte stripped) before it is handled
void OnMessage(uint8_t msg, const uint8_t* buf, uint32_t len);

// The player leaves a phase (BUTTON_BP, BUTTON_M2, BUTTON_EP). True: something is still to do, the reminder asks first.
void Quiet(bool on); // the debug bridge presses buttons without being reminded
bool HoldPhase(int button);
void AttackWith(ClientCard* card);          // this monster's attack was chosen, the target comes next

// drawing, main thread; all of it is skipped outside a Goat Pro duel
void DrawPrimer(const irr::core::recti& r); // what the marks without words mean
void DrawUsable(const ClientCard* card);    // under the card, with the card's world transform set
void DrawHand(int player); // the light under a whole hand, before its cards: it must not lie on the neighbours
void DrawPiles();                           // the same light on deck, Graveyard, banished and Extra Deck
void DrawForecast();                        // over the field, under the widgets
void DrawHud();                             // speed and recap buttons, banner
void DrawSheet();                           // over everything

struct Target {
	std::string name;
	irr::core::vector2di at;
	irr::core::recti box;
};
std::vector<Target> Targets();              // what can be touched now, for the debug bridge

}

}

#endif // DUEL_QOL_H
