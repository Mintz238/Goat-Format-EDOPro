#ifndef DUEL_THEME_H
#define DUEL_THEME_H

// Goat Pro: the look and the layout of the duel screen for one lobby interface.
// Read from skin/<Skin>/duel.json; the classic skin has none and keeps the original drawing code (Active() == false).
// Rectangles in the file are in the engine's 1024x640 design space, like the ones passed to Game::Resize.

#include <vector>
#include <array>
#include <string>
#include <irrlicht.h>
#include "text_types.h"

namespace irr {
namespace gui {
class CGUITTFont;
}
}

namespace ygo {

namespace DuelTheme {

// pictures: 9-slice unless the file gives no slice
#define DUEL_FRAMES(X) \
	X(SIDE, "side") X(CARD, "card") X(TITLE, "title") X(INSET, "inset") X(STAT, "stat") X(PANEL, "panel") X(HEADER, "header") \
	X(BTN, "btn") X(BTN_PRIMARY, "btn_primary") X(BTN_DANGER, "btn_danger") X(BTN_OFF, "btn_off") \
	X(LP_MINE, "lp_mine") X(LP_FOE, "lp_foe") X(LP_MINE_ON, "lp_mine_on") X(LP_FOE_ON, "lp_foe_on") X(TRACK, "track") X(BAR_MINE, "bar_mine") X(BAR_FOE, "bar_foe") \
	X(TURN, "turn") X(PAUSE, "pause") X(PHASE_BG, "phase_bg") \
	X(PHASE, "phase") X(PHASE_ON, "phase_on") X(PHASE_OFF, "phase_off") X(PHASE_FOE, "phase_foe") X(PHASE_FOE_ON, "phase_foe_on") \
	X(RIBBON, "ribbon") X(RIBBON_FOE, "ribbon_foe") X(TOAST, "toast") X(LOGO, "logo") \
	X(SWITCH_ON, "switch_on") X(SWITCH_OFF, "switch_off") X(KNOB, "knob")

#define DUEL_COLORS(X) \
	X(SIDE_BASE, "side_base", 0xff0c0907) X(SIDE_LINE, "side_line", 0xff6b5224) X(BODY, "text", 0xfff5ecd8) X(MUTED, "muted", 0xffd4c4a8) \
	X(TITLE_TEXT, "title_text", 0xfffff2cc) X(HEADER_TEXT, "header_text", 0xffffe68a) X(LINE, "line", 0xffa67e30) \
	X(BTN_TEXT, "btn_text", 0xfff5e8cc) X(PRIMARY_TEXT, "primary_text", 0xff160f04) X(DANGER_TEXT, "danger_text", 0xffffe6e8) \
	X(PHASE_TEXT, "phase_text", 0xfff5e8cc) X(PHASE_ON_TEXT, "phase_on_text", 0xff160f04) X(PHASE_OFF_TEXT, "phase_off_text", 0xffc4b496) \
	X(PHASE_FOE_TEXT, "phase_foe_text", 0xffe8c0c0) X(PHASE_FOE_ON_TEXT, "phase_foe_on_text", 0xffffffff) \
	X(LP_MINE_TEXT, "lp_mine_text", 0xffffffff) X(LP_FOE_TEXT, "lp_foe_text", 0xffffffff) X(NAME_MINE, "name_mine", 0xffffffff) X(NAME_FOE, "name_foe", 0xffffffff) \
	X(SUB_MINE, "sub_mine", 0xffffffff) X(SUB_FOE, "sub_foe", 0xffffffff) X(SELECTED, "selected", 0xff1f8f4e) X(COUNT, "count", 0xffffff00) X(COUNT_EDGE, "count_edge", 0xff000000) \
	X(TRAIL, "trail", 0xfff4e0c0) X(LOW, "low", 0xffff5a46) X(TURN_LABEL, "turn_label", 0xffd6b978) X(TURN_TEXT, "turn_text", 0xffffe680) X(PAUSE_TEXT, "pause_text", 0xffffe278) \
	X(ATK, "atk", 0xffffe47a) X(DEF, "def", 0xffbde4ff) X(STAR, "star", 0xffffe47a) \
	X(SCRIM, "scrim", 0x66000000) X(RIBBON_INK, "ribbon_text", 0xffffea94) X(RIBBON_FOE_INK, "ribbon_foe_text", 0xffffffff) X(SHADOW, "shadow", 0xff000000) \
	X(MINE, "mine", 0xff7ee08a) X(FOE, "foe", 0xffff8a8a) X(TIER_C, "tier_c", 0xffd2e0f0) X(TIER_B, "tier_b", 0xff5cb8ff) X(TIER_A, "tier_a", 0xffd082ff) X(TIER_S, "tier_s", 0xffffe066) \
	X(TINT_SPELL, "tint_spell", 0xff166e5b) X(TINT_TRAP, "tint_trap", 0xff87265c) X(TINT_FUSION, "tint_fusion", 0xff683b87) X(TINT_RITUAL, "tint_ritual", 0xff325b99) \
	X(TINT_EFFECT, "tint_effect", 0xff8f4e22) X(TINT_NORMAL, "tint_normal", 0xff9c7b38) \
	X(DAMAGE, "damage", 0xffff4630) X(RECOVER, "recover", 0xff4be06a) X(COST, "cost", 0xff6aa8ff) X(DAMAGE_EDGE, "damage_edge", 0xffffffff)

#define X(id, ...) id,
enum Frame { DUEL_FRAMES(X) FRAME_COUNT };
enum Color { DUEL_COLORS(X) COLOR_COUNT };
#undef X

enum Fill { FILL_RIGHT, FILL_LEFT, FILL_UP, FILL_DOWN }; // the way a full bar grows

struct Plate {
	irr::core::recti box, bar, value, name, sub;
	Fill fill{ FILL_RIGHT };
};

struct Hud {
	Plate lp[2];                           // 0 the human, 1 the opponent
	irr::core::recti turn, turnLabel, turnValue, pause, speed, recap, banner;
	std::array<irr::core::recti, 6> phase; // DP SP M1 BP M2 EP
	irr::core::recti phaseBox, phaseBg;
	bool phaseCaption{ false };            // the full name under DP, SP, ...
	int cardLayout{ 0 };                   // 0 art between the stats, 1 wide picture, 2 picture on the left
	bool menuColumn{ false };              // the card's command menu is a column instead of a row
	irr::core::vector2di toast{ 312, 286 };
};

bool Load(irr::IrrlichtDevice* device, const epro::path_string& skinDir);
bool Active();
const Hud& Layout();
irr::video::SColor Get(Color id, float alpha = 1.0f);
bool Has(Frame id);
const irr::core::recti& LpBox(int player); // where the LP of a side are touched, classic layout included

// slice: width of the borders in 1024x640 units * dpi_scale
void Draw(Frame id, const irr::core::recti& rect, const irr::core::recti* clip = nullptr, irr::video::SColor tint = 0xffffffff);
// a button that sinks under the finger; returns the rectangle its label goes in
irr::core::recti DrawButton(Frame id, const irr::core::recti& rect, const void* element, bool down);

// text helpers of the HUD
std::wstring Ellipsis(irr::gui::CGUITTFont* font, const std::wstring& text, int width);
std::vector<std::wstring> Wrap(irr::gui::CGUITTFont* font, const std::wstring& text, int width);
// one line, centred, in the first font it fits in
/// draw2DImage with the picture smoothed: for card art that is drawn at another size than its own.
void DrawSmooth(irr::video::ITexture* tex, const irr::core::recti& dest, const irr::core::recti& src, const irr::core::recti* clip = nullptr);
void DrawFit(std::initializer_list<irr::gui::CGUITTFont*> fonts, const std::wstring& text, const irr::core::recti& rect, irr::video::SColor color,
			 irr::video::SColor shadow = 0, bool center = true);
// the label of a button: one line, or as many as the button has room for when it is too long for the text font
void DrawLabel(irr::gui::CGUITTFont* large, irr::gui::CGUITTFont* font, irr::gui::CGUITTFont* fine, const std::wstring& text, const irr::core::recti& rect, irr::video::SColor color);

// fonts named by the file; empty when it names none
struct Fonts {
	epro::path_string text, number, title, caption, lp;
	int textSize{ 16 }, numberSize{ 16 }, smallSize{ 13 }, lpSize{ 26 }, bigSize{ 48 }, titleSize{ 20 };
};
const Fonts& FontFiles();

}

}

#endif // DUEL_THEME_H
