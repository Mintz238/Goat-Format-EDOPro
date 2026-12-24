#ifndef GOAT_DEBUG_H
#define GOAT_DEBUG_H

// Goat Pro debug bridge (debug APK only).
// When duel_launch.json has "debug_bridge": true, the duel process listens on
// 127.0.0.1:<debug_bridge_port> (default 17990). Reach it with
//   adb forward tcp:17990 tcp:17990
// and send one command line per connection; every reply is one JSON document.
// tools/goat_debug.py wraps all of this. Commands:
//   ping                      duel/prompt status
//   state                     LP, phase, every visible card (with tap points)
//   ui                        visible GUI elements, card-select dialog, selectable zones
//   log [n]                   last n event lines (also in logcat, tag GoatDebug)
//   card <code>               card data + text from the loaded databases
//   tap <x> <y>               simulated touch at window coordinates
//   button <id|name>          click a visible button (e.g. BUTTON_CMD_SUMMON)
//   check <id|name> <0|1>     set a checkbox
//   listbox <id|name> <i>     select a list box item
//   combo <id|name> <i>       select a combo box item
//   text <id|name> <utf8>     set an edit box text
//   respond <int>             send an integer response to the pending prompt
//   respondhex <hex>          send raw response bytes
//   lua <code>                run Lua inside the duel (helpers in goat_debug.lua);
//                             applied at once during your Main Phase, otherwise at
//                             the engine's next adjust
//   coin heads|tails          plays the toss before a duel again; then "coin first|second" (the opponent chose), "coin end"
//   toss coin|dice <results> [mine|foe] [heads|tails|-] [name]
//                             plays the toss of an effect: "toss coin 101 foe", "toss coin 1 mine tails Time Wizard",
//                             "toss dice 35 mine - Roulette Barrel"; "toss ask <name>": waits for the call
//   shot [n step]             screenshots of the next n frames, every step frames: <debug_dir>/shot_NN.png;
//                             "left" is 0 once they are written
// Duel events and core/Lua messages go to the event log.

#include <cstdint>
#include <string>

class Duel;
namespace irr { namespace video { class IVideoDriver; } }

namespace ygo {
namespace GoatDebug {

void Start(uint16_t port, const std::string& dir);
bool Enabled();
// Main thread, before the frame is presented: the shot command.
void Capture(irr::video::IVideoDriver* driver);
// Main thread, once per frame: answers pending requests, plays queued input.
void Tick();
// Client network thread: one duel message as received (type byte stripped).
void OnMessage(uint8_t msg, const uint8_t* buf, uint32_t len);
// Core log handler (Debug.Message, script errors).
void CoreMessage(const std::string& line);
// Server: after the decks are loaded, before the duel starts.
void SetupDuel(const Duel* pduel);
// Any thread: append a line to the event log.
void Log(const std::string& line);

}
}

#endif // GOAT_DEBUG_H
