#ifndef UTILS_GUI_H
#define UTILS_GUI_H

#include "text_types.h"
#include <memory>

namespace irr {
class IrrlichtDevice;
namespace video {
class IVideoDriver;
}
namespace gui {
class IGUIElement;
class IGUICheckBox;
}
}

namespace ygo {

struct GameConfig;

namespace GUIUtils {

std::shared_ptr<irr::IrrlichtDevice> CreateDevice(GameConfig* configs);
void ChangeCursor(irr::IrrlichtDevice* device, /*irr::gui::ECURSOR_ICON*/ int icon);
bool TakeScreenshot(irr::IrrlichtDevice* device);
void ToggleFullscreen(irr::IrrlichtDevice* device, bool& fullscreen);
void ShowErrorWindow(epro::stringview context, epro::stringview message);
void ToggleSwapInterval(irr::video::IVideoDriver* driver, int interval);
std::string SerializeWindowPosition(irr::IrrlichtDevice* device);
// Goat Pro on Windows: the duel lies inside the lobby's window (desktop/GoatPro.cpp). Nothing happens elsewhere.
bool InHostWindow();
void ShowInHostWindow(irr::IrrlichtDevice* device); // the lobby's page rests from then on
void LeaveHostWindow();                             // the page has to be back before the duel's picture goes
enum class HostWish { NONE, ASK_TO_LEAVE, CLOSE };
HostWish TakeHostWish();                            // the X of the window
void HostAsksItself();                              // the duel has no way to ask at this moment
bool TakeHostFullscreen(bool& fullscreen);          // the window has changed: true once
void TriggerEvent(irr::IrrlichtDevice* device, irr::gui::IGUIElement* target, /*irr::gui::EGUI_EVENT_TYPE*/ int type);
void ClickButton(irr::IrrlichtDevice* device, irr::gui::IGUIElement* btn);
void SetCheckbox(irr::IrrlichtDevice* device, irr::gui::IGUICheckBox* chk, bool state);

}

}

#endif
