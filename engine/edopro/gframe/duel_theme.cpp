#include "duel_theme.h"
#include <algorithm>
#include <cmath>
#include <fstream>
#include <map>
#include <nlohmann/json.hpp>
#include "CGUITTFont/CGUITTFont.h"
#include "campaign_mode.h"
#include "duel_fx.h"
#include "duel_scene.h"
#include "fmt.h"
#include "game.h"
#include "logging.h"
#include "utils.h"

namespace ygo {
namespace DuelTheme {

namespace {

struct Picture {
	irr::video::ITexture* tex{ nullptr };
	int slice[4]{}; // left, top, right, bottom in picture pixels, drawn at half that size in design units
};

constexpr const char* FRAME_NAMES[] = {
#define X(id, name) name,
	DUEL_FRAMES(X)
#undef X
};
constexpr const char* COLOR_NAMES[] = {
#define X(id, name, value) name,
	DUEL_COLORS(X)
#undef X
};
constexpr irr::u32 COLOR_DEFAULTS[] = {
#define X(id, name, value) value,
	DUEL_COLORS(X)
#undef X
};

bool s_active = false;
irr::video::IVideoDriver* s_driver = nullptr;
std::array<Picture, FRAME_COUNT> s_pictures;
std::array<irr::video::SColor, COLOR_COUNT> s_colors;
Hud s_hud;
Fonts s_fonts;
const irr::core::recti CLASSIC_LP[2]{ { 327, 8, 630, 51 }, { 689, 8, 991, 51 } };

irr::u32 ParseColor(const std::string& s) { // #rrggbb or #rrggbbaa
	const auto v = static_cast<irr::u32>(std::stoul(s.substr(1), nullptr, 16));
	return s.size() > 7 ? (v >> 8) | (v << 24) : v | 0xff000000;
}
irr::core::recti ParseRect(const nlohmann::json& j) {
	return { j.at(0).get<int>(), j.at(1).get<int>(), j.at(2).get<int>(), j.at(3).get<int>() };
}
void ReadRect(const nlohmann::json& j, const char* key, irr::core::recti& out) {
	if(auto it = j.find(key); it != j.end())
		out = ParseRect(*it);
}
Plate ParsePlate(const nlohmann::json& j) {
	Plate p;
	ReadRect(j, "box", p.box);
	ReadRect(j, "bar", p.bar);
	ReadRect(j, "value", p.value);
	ReadRect(j, "name", p.name);
	ReadRect(j, "sub", p.sub);
	const auto fill = j.value("fill", "right");
	p.fill = fill == "left" ? FILL_LEFT : fill == "up" ? FILL_UP : fill == "down" ? FILL_DOWN : FILL_RIGHT;
	return p;
}
void Read(const nlohmann::json& j, const epro::path_string& dir) {
	const auto& colors = j.at("colors");
	for(size_t i = 0; i < COLOR_COUNT; i++)
		s_colors[i] = colors.contains(COLOR_NAMES[i]) ? ParseColor(colors[COLOR_NAMES[i]].get<std::string>()) : COLOR_DEFAULTS[i];
	const auto& frames = j.at("frames");
	for(size_t i = 0; i < FRAME_COUNT; i++) {
		s_pictures[i] = Picture{};
		const auto it = frames.find(FRAME_NAMES[i]);
		if(it == frames.end())
			continue;
		auto& p = s_pictures[i];
		p.tex = s_driver->getTexture((dir + EPRO_TEXT("duel/") + Utils::ToPathString(it->at("img").get<std::string>()) + EPRO_TEXT(".png")).data());
		if(it->contains("slice")) {
			for(int k = 0; k < 4; k++)
				p.slice[k] = it->at("slice").at(k).get<int>();
		}
	}
	const auto& hud = j.at("layout");
	s_hud = Hud{};
	s_hud.lp[0] = ParsePlate(hud.at("lp_mine"));
	s_hud.lp[1] = ParsePlate(hud.at("lp_foe"));
	ReadRect(hud, "turn", s_hud.turn);
	ReadRect(hud, "turn_label", s_hud.turnLabel);
	ReadRect(hud, "turn_value", s_hud.turnValue);
	ReadRect(hud, "pause", s_hud.pause);
	ReadRect(hud, "speed", s_hud.speed);
	ReadRect(hud, "recap", s_hud.recap);
	ReadRect(hud, "banner", s_hud.banner);
	ReadRect(hud, "phase_bg", s_hud.phaseBg);
	for(size_t i = 0; i < s_hud.phase.size(); i++) {
		s_hud.phase[i] = ParseRect(hud.at("phase").at(i));
		if(i == 0)
			s_hud.phaseBox = s_hud.phase[0];
		s_hud.phaseBox.addInternalPoint(s_hud.phase[i].UpperLeftCorner);
		s_hud.phaseBox.addInternalPoint(s_hud.phase[i].LowerRightCorner);
	}
	s_hud.phaseCaption = hud.value("phase_caption", false);
	s_hud.cardLayout = hud.value("card_layout", 0);
	s_hud.menuColumn = hud.value("menu_column", false);
	if(const auto it = hud.find("toast"); it != hud.end())
		s_hud.toast.set(it->at(0).get<int>(), it->at(1).get<int>());
	const auto& fonts = j.at("fonts");
	auto file = [&](const char* key) {
		const auto name = fonts.value(key, "");
		return name.empty() ? epro::path_string{} : EPRO_TEXT("fonts/") + Utils::ToPathString(name);
	};
	s_fonts = Fonts{};
	s_fonts.text = file("text");
	s_fonts.number = file("number");
	s_fonts.title = file("title");
	s_fonts.caption = file("small");
	s_fonts.lp = file("lp");
	s_fonts.textSize = fonts.value("text_size", s_fonts.textSize);
	s_fonts.numberSize = fonts.value("number_size", s_fonts.numberSize);
	s_fonts.smallSize = fonts.value("small_size", s_fonts.smallSize);
	s_fonts.lpSize = fonts.value("lp_size", s_fonts.lpSize);
	s_fonts.bigSize = fonts.value("big_size", s_fonts.bigSize);
	s_fonts.titleSize = fonts.value("title_size", s_fonts.titleSize);
}
DuelFx::Style ReadFx(const nlohmann::json& j) {
	DuelFx::Style s;
	const auto it = j.find("fx");
	if(it == j.end())
		return s;
	auto color = [&](const char* key, irr::u32& out) {
		if(it->contains(key))
			out = ParseColor(it->at(key).get<std::string>());
	};
	color("mine", s.mine);
	color("theirs", s.theirs);
	color("accent", s.accent);
	color("dust", s.dust);
	color("hit", s.hit);
	color("heal", s.heal);
	color("banish", s.banish);
	s.additive = it->value("additive", true);
	s.shake = it->value("shake", 1.0f);
	s.mono = it->value("paper", false);
	return s;
}
DuelScene::Look ReadScene(const nlohmann::json& j) {
	DuelScene::Look s;
	const auto it = j.find("fx");
	if(it == j.end())
		return s;
	auto color = [&](const char* key, irr::u32& out) {
		if(it->contains(key))
			out = ParseColor(it->at(key).get<std::string>());
	};
	color("ink", s.ink[0]);
	color("ink_foe", s.ink[1]);
	color("sub", s.sub[0]);
	color("sub_foe", s.sub[1]);
	color("edge", s.edge[0]);
	color("edge_foe", s.edge[1]);
	color("back", s.back);
	s.paper = it->value("paper", false);
	return s;
}

} // namespace

bool Load(irr::IrrlichtDevice* device, const epro::path_string& skinDir) {
	s_driver = device->getVideoDriver();
	s_active = false;
	for(size_t i = 0; i < COLOR_COUNT; i++)
		s_colors[i] = COLOR_DEFAULTS[i];
	DuelFx::Style style;
	DuelScene::Look look;
	std::ifstream file((skinDir + EPRO_TEXT("duel.json")).data());
	if(file.is_open()) {
		try {
			nlohmann::json j;
			file >> j;
			Read(j, skinDir);
			style = ReadFx(j);
			look = ReadScene(j);
			s_active = true;
		} catch(const std::exception& e) {
			ErrorLog("Bad duel.json in {}: {}", Utils::ToUTF8IfNeeded(skinDir), e.what()); // the classic look still works
		}
	}
	const irr::io::path shared = "./textures/fx/";
	DuelFx::Setup(s_driver, CampaignMode::Config().fx_level, style, irr::io::path(skinDir.data()) + "duel/fx_", shared);
	DuelScene::Setup(s_driver, look, irr::io::path(skinDir.data()) + "duel/fx_", shared);
	return s_active;
}
bool Active() {
	return s_active;
}
const Hud& Layout() {
	return s_hud;
}
irr::video::SColor Get(Color id, float alpha) {
	auto c = s_colors[id];
	if(alpha < 1.0f)
		c.setAlpha(static_cast<irr::u32>(c.getAlpha() * std::max(0.0f, alpha)));
	return c;
}
bool Has(Frame id) {
	return s_active && s_pictures[id].tex;
}
const irr::core::recti& LpBox(int player) {
	return s_active ? s_hud.lp[player & 1].box : CLASSIC_LP[player & 1];
}
const Fonts& FontFiles() {
	return s_fonts;
}

void Draw(Frame id, const irr::core::recti& r, const irr::core::recti* clip, irr::video::SColor tint) {
	const auto& p = s_pictures[id];
	if(!p.tex || r.getWidth() <= 0 || r.getHeight() <= 0)
		return;
	const irr::video::SColor colors[4]{ tint, tint, tint, tint };
	const auto size = p.tex->getOriginalSize();
	const int w = static_cast<int>(size.Width), h = static_cast<int>(size.Height);
	int d[4];
	for(int i = 0; i < 4; i++)
		d[i] = p.slice[i] ? std::max(1, mainGame->Scale(p.slice[i]) / 2) : 0;
	// borders never overlap: a small rectangle gets thinner ones
	const float fit = std::min({ 1.0f, static_cast<float>(r.getWidth()) / std::max(1, d[0] + d[2]), static_cast<float>(r.getHeight()) / std::max(1, d[1] + d[3]) });
	if(fit < 1.0f) {
		for(auto& v : d)
			v = static_cast<int>(v * fit);
	}
	const int sx[4]{ 0, p.slice[0], w - p.slice[2], w }, sy[4]{ 0, p.slice[1], h - p.slice[3], h };
	const int dx[4]{ r.UpperLeftCorner.X, r.UpperLeftCorner.X + d[0], r.LowerRightCorner.X - d[2], r.LowerRightCorner.X };
	const int dy[4]{ r.UpperLeftCorner.Y, r.UpperLeftCorner.Y + d[1], r.LowerRightCorner.Y - d[3], r.LowerRightCorner.Y };
	for(int y = 0; y < 3; y++) {
		for(int x = 0; x < 3; x++) {
			if(dx[x + 1] > dx[x] && dy[y + 1] > dy[y] && sx[x + 1] > sx[x] && sy[y + 1] > sy[y])
				s_driver->draw2DImage(p.tex, irr::core::recti(dx[x], dy[y], dx[x + 1], dy[y + 1]), irr::core::recti(sx[x], sy[y], sx[x + 1], sy[y + 1]), clip, colors, true);
		}
	}
}
irr::core::recti DrawButton(Frame id, const irr::core::recti& rect, const void* element, bool down) {
	const float press = DuelFx::Press(element, down);
	const int in = static_cast<int>(std::lround(press * mainGame->Scale(3)));
	const irr::core::recti r(rect.UpperLeftCorner.X + in, rect.UpperLeftCorner.Y + in, rect.LowerRightCorner.X - in, rect.LowerRightCorner.Y - in);
	const irr::u32 light = static_cast<irr::u32>(255 - 60 * std::clamp(press, 0.0f, 1.0f));
	Draw(id, r, nullptr, irr::video::SColor(255, light, light, light));
	return r;
}

std::wstring Ellipsis(irr::gui::CGUITTFont* font, const std::wstring& text, int width) {
	if(!font || static_cast<int>(font->getDimensionustring(text.c_str()).Width) <= width)
		return text;
	for(size_t n = text.size(); n > 1; n--) {
		auto cut = text.substr(0, n - 1);
		while(!cut.empty() && cut.back() == L' ')
			cut.pop_back();
		cut += L"\x2026";
		if(static_cast<int>(font->getDimensionustring(cut.c_str()).Width) <= width)
			return cut;
	}
	return L"";
}
std::vector<std::wstring> Wrap(irr::gui::CGUITTFont* font, const std::wstring& text, int width) {
	std::vector<std::wstring> rows;
	std::wstring row;
	for(size_t pos = 0; pos < text.size();) {
		auto end = text.find(L' ', pos);
		if(end == std::wstring::npos)
			end = text.size();
		const auto word = text.substr(pos, end - pos);
		pos = end + 1;
		const auto longer = row.empty() ? word : row + L' ' + word;
		if(!row.empty() && static_cast<int>(font->getDimensionustring(longer.c_str()).Width) > width) {
			rows.push_back(row);
			row = word;
		} else
			row = longer;
	}
	if(!row.empty())
		rows.push_back(row);
	return rows;
}
void DrawSmooth(irr::video::ITexture* tex, const irr::core::recti& dest, const irr::core::recti& src, const irr::core::recti* clip) {
	auto* driver = mainGame->driver; // also without a theme
	auto& look = driver->getMaterial2D();
	const auto plain = look;
	look.TextureLayer[0].BilinearFilter = true;
	driver->enableMaterial2D(true);
	driver->draw2DImage(tex, dest, src, clip, nullptr, true);
	look = plain;
	const auto type = driver->getDriverType(); // OpenGL ES keeps its own 2D material (utils_gui.cpp)
	driver->enableMaterial2D(type == irr::video::EDT_OGLES1 || type == irr::video::EDT_OGLES2);
}

void DrawFit(std::initializer_list<irr::gui::CGUITTFont*> fonts, const std::wstring& text, const irr::core::recti& r, irr::video::SColor color,
			 irr::video::SColor shadow, bool center) {
	irr::gui::CGUITTFont* font = nullptr;
	for(auto* f : fonts) {
		if(!f)
			continue;
		font = f;
		if(static_cast<int>(f->getDimensionustring(text.c_str()).Width) <= r.getWidth())
			break;
	}
	if(!font)
		return;
	const auto shown = Ellipsis(font, text, r.getWidth());
	if(shadow.getAlpha()) {
		const int o = std::max(1, mainGame->Scale(1));
		font->drawustring(shown.c_str(), irr::core::recti(r.UpperLeftCorner.X + o, r.UpperLeftCorner.Y + o, r.LowerRightCorner.X + o, r.LowerRightCorner.Y + o), shadow, center, true);
	}
	font->drawustring(shown.c_str(), r, color, center, true);
}
void DrawLabel(irr::gui::CGUITTFont* large, irr::gui::CGUITTFont* font, irr::gui::CGUITTFont* fine, const std::wstring& text, const irr::core::recti& r, irr::video::SColor color) {
	const auto height = [](irr::gui::CGUITTFont* f) { return static_cast<int>(f->getDimensionustring(L"Ag").Height); };
	if(!font || !fine || static_cast<int>(font->getDimensionustring(text.c_str()).Width) <= r.getWidth() || height(fine) * 2 > r.getHeight()) {
		DrawFit({ large, font, fine }, text, r, color);
		return;
	}
	for(auto* f : { font, fine }) {
		auto rows = Wrap(f, text, r.getWidth());
		const size_t room = std::max(1, r.getHeight() / height(f));
		if(rows.size() > room) {
			if(f != fine)
				continue;
			for(size_t i = room; i < rows.size(); ++i) // the rest is on the card panel
				rows[room - 1] += L' ' + rows[i];
			rows.resize(room);
		}
		int y = r.getCenter().Y - static_cast<int>(rows.size()) * height(f) / 2;
		for(const auto& row : rows) {
			f->drawustring(Ellipsis(f, row, r.getWidth()).c_str(), irr::core::recti(r.UpperLeftCorner.X, y, r.LowerRightCorner.X, y + height(f)), color, true, true);
			y += height(f);
		}
		return;
	}
}

} // namespace DuelTheme
} // namespace ygo
