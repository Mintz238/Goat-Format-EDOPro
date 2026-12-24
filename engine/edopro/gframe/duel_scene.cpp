#include "duel_scene.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <functional>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <vector>
#include "CGUITTFont/CGUITTFont.h"
#include "campaign_mode.h"
#include "data_manager.h"
#include "duel_fx.h"
#include "duel_theme.h"
#include "fmt.h"
#include "game.h"
#include "game_config.h"
#include "image_manager.h"
#include "sound_manager.h"
#include "utils.h"

namespace ygo {
namespace DuelScene {

namespace {

using irr::video::ITexture;
using irr::video::SColor;
using irr::gui::CGUITTFont;

constexpr float PI = 3.14159265f;
constexpr float FRAME = 1000.0f / 60.0f;

enum Tex : uint8_t { ICONS, T_BAND, T_BAND_FOE, GEM, DIGITS, C_TRIBUTE, C_FUSION, C_RITUAL, C_POWER, BEAM, FOCUS, BOLT, FLAME, DROP, GLOW, SPARK, STAR, SHARD, BURST, RING, SMOKE, COIN_HEADS, COIN_TAILS, COIN_EDGE, GEM_TIER, TEX_COUNT };
constexpr int GEM_CELLS = 16; // pictures in the strip GEM_TIER: eight gems, then +2 to +9
const char* const TEX_NAMES[TEX_COUNT] = { "icons", "band", "band_foe", "gem", "digits", "circle_tribute", "circle_fusion", "circle_ritual", "circle_power", "beam", "focus", "bolt", "flame", "drop",
	"glow", "spark", "star", "shard", "burst", "ring", "smoke", "coin_heads", "coin_tails", "coin_edge", "gem_tier" };
constexpr int ICON_COLS = 7, ICON_ROWS = 3; // the outlines are ICON_ROWS below
constexpr wchar_t GLYPHS[] = L"0123456789+-x%";
constexpr int GLYPH_COUNT = 14;
// the picture inside a card
constexpr float ART[4]{ 0.123f, 0.186f, 0.877f, 0.701f };

const irr::u32 KIND_COLOR[KIND_COUNT] = {
	0xffff7a2e, 0xff5ee388, 0xff62beff, 0xffff5348, 0xffffb236, 0xff9a8cff, 0xff7ed8ff, 0xffffdc66, 0xffcc86ff, 0xffb45cf0,
	0xff94e452, 0xffffd640, 0xff34d6ac, 0xffe868b6, 0xfff4e8c4, 0xffba94ff, 0xffff86d4, 0xffc4d0dc, 0xffff4434, 0xffe8dcb8 };

struct P { float x, y; };

struct Bit { // a particle on the screen, in pixels
	float x, y, vx, vy, age, life, size0, size1, rot, spin, gravity;
	SColor color;
	Tex tex;
	bool add;
};

struct Cut {
	uint32_t code{ 0 };
	Kind kind{ ANY };
	bool mine{ true }, modify{ false }, fresh{ true }, laid{ false };
	int look{ -1 };
	std::wstring name, text;
	float age{ -1 }, hold{ 0 };
	float spawn{ 0 };
	CGUITTFont* nameFont{ nullptr };
	CGUITTFont* textFont{ nullptr };
	std::vector<std::wstring> lines;
	bool Alive() const { return age >= 0; }
};
constexpr float SLIDE = 130, LINGER = 130, LEAVE = 150;

enum Style : uint8_t { TRIBUTE, FUSION, RITUAL, STRONG };
struct Arrival {
	uint32_t code{ 0 };
	Style style{ STRONG };
	SummonHow how{ NORMAL_SUMMON };
	int player{ 0 };
	float x{ 0 }, y{ 0 };
	float age{ -1 }, total{ 0 };
	bool brief{ false }, struck{ false };
	std::wstring name, label, stats;
	float spawn{ 0 };
};

struct Toss {
	bool heads{ true }, thrown{ false }, landed{ false }, verdict{ false }, first{ false };
	float age{ -1 }, said{ 0 }, leave{ -1 }; // real milliseconds; said: since the verdict
	std::wstring foe;
	bool Alive() const { return age >= 0; }
};
// the sound (coinflip.wav) clicks after 50 ms and lands after 850 ms
constexpr float COIN_IN = 160, COIN_SOUND = 210, COIN_THROW = 260, COIN_LANDS = 1060, COIN_OUT = 160;

irr::video::IVideoDriver* s_driver = nullptr;
std::array<ITexture*, TEX_COUNT> s_tex{};
Look s_look;
irr::core::matrix4 s_oldProj, s_oldView;
float s_glyph[GLYPH_COUNT][2]{}; // ink of each figure in its cell, 0..1
float s_glyphTop = 0, s_glyphBottom = 1;
uint32_t s_seed = 0x3C6EF372;

struct Fonts { float u{ 0 }; CGUITTFont *huge{ nullptr }, *big{ nullptr }, *mid{ nullptr }, *small{ nullptr }, *body{ nullptr }, *note{ nullptr }; } s_fonts;

Cut s_cut, s_leaving;
float s_quiet = 10000; // since the last band's wait ended
int s_row = 0;         // activations right behind each other
Arrival s_arrival;
Toss s_toss;
std::unordered_set<uint32_t> s_seen;
std::vector<Bit> s_bits;
bool s_bitsDrawn = false;
float s_clock = 0;     // seconds
float s_part = 0;
bool s_lethal = false;
int s_chain = 0, s_chainPlayer = 0;
float s_chainPop = 10000, s_chainEnd = 10000;
int s_count[2]{ 0, 0 }, s_counter = 0;
float s_countAge = 10000, s_veil = 0; // a band is over the counters

float Rnd() {
	s_seed ^= s_seed << 13;
	s_seed ^= s_seed >> 17;
	s_seed ^= s_seed << 5;
	return static_cast<float>(s_seed & 0xffff) / 65535.0f;
}
float Rnd(float a, float b) { return a + (b - a) * Rnd(); }
float Step(float a, float b, float x) { return std::clamp((x - a) / (b - a), 0.0f, 1.0f); }
float Smooth(float t) { t = std::clamp(t, 0.0f, 1.0f); return t * t * (3 - 2 * t); }
SColor Fade(SColor c, float a) {
	c.setAlpha(static_cast<irr::u32>(c.getAlpha() * std::clamp(a, 0.0f, 1.0f)));
	return c;
}
SColor Mix(SColor a, SColor b, float k) { return a.getInterpolated(b, 1.0f - std::clamp(k, 0.0f, 1.0f)); }
bool Full() { return DuelFx::GetLevel() == DuelFx::FULL; }
bool Moves() { return DuelFx::GetLevel() != DuelFx::OFF; }
bool Additive() { return DuelFx::GetStyle().additive; }

// ------------------------------------------------------------------ drawing in pixels

struct Area { float u, x0, x1, y0, y1; }; // the field, right of the card panel; u: pixels of one design unit
Area Field() {
	Area a;
	a.u = std::min(mainGame->ResizeX(1000.0f), mainGame->ResizeY(1000.0f)) / 1000.0f;
	a.x0 = mainGame->ResizeX(302.0f);
	a.x1 = static_cast<float>(mainGame->window_size.Width);
	a.y0 = 0;
	a.y1 = static_cast<float>(mainGame->window_size.Height);
	return a;
}
void Begin() {
	s_oldProj = s_driver->getTransform(irr::video::ETS_PROJECTION);
	s_oldView = s_driver->getTransform(irr::video::ETS_VIEW);
	s_driver->setTransform(irr::video::ETS_PROJECTION, irr::core::IdentityMatrix);
	s_driver->setTransform(irr::video::ETS_VIEW, irr::core::IdentityMatrix);
	s_driver->setTransform(irr::video::ETS_WORLD, irr::core::IdentityMatrix);
}
void End() {
	s_driver->setTransform(irr::video::ETS_PROJECTION, s_oldProj);
	s_driver->setTransform(irr::video::ETS_VIEW, s_oldView);
}
void Submit(ITexture* tex, irr::video::S3DVertex* v, irr::u32 vertices, const irr::u16* idx, irr::u32 triangles, bool add) {
	irr::video::SMaterial mat;
	mat.Lighting = false;
	mat.BackfaceCulling = false;
	mat.ZBuffer = irr::video::ECFN_DISABLED;
#if (IRRLICHT_VERSION_MAJOR==1 && IRRLICHT_VERSION_MINOR==9)
	mat.ZWriteEnable = irr::video::EZW_OFF;
#else
	mat.ZWriteEnable = false;
#endif
	mat.MaterialType = irr::video::EMT_ONETEXTURE_BLEND;
	mat.TextureLayer[0].TextureWrapU = irr::video::ETC_CLAMP_TO_EDGE;
	mat.TextureLayer[0].TextureWrapV = irr::video::ETC_CLAMP_TO_EDGE;
	mat.MaterialTypeParam = irr::video::pack_textureBlendFunc(irr::video::EBF_SRC_ALPHA, add ? irr::video::EBF_ONE : irr::video::EBF_ONE_MINUS_SRC_ALPHA,
		irr::video::EMFN_MODULATE_1X, irr::video::EAS_VERTEX_COLOR | irr::video::EAS_TEXTURE);
	mat.setTexture(0, tex);
	s_driver->setMaterial(mat);
	DuelFx::DrawMesh(s_driver, v, vertices, idx, triangles);
}
void ToScreen(irr::video::S3DVertex& v, float x, float y) {
	const auto size = s_driver->getScreenSize();
	v.Pos.set((x / size.Width - 0.5f) * 2.0f, (y / size.Height - 0.5f) * -2.0f, 1.0f);
}
// corners: top left, top right, bottom left, bottom right
void Quad(ITexture* tex, const P (&c)[4], const float (&uv)[4], const SColor (&col)[4], bool add) {
	if(!tex)
		return;
	irr::video::S3DVertex v[4];
	static constexpr irr::u16 idx[6]{ 0, 1, 2, 3, 2, 1 };
	for(int i = 0; i < 4; i++) {
		ToScreen(v[i], c[i].x, c[i].y);
		v[i].TCoords.set(uv[(i & 1) * 2], uv[(i >> 1) * 2 + 1]);
		v[i].Color = col[i];
	}
	Submit(tex, v, 4, idx, 2, add);
}
constexpr float WHOLE[4]{ 0, 0, 1, 1 };
// a picture around (x, y), turned and then squashed (a circle lying on the ground)
void Sprite(ITexture* tex, float x, float y, float w, float h, float rot, SColor color, bool add, const float (&uv)[4] = WHOLE, float squash = 1.0f) {
	const float c = std::cos(rot), s = std::sin(rot);
	P p[4];
	for(int i = 0; i < 4; i++) {
		const float dx = (i & 1 ? 0.5f : -0.5f) * w, dy = (i >> 1 ? 0.5f : -0.5f) * h;
		p[i] = { x + dx * c - dy * s, y + (dx * s + dy * c) * squash };
	}
	Quad(tex, p, uv, { color, color, color, color }, add);
}
void Sprite(Tex tex, float x, float y, float size, float rot, SColor color, bool add, float squash = 1.0f) {
	Sprite(s_tex[tex], x, y, size, size, rot, color, add, WHOLE, squash);
}
// a plain polygon: the middle of the glow is solid white
void Shape(const P (&c)[4], const SColor (&col)[4]) {
	static constexpr float solid[4]{ 0.5f, 0.5f, 0.5f, 0.5f };
	Quad(s_tex[GLOW], c, solid, col, false);
}
void Shape(const P (&c)[4], SColor col) { Shape(c, { col, col, col, col }); }

// the art of a card with soft edges; everything under ground is cut off (it rises out of there)
void SoftArt(uint32_t code, float cx, float cy, float w, float h, float rot, float alpha, float ground, float soft = 0.16f) {
	auto* tex = mainGame->imageManager.GetTextureCard(code, imgType::ART);
	if(!tex)
		return;
	constexpr int N = 12;
	irr::video::S3DVertex v[(N + 1) * (N + 1)];
	irr::u16 idx[N * N * 6];
	const float c = std::cos(rot), s = std::sin(rot);
	const float top = cy - h / 2;
	const float cut = std::clamp((ground - top) / h, 0.0f, 1.0f); // visible share from the top
	if(cut <= 0.01f)
		return;
	for(int j = 0; j <= N; j++) {
		const float fy = cut * j / N;
		for(int i = 0; i <= N; i++) {
			const float fx = static_cast<float>(i) / N;
			auto& p = v[j * (N + 1) + i];
			const float dx = (fx - 0.5f) * w, dy = (fy - 0.5f) * h;
			ToScreen(p, cx + dx * c - dy * s, cy + dx * s + dy * c);
			p.TCoords.set(ART[0] + (ART[2] - ART[0]) * fx, ART[1] + (ART[3] - ART[1]) * fy);
			const float edge = Smooth(std::min(fx, 1 - fx) / soft) * Smooth(fy / soft) * Smooth(std::min(1 - fy, (cut - fy) + 0.02f) / (soft * 0.8f));
			p.Color = SColor(static_cast<irr::u32>(255 * std::clamp(alpha * edge, 0.0f, 1.0f)), 255, 255, 255);
		}
	}
	int n = 0;
	for(int j = 0; j < N; j++)
		for(int i = 0; i < N; i++) {
			const irr::u16 a = static_cast<irr::u16>(j * (N + 1) + i), b = static_cast<irr::u16>(a + N + 1);
			for(irr::u16 k : { a, static_cast<irr::u16>(a + 1), b, b, static_cast<irr::u16>(a + 1), static_cast<irr::u16>(b + 1) })
				idx[n++] = k;
		}
	Submit(tex, v, (N + 1) * (N + 1), idx, N * N * 2, false);
}

// ------------------------------------------------------------------ text

void LoadFonts(float u) {
	if(s_fonts.u > 0 && std::fabs(u / s_fonts.u - 1) < 0.08f)
		return;
	for(auto* f : { s_fonts.huge, s_fonts.big, s_fonts.mid, s_fonts.small, s_fonts.body, s_fonts.note }) {
		if(f)
			f->drop();
	}
	s_fonts = Fonts{};
	s_fonts.u = u;
	s_cut.laid = s_leaving.laid = false;
	auto fallback = gGameConfig->fallbackFonts;
	const auto& theme = DuelTheme::FontFiles();
	const auto plain = gGameConfig->textfont.font;
	auto file = [&](const epro::path_string& name) { return DuelTheme::Active() && !name.empty() && Utils::FileExists(name) ? name : plain; };
	auto load = [&](const epro::path_string& name, float size) {
		const auto px = static_cast<uint8_t>(std::clamp(size * u, 9.0f, 220.0f));
		for(auto& f : fallback)
			f.size = px;
		return CGUITTFont::createTTFont(mainGame->env, GameConfig::TextFont{ name, px }, fallback);
	};
	const auto title = file(theme.title), text = file(theme.text);
	// wide letters need less height
	const float k = DuelTheme::Active() ? std::clamp(theme.titleSize / 20.0f, 0.82f, 1.1f) : 1.0f;
	s_fonts.huge = load(title, 52 * k);
	s_fonts.big = load(title, 38 * k);
	s_fonts.mid = load(title, 29 * k);
	s_fonts.small = load(title, 21 * k);
	s_fonts.body = load(text, 18);
	s_fonts.note = load(text, 14.5f);
}
int Width(CGUITTFont* f, const std::wstring& s) { return f ? static_cast<int>(f->getDimensionustring(s.c_str()).Width) : 0; }
int Height(CGUITTFont* f) { return f ? static_cast<int>(f->getDimensionustring(L"Ag").Height) : 0; }
CGUITTFont* Fit(std::initializer_list<CGUITTFont*> fonts, const std::wstring& s, float width) {
	CGUITTFont* font = nullptr;
	for(auto* f : fonts) {
		if(!f)
			continue;
		font = f;
		if(Width(f, s) <= width)
			break;
	}
	return font;
}
// align: -1 left of x, 0 centred, 1 ends at x; y: the middle of the line
void Text(CGUITTFont* f, const std::wstring& s, float x, float y, int align, SColor color, SColor edge, float outline, const irr::core::recti* clip = nullptr) {
	if(!f || s.empty() || !color.getAlpha())
		return;
	const auto size = f->getDimensionustring(s.c_str());
	const int w = static_cast<int>(size.Width), h = static_cast<int>(size.Height);
	const int left = static_cast<int>(std::lround(align < 0 ? x : align > 0 ? x - w : x - w / 2.0f)), top = static_cast<int>(std::lround(y - h / 2.0f));
	const irr::core::recti r(left, top, left + w, top + h);
	if(outline > 0 && edge.getAlpha()) {
		const int o = std::max(1, static_cast<int>(std::lround(outline)));
		const irr::core::vector2di around[]{ { -o, 0 }, { o, 0 }, { 0, -o }, { 0, o }, { -o, -o }, { o, o }, { o, -o }, { -o, o } };
		for(const auto& d : around)
			f->drawustring(s.c_str(), r + d, edge, false, false, clip);
	}
	f->drawustring(s.c_str(), r, color, false, false, clip);
}
std::vector<std::wstring> Wrap(CGUITTFont* f, std::wstring s, float width) {
	std::replace(s.begin(), s.end(), L'\n', L' ');
	std::vector<std::wstring> lines;
	std::wstring line;
	for(size_t pos = 0; pos <= s.size();) {
		size_t end = s.find(L' ', pos);
		if(end == std::wstring::npos)
			end = s.size();
		const auto word = s.substr(pos, end - pos);
		const auto next = line.empty() ? word : line + L" " + word;
		if(!line.empty() && Width(f, next) > width) {
			lines.push_back(line);
			line = word;
		} else
			line = next;
		pos = end + 1;
	}
	if(!line.empty())
		lines.push_back(line);
	return lines;
}

// ------------------------------------------------------------------ figures

int GlyphOf(wchar_t c) {
	for(int i = 0; i < GLYPH_COUNT; i++) {
		if(GLYPHS[i] == c)
			return i;
	}
	return -1;
}
void ReadGlyphs(irr::video::IImage* img) {
	const auto size = img->getDimension();
	const int cell = static_cast<int>(size.Width) / GLYPH_COUNT, half = static_cast<int>(size.Height) / 2;
	int top = half, bottom = 0;
	for(int g = 0; g < GLYPH_COUNT; g++) {
		int x0 = cell, x1 = 0;
		for(int y = 0; y < half; y += 2)
			for(int x = 0; x < cell; x += 2) {
				if(img->getPixel(g * cell + x, half + y).getAlpha() < 60)
					continue;
				x0 = std::min(x0, x);
				x1 = std::max(x1, x + 2);
				if(g < 10) {
					top = std::min(top, y);
					bottom = std::max(bottom, y + 2);
				}
			}
		s_glyph[g][0] = static_cast<float>(x0) / cell;
		s_glyph[g][1] = static_cast<float>(std::max(x0 + 1, x1)) / cell;
	}
	s_glyphTop = static_cast<float>(top) / half;
	s_glyphBottom = static_cast<float>(std::max(top + 1, bottom)) / half;
}
// h: height of a figure; age: ms since they appeared, they drop in one after the other
float DigitsWidth(const std::wstring& s, float h) {
	if(!s_tex[DIGITS])
		return 0;
	const auto size = s_tex[DIGITS]->getOriginalSize();
	const float cellH = h / (s_glyphBottom - s_glyphTop), cellW = cellH * (static_cast<float>(size.Width) / GLYPH_COUNT) / (size.Height / 2.0f);
	float w = 0;
	for(wchar_t c : s) {
		if(const int g = GlyphOf(c); g >= 0)
			w += (s_glyph[g][1] - s_glyph[g][0]) * cellW * 0.93f;
	}
	return w;
}
void Digits(const std::wstring& s, float cx, float cy, float h, SColor color, SColor edge, float alpha, float age) {
	auto* tex = s_tex[DIGITS];
	if(!tex)
		return;
	const auto size = tex->getOriginalSize();
	const float cellH = h / (s_glyphBottom - s_glyphTop), cellW = cellH * (static_cast<float>(size.Width) / GLYPH_COUNT) / (size.Height / 2.0f);
	const float lift = ((s_glyphTop + s_glyphBottom) / 2 - 0.5f) * cellH;
	for(int layer = 0; layer < 2; layer++) {
		float x = cx - DigitsWidth(s, h) / 2;
		int n = 0;
		for(wchar_t c : s) {
			const int g = GlyphOf(c);
			if(g < 0)
				continue;
			const float ink = (s_glyph[g][1] - s_glyph[g][0]) * cellW * 0.93f;
			const float t = Moves() ? std::clamp((age - n * 28.0f) / 150.0f, 0.0f, 1.0f) : 1.0f;
			const float grow = 1.0f + 0.9f * (1 - DuelFx::OutBack(t)), in = std::min(1.0f, t * 3);
			const float mid = (s_glyph[g][0] + s_glyph[g][1]) / 2 - 0.5f; // of the ink, from the cell's centre
			const float px = x + ink / 2, py = cy - (1 - DuelFx::OutCubic(t)) * h * 0.35f;
			const float uv[4]{ (g + 0.004f) / GLYPH_COUNT, layer ? 0.0f : 0.5f, (g + 0.996f) / GLYPH_COUNT, layer ? 0.5f : 1.0f };
			Sprite(tex, px - mid * cellW * grow, py - lift * grow, cellW * grow, cellH * grow, 0, Fade(layer ? color : edge, alpha * in), false, uv);
			x += ink;
			n++;
		}
	}
}

// ------------------------------------------------------------------ icons

struct Motion { float dx{ 0 }, dy{ 0 }, sx{ 1 }, sy{ 1 }, rot{ 0 }; }; // dx, dy: shares of the size

// how the icon of each kind behaves; t: seconds, way: the direction of its owner's opponent (1: to the right)
Motion MotionOf(Kind kind, float t, float way) {
	Motion m;
	if(!Moves())
		return m;
	auto in = [&](float len) { return std::clamp(t / len, 0.0f, 1.0f); };
	const float pop = DuelFx::OutBack(in(0.2f));
	m.sx = m.sy = 0.3f + 0.7f * pop;
	switch(kind) {
	case BURN:
		m.sy *= 1 + 0.07f * std::sin(t * 31) + 0.04f * std::sin(t * 47);
		m.sx *= 1 - 0.04f * std::sin(t * 31);
		m.dy = 0.12f * (1 - pop);
		break;
	case HEAL: {
		const float beat = std::pow(std::fabs(std::sin(t * 6.5f)), 6.0f);
		m.sx *= 1 + 0.13f * beat;
		m.sy *= 1 + 0.13f * beat;
		break;
	}
	case DRAW:
		m.sx = m.sy = 1;
		m.dy = 0.7f * (1 - DuelFx::OutBack(in(0.24f)));
		m.rot = 0.5f * way * (1 - DuelFx::OutCubic(in(0.24f)));
		break;
	case DESTROY: {
		const float k = DuelFx::OutCubic(in(0.12f));
		m.sx = m.sy = 2.0f - k;
		const float shake = std::max(0.0f, 1 - t / 0.4f) * 0.07f;
		m.dx = shake * std::sin(t * 95);
		m.dy = shake * std::cos(t * 83);
		break;
	}
	case ATKUP:
		m.sx = m.sy = 1;
		m.dy = 0.6f * (1 - DuelFx::OutBack(in(0.22f))) - 0.05f * std::sin(t * 9);
		m.sy *= 1 + 0.18f * (1 - in(0.22f));
		break;
	case ATKDOWN:
		m.sx = m.sy = 1;
		m.dy = -0.6f * (1 - DuelFx::OutBack(in(0.22f))) + 0.05f * in(0.7f);
		m.rot = 0.12f * way * in(0.6f);
		break;
	case SHIELD:
		m.sx = 0.2f + 0.8f * DuelFx::OutBack(in(0.24f));
		m.sy = 1;
		break;
	case SUMMON:
		m.rot = -2.4f * (1 - DuelFx::OutCubic(in(0.4f)));
		break;
	case STEAL:
		m.sx = m.sy = 1;
		m.dx = way * 0.9f * (1 - DuelFx::OutBack(in(0.3f)));
		m.sx = way > 0 ? 1.0f : -1.0f; // the arrow points at the thief
		break;
	case CURSE:
	case CONTROL:
		m.rot = (kind == CURSE ? 0.1f : 0.16f) * std::sin(t * 7);
		m.dy = 0.03f * std::sin(t * 5);
		break;
	case GROWTH: {
		const float k = DuelFx::OutBack(in(0.34f));
		m.sx = 0.6f + 0.4f * k;
		m.sy = std::max(0.05f, k);
		m.dy = 0.5f * (1 - m.sy);
		break;
	}
	case GOLD:
		m.sx = std::cos((1 - DuelFx::OutCubic(in(0.45f))) * PI * 3);
		m.sy = 1;
		m.dy = -0.35f * std::sin(in(0.3f) * PI);
		break;
	case SPELL:
		m.rot = -1.5f * (1 - DuelFx::OutCubic(in(0.4f)));
		break;
	case TRAP: { // snaps shut
		const float k = in(0.14f);
		m.sx = 1;
		m.sy = k < 1 ? 1.7f - 1.05f * k * k : 1 - 0.35f * std::exp(-(t - 0.14f) * 14) * std::cos((t - 0.14f) * 34);
		break;
	}
	case FLIP:
		m.sx = -std::cos(DuelFx::OutCubic(in(0.4f)) * PI);
		m.sy = 1;
		break;
	case BANISH:
		m.rot = way * t * 5.5f;
		m.sx = m.sy = 1.7f - 0.7f * DuelFx::OutCubic(in(0.3f));
		break;
	case LOCK: {
		m.sx = m.sy = 1;
		const float k = in(0.2f);
		m.dy = -0.8f * (1 - k * k);
		if(t > 0.2f)
			m.rot = 0.16f * std::exp(-(t - 0.2f) * 7) * std::sin((t - 0.2f) * 38);
		break;
	}
	case RAGE: {
		const float k = 1 + 0.14f * std::sin(std::min(t, 0.5f) * PI / 0.5f);
		m.sx *= k;
		m.sy *= k;
		m.dx = 0.025f * std::sin(t * 80);
		m.dy = 0.02f * std::sin(t * 67 + 1);
		break;
	}
	default:
		break;
	}
	return m;
}
void Icon(Kind kind, float x, float y, float size, const Motion& m, SColor color, SColor edge, float alpha) {
	const int col = kind % ICON_COLS, row = kind / ICON_COLS;
	const float cx = x + m.dx * size, cy = y + m.dy * size;
	for(int layer = 0; layer < 2; layer++) {
		const float v = static_cast<float>(row + (layer ? 0 : ICON_ROWS)) / (2 * ICON_ROWS);
		const float uv[4]{ static_cast<float>(col) / ICON_COLS, v, static_cast<float>(col + 1) / ICON_COLS, v + 1.0f / (2 * ICON_ROWS) };
		Sprite(s_tex[ICONS], cx, cy, size * m.sx, size * m.sy, m.rot, Fade(layer ? color : edge, alpha), false, uv);
	}
}
SColor ColorOf(Kind kind, bool onLight) {
	const SColor c(KIND_COLOR[kind]);
	if(!onLight)
		return c;
	// deeper on paper
	return SColor(255, c.getRed() * 74 / 100, c.getGreen() * 62 / 100, c.getBlue() * 66 / 100);
}
// the band of this interface is light where the text goes
bool OnLight(bool mine) { return SColor(s_look.ink[mine ? 0 : 1]).getAverage() < 128; }

void AddBit(const Bit& b) {
	if(s_bits.size() < 120)
		s_bits.push_back(b);
}
// sparks, embers, petals... around an icon of a kind; size: of the icon in pixels
void Emit(Kind kind, float x, float y, float size, float way, SColor c, bool add) {
	const float a = Rnd(0, 2 * PI), ca = std::cos(a), sa = std::sin(a);
	const float u = size / 100;
	auto rise = [&](Tex tex, float s, float speed, float life, float stretchRot) {
		AddBit({ x + Rnd(-0.42f, 0.42f) * size, y + Rnd(0.1f, 0.45f) * size, Rnd(-12, 12) * u, -speed * u * Rnd(0.6f, 1.2f), 0, life * Rnd(0.7f, 1.2f), s * u, s * 0.3f * u, stretchRot, 0, 0, c, tex, add });
	};
	auto burst = [&](Tex tex, float s, float speed, float life, float gravity, bool light) {
		AddBit({ x + ca * size * 0.3f, y + sa * size * 0.3f, ca * speed * u, sa * speed * u, 0, life * Rnd(0.6f, 1.2f), s * u * Rnd(0.6f, 1.2f), s * 0.3f * u, a, Rnd(-6, 6), gravity * u, c, tex, light });
	};
	switch(kind) {
	case BURN: rise(FLAME, 34, 130, 0.5f, 0); break;
	case HEAL: rise(GLOW, 22, 90, 0.6f, 0); break;
	case GROWTH: rise(STAR, 26, 80, 0.7f, 0); break;
	case ATKUP: rise(SPARK, 34, 190, 0.35f, PI / 2); break;
	case RAGE: rise(FLAME, 30, 150, 0.4f, 0); break;
	case ATKDOWN: AddBit({ x + Rnd(-0.45f, 0.45f) * size, y - 0.3f * size, 0, 150 * u, 0, 0.4f, 30 * u, 10 * u, PI / 2, 0, 0, c, SPARK, add }); break;
	case DESTROY: burst(SHARD, 17, 210, 0.45f, 260, false); break;
	case GOLD: burst(STAR, 34, 90, 0.45f, 60, add); break;
	case CURSE: burst(SMOKE, 60, 40, 0.7f, -40, false); break;
	case STEAL: AddBit({ x + way * Rnd(0.2f, 0.9f) * size, y + Rnd(-0.4f, 0.4f) * size, -way * 260 * u, 0, 0, 0.32f, 40 * u, 12 * u, 0, 0, 0, c, SPARK, add }); break;
	case BANISH: AddBit({ x + ca * size * 0.8f, y + sa * size * 0.8f, -ca * 170 * u, -sa * 170 * u, 0, 0.38f, 30 * u, 8 * u, a, 0, 0, c, SPARK, add }); break;
	case SHIELD:
	case LOCK: burst(SPARK, 24, 130, 0.35f, 0, add); break;
	default: burst(STAR, 30, 80, 0.5f, 0, add); break;
	}
}
void StepBits(float dt) {
	for(size_t i = 0; i < s_bits.size();) {
		auto& b = s_bits[i];
		b.age += dt;
		if(b.age >= b.life) {
			s_bits[i] = s_bits.back();
			s_bits.pop_back();
			continue;
		}
		b.vy += b.gravity * dt;
		b.x += b.vx * dt;
		b.y += b.vy * dt;
		b.rot += b.spin * dt;
		i++;
	}
	s_bitsDrawn = false;
}
void DrawBits() { // between the scene and what must stay readable; once per frame
	if(std::exchange(s_bitsDrawn, true))
		return;
	for(const auto& b : s_bits) {
		const float k = b.age / b.life, s = b.size0 + (b.size1 - b.size0) * k;
		const float w = b.tex == SPARK ? s * 1.6f : s;
		Sprite(s_tex[b.tex], b.x, b.y, w, s, b.rot, Fade(b.color, k < 0.5f ? 1.0f : (1 - k) * 2), b.add);
	}
}

// ------------------------------------------------------------------ the kind of an effect

bool HasAny(const std::wstring& s, std::initializer_list<const wchar_t*> words) {
	return std::any_of(words.begin(), words.end(), [&](const wchar_t* w) { return s.find(w) != std::wstring::npos; });
}
Kind KindOfText(const std::wstring& s) {
	if(HasAny(s, { L" v\u00e0ng", L" gold" })) return GOLD;
	if(HasAny(s, { L"m\u00e3i m\u00e3i", L"for good", L"v\u0129nh vi\u1ec5n +" })) return GROWTH;
	if(HasAny(s, { L"\u0111\u1ed1i th\u1ee7 v\u1ec1 tay b\u1ea1n", L"c\u01b0\u1edbp", L"opponent's hand into yours", L"steal" })) return STEAL;
	if(HasAny(s, { L"quy\u1ec1n \u0111i\u1ec1u khi\u1ec3n", L"take control", L"ch\u1ecbu quy\u1ec1n" })) return CONTROL;
	if(HasAny(s, { L"kh\u00f4ng b\u1ecb ph\u00e1", L"kh\u00f4ng th\u1ec3 b\u1ecb ph\u00e1", L"kh\u00f4ng th\u1ec3 ch\u1ecdn", L"kh\u00f4ng nh\u1eadn s\u00e1t th\u01b0\u01a1ng", L"mi\u1ec5n", L"gi\u1ea3m s\u00e1t th\u01b0\u01a1ng",
		L"cannot be destroyed", L"cannot target", L"take no ", L"unaffected", L"damage you take" })) return SHIELD;
	if(HasAny(s, { L"tr\u1ee5c xu\u1ea5t", L"lo\u1ea1i b\u1ecf", L"banish" })) return BANISH;
	if(HasAny(s, { L"ph\u00e1 h\u1ee7y", L"destroy" })) return DESTROY;
	if(HasAny(s, { L"h\u1ed3i ", L"gain" }) && HasAny(s, { L"lp", L"%" }) && !HasAny(s, { L"atk" })) return HEAL;
	if(HasAny(s, { L"b\u1ea1n m\u1ea5t", L"you lose" })) return CURSE;
	if(HasAny(s, { L"s\u00e1t th\u01b0\u01a1ng", L"m\u1ea5t {v} lp", L"inflict", L"damage" }) || (HasAny(s, { L"m\u1ea5t ", L"lose" }) && HasAny(s, { L" lp" }))) return BURN;
	if(HasAny(s, { L"r\u00fat", L"draw", L"l\u00ean tay", L"to your hand" })) return DRAW;
	if(HasAny(s, { L"tri\u1ec7u h\u1ed3i", L"s\u1ed1ng l\u1ea1i", L"summon", L"comes back" })) return SUMMON;
	if(HasAny(s, { L"atk", L"def" })) return HasAny(s, { L"m\u1ea5t ", L"gi\u1ea3m", L"\u2212", L"lose", L"less" }) ? ATKDOWN : ATKUP;
	if(HasAny(s, { L"l\u1eadt", L"th\u1ebf tr\u1eadn", L"th\u1ebf th\u1ee7", L"flip", L"position" })) return FLIP;
	if(HasAny(s, { L"kh\u00f4ng th\u1ec3", L"cannot" })) return LOCK;
	if(HasAny(s, { L"t\u1ea5n c\u00f4ng", L"attack" })) return RAGE;
	if(HasAny(s, { L"b\u1eaby", L"trap" })) return TRAP;
	if(HasAny(s, { L"ph\u00e9p", L"spell" })) return SPELL;
	return ANY;
}
Kind KindOf(uint32_t code, size_t line, bool modify, const std::wstring& text) {
	static std::unordered_map<uint64_t, Kind> cache; // the texts change from one duel to the next: cleared by Reset()
	if(code == 0) {
		cache.clear();
		return ANY;
	}
	const uint64_t key = (static_cast<uint64_t>(code) << 8) | (modify ? line : 0xff);
	if(const auto it = cache.find(key); it != cache.end())
		return it->second;
	Kind kind = ANY;
	bool known = false;
	if(!modify) { // the lobby names it: str2 of the rule card
		static const wchar_t* const names[KIND_COUNT]{ L"burn", L"heal", L"draw", L"destroy", L"atkup", L"atkdown", L"shield", L"summon", L"steal", L"curse", L"growth", L"gold", L"spell", L"trap", L"flip", L"banish", L"control", L"lock", L"rage", L"any" };
		const std::wstring mark{ gDataManager->GetDesc((static_cast<uint64_t>(code) << 20) | 1, false) };
		if(mark.rfind(L"@fx ", 0) == 0) {
			for(int i = 0; i < KIND_COUNT; i++) {
				if(mark.compare(4, std::wstring::npos, names[i]) == 0) {
					kind = static_cast<Kind>(i);
					known = true;
				}
			}
		}
	}
	if(!known) {
		std::wstring s = text;
		for(auto& c : s) {
			if(c >= L'A' && c <= L'Z')
				c += L'a' - L'A';
		}
		// "when ...: what happens"
		const auto colon = s.find(L": ");
		if(colon != std::wstring::npos)
			kind = KindOfText(s.substr(colon + 1));
		if(kind == ANY)
			kind = KindOfText(s);
	}
	cache[key] = kind;
	return kind;
}

// ------------------------------------------------------------------ the cut-in band

void LayOut(Cut& c, const Area& f, float width, float gem) {
	c.laid = true;
	c.textFont = s_fonts.body;
	c.lines = Wrap(c.textFont, c.text, width);
	if(c.lines.size() > 2) {
		c.textFont = s_fonts.note;
		c.lines = Wrap(c.textFont, c.text, width);
	}
	if(c.lines.size() > 3) {
		c.lines.resize(3);
		c.lines[2] = DuelTheme::Ellipsis(c.textFont, c.lines[2] + L" \x2026\x2026\x2026", static_cast<int>(width));
	}
	c.nameFont = c.lines.size() > 1 ? Fit({ s_fonts.mid, s_fonts.small }, c.name, width - gem) : Fit({ s_fonts.big, s_fonts.mid, s_fonts.small }, c.name, width - gem);
	c.name = DuelTheme::Ellipsis(c.nameFont, c.name, static_cast<int>(width - gem));
}
void DrawCut(Cut& c, float ms) {
	if(!c.Alive())
		return;
	c.age += ms;
	const float gone = (c.age - c.hold - LINGER) / LEAVE;
	if(gone >= 1) {
		c.age = -1;
		return;
	}
	const auto f = Field();
	const float u = f.u;
	const int side = c.mine ? 0 : 1;
	const float way = c.mine ? 1.0f : -1.0f; // it runs this way
	const float t = c.age / 1000;
	const float leave = std::max(0.0f, gone);
	const float slide = Moves() && c.fresh ? DuelFx::OutCubic(c.age / SLIDE) : 1.0f;
	const float swap = Moves() ? DuelFx::OutCubic((c.age - (c.fresh ? 50.0f : 0.0f)) / 130.0f) : 1.0f; // the content
	const float alpha = Moves() ? 1.0f - leave * leave : (1.0f - leave) * std::min(1.0f, c.age / 80.0f);
	const float cy = mainGame->ResizeY(318.0f) + way * 34 * u;
	const float kick = Moves() && !c.fresh ? 0.07f * (1 - std::min(1.0f, c.age / 120.0f)) : 0.0f;
	const float h = 152 * u * (1 - 0.9f * leave * leave + kick);
	const float width = f.x1 - f.x0 + 4 * u;
	const float shift = (1 - slide) * width * way;
	if(ms > 0 && slide >= 1 && c.spawn < 0)
		c.spawn = 0;

	// the strip: slides out of the card panel or in from the right edge
	{
		float x0 = f.x0 - 4 * u - shift, x1 = x0 + width;
		float u0 = c.mine ? 0.0f : 1.0f, u1 = 1 - u0;
		auto clip = [&](float& x, float& tc, float ox, float otc, float limit, bool below) {
			if(below ? x < limit : x > limit) {
				tc += (otc - tc) * (limit - x) / (ox - x);
				x = limit;
			}
		};
		clip(x0, u0, x1, u1, f.x0, true);
		if(x1 > x0) {
			const SColor w = Fade(0xffffffff, alpha);
			Quad(s_tex[c.mine ? T_BAND : T_BAND_FOE], { { x0, cy - h / 2 }, { x1, cy - h / 2 }, { x0, cy + h / 2 }, { x1, cy + h / 2 } }, { u0, 0, u1, 1 }, { w, w, w, w }, false);
		}
	}
	const bool light = OnLight(c.mine);
	const SColor color = ColorOf(c.kind, light), ink(s_look.ink[side]), sub(s_look.sub[side]), edge(s_look.edge[side]);
	const bool add = !light;
	const float in = std::min(1.0f, swap * 1.2f) * alpha;
	const float pic = (c.mine ? f.x0 + 100 * u : f.x1 - 100 * u) - way * (1 - swap) * 60 * u;

	// a gleam runs over the strip
	if(Moves() && c.age < 330 && !s_look.paper) {
		const float k = c.age / 330, gx = (c.mine ? f.x0 : f.x1) + way * k * width, half = 46 * u;
		const SColor none(0, 255, 255, 255), glow = Fade(SColor(light ? 150 : 95, 255, 255, 255), (1 - k) * alpha);
		const float lean = 24 * u, hh = 53 * u;
		const float a0 = std::max(f.x0, gx - half), a1 = std::max(f.x0, gx), a2 = std::max(f.x0, gx + half);
		Shape({ { a0 + lean, cy - hh }, { a1 + lean, cy - hh }, { a0 - 0, cy + hh }, { a1, cy + hh } }, { none, glow, none, glow });
		Shape({ { a1 + lean, cy - hh }, { a2 + lean, cy - hh }, { a1, cy + hh }, { a2, cy + hh } }, { glow, none, glow, none });
	}
	// light of the effect's colour behind the picture
	if(Moves()) {
		const float flash = 1 - std::min(1.0f, c.age / 260.0f);
		Sprite(GLOW, pic, cy, (210 + 130 * flash) * u, 0, Fade(color, (light ? 0.5f : 0.62f) * in), add);
		if(Full())
			Sprite(BURST, pic, cy, (178 + 60 * flash) * u, way * s_clock * 0.9f, Fade(color, (light ? 0.42f : 0.5f) * in), add);
		const float ring = std::min(1.0f, c.age / 300.0f);
		if(ring < 1)
			Sprite(RING, pic, cy, (70 + 190 * DuelFx::OutCubic(ring)) * u, 0, Fade(light ? color : SColor(0xffffffff), (1 - ring) * in), add);
		c.spawn -= ms;
		while(c.spawn <= 0 && leave <= 0 && c.age > 40) {
			c.spawn += Full() ? 26.0f : 90.0f;
			Emit(c.kind, pic, cy, 118 * u, way, color, add && c.kind != DESTROY && c.kind != CURSE);
		}
	}
	const float room = 1 - 0.75f * leave;
	auto* card = c.modify ? mainGame->imageManager.GetTextureCard(c.code, imgType::ART) : nullptr;
	if(card) {
		// the card's own art in a leaning frame that breaks out of the strip
		const float hw = 70 * u, hh = 64 * u * room, lean = 13 * u;
		auto frame = [&](float grow, SColor top, SColor bottom) {
			const float g = grow * u;
			Shape({ { pic - hw + lean - g, cy - hh - g }, { pic + hw + lean + g, cy - hh - g }, { pic - hw - lean - g, cy + hh + g }, { pic + hw - lean + g, cy + hh + g } }, { top, top, bottom, bottom });
		};
		frame(6, Fade(edge, in), Fade(edge, in));
		frame(4, Fade(color, in), Fade(Mix(color, SColor(0xff000000), 0.35f), in));
		const float zoom = 0.06f + 0.05f * std::min(1.0f, c.age / 900.0f);
		const float aw = ART[2] - ART[0], ah = ART[3] - ART[1];
		// a leaning window onto an upright picture
		const float l = lean / (2 * hw + 2 * lean);
		const float x0 = ART[0] + aw * zoom, x1 = ART[2] - aw * zoom, y0 = ART[1] + ah * (zoom + 0.02f), y1 = ART[3] - ah * (zoom + 0.06f), dx = (x1 - x0) * 2 * l;
		irr::video::S3DVertex v[4];
		const P p[4]{ { pic - hw + lean, cy - hh }, { pic + hw + lean, cy - hh }, { pic - hw - lean, cy + hh }, { pic + hw - lean, cy + hh } };
		const float tu[4]{ x0 + dx, x1, x0, x1 - dx };
		for(int i = 0; i < 4; i++) {
			ToScreen(v[i], p[i].x, p[i].y);
			v[i].TCoords.set(tu[i], i < 2 ? y0 : y1);
			v[i].Color = Fade(0xffffffff, in);
		}
		static constexpr irr::u16 idx[6]{ 0, 1, 2, 3, 2, 1 };
		Submit(card, v, 4, idx, 2, false);
		DrawBits();
		Icon(c.kind, pic + way * 62 * u, cy + 44 * u * room, 58 * u, MotionOf(c.kind, t, way), color, edge, in);
	} else {
		DrawBits();
		Icon(c.kind, pic, cy, 142 * u * room, MotionOf(c.kind, t, way), color, edge, in);
	}
	// name and effect, next to the picture
	const float inner = c.mine ? f.x0 + 196 * u : f.x1 - 196 * u, tip = std::max(100 * u, 0.15f * width), outer = c.mine ? f.x1 - tip : f.x0 + tip; // the strip is stretched to the width, its tip too
	const float gem = c.look >= 0 && s_tex[GEM_TIER] ? 40 * u : 0; // in front of the name
	const float room2 = std::fabs(outer - inner);
	if(!c.laid)
		LayOut(c, f, room2, gem);
	const float textAlpha = in * (1 - leave);
	const int align = c.mine ? -1 : 1;
	const float glide = way * (1 - swap) * 90 * u;
	const float lineH = Height(c.textFont) * 0.98f, nameH = Height(c.nameFont) * 0.94f;
	const float all = nameH + (c.lines.empty() ? 0 : 4 * u + lineH * c.lines.size());
	float y = cy - all / 2 + nameH / 2 - (c.lines.size() > 1 ? 2 * u : 0);
	const bool rim = !light && std::abs(static_cast<int>(ink.getAverage()) - static_cast<int>(edge.getAverage())) > 90;
	if(gem > 0) {
		const float uv[4]{ static_cast<float>(c.look) / GEM_CELLS, 0, static_cast<float>(c.look + 1) / GEM_CELLS, 1 };
		Sprite(s_tex[GEM_TIER], inner - glide + way * 16 * u, y, 34 * u, 34 * u, 0, Fade(0xffffffff, textAlpha), false, uv);
	}
	Text(c.nameFont, c.name, inner - glide + way * gem, y, align, Fade(ink, textAlpha), Fade(edge, textAlpha), rim ? 1.6f * u : 0);
	y += nameH / 2 + 4 * u + lineH / 2;
	for(const auto& line : c.lines) {
		Text(c.textFont, line, inner - glide * 1.6f, y, align, Fade(sub, textAlpha), 0, 0);
		y += lineH;
	}
}

// ------------------------------------------------------------------ summons

void DrawArrival(float ms) {
	auto& a = s_arrival;
	if(a.age < 0)
		return;
	a.age += ms;
	if(a.age >= a.total) {
		a.age = -1;
		return;
	}
	const auto f = Field();
	const float u = f.u, p = a.age / a.total;
	const float cx = (f.x0 + f.x1) / 2, cy = mainGame->ResizeY(300.0f), ground = cy + 108 * u;
	const auto& style = DuelFx::GetStyle();
	const bool paper = s_look.paper, add = !paper;
	const SColor accent = paper ? SColor(0xff0a0a0a) : [&] {
		switch(a.style) {
		case TRIBUTE: return SColor(0xffffcf58);
		case FUSION: return SColor(0xffa470ff);
		case RITUAL: return SColor(0xff56b4ff);
		default: return SColor(0xffff6a3a);
		}
	}();
	const SColor second = paper ? SColor(style.theirs) : a.style == FUSION ? SColor(0xff4fe0ff) : a.style == STRONG ? SColor(0xffffd070) : SColor(0xffffffff);
	const float out = Smooth(Step(a.brief ? 0.7f : 0.86f, 1, p));      // everything goes back into the card on the field
	const float dark = Smooth(Step(0, a.brief ? 0.12f : 0.14f, p)) * (1 - out);
	SColor back(s_look.back);
	if(a.brief)
		back = Fade(back, paper ? 0.8f : 0.6f);
	s_driver->draw2DRectangle(Fade(back, dark), irr::core::recti(static_cast<int>(f.x0), 0, static_cast<int>(f.x1), static_cast<int>(f.y1)));

	const float rise = a.brief ? Step(0.0f, 0.3f, p) : a.style == STRONG ? Step(0.12f, 0.34f, p) : Step(0.16f, 0.5f, p);
	const float hit = a.brief ? 0.2f : a.style == STRONG ? 0.31f : 0.48f; // the monster stands
	const float circle = DuelFx::OutBack(Step(0, a.brief ? 0.25f : 0.3f, p));
	const float spin = s_clock * (a.style == FUSION ? 5.0f : 1.4f);
	const float shown = dark;
	auto at = [&](Tex tex, float x, float y, float size, float rot, SColor c, float alpha, float squash = 1.0f) { Sprite(tex, x, y, size * u, rot, Fade(c, alpha), add, squash); };

	// focus lines
	if(Moves() && (a.style == STRONG || paper) && p > hit * 0.6f)
		Sprite(s_tex[FOCUS], cx, cy, f.x1 - f.x0, (f.y1 - f.y0) * 1.1f, 0, Fade(paper ? SColor(0xff0a0a0a) : accent, (paper ? 0.9f : 0.45f) * shown * Step(hit * 0.6f, hit, p)), add);
	// the circle: on the ground under a tribute, upright behind the others
	switch(a.style) {
	case TRIBUTE:
		at(GLOW, cx, ground, 620 * circle, 0, accent, 0.5f * shown, 0.36f);
		at(C_TRIBUTE, cx, ground, 470 * circle, spin, accent, shown, 0.36f);
		if(Moves()) {
			for(int i = 0; i < 3; i++) { // the tributes turn into light
				const float px = cx + (i - 1) * 118 * u * (1 - 0.7f * rise), k = Step(0.06f, 0.2f, p) * (1 - Step(0.42f, 0.6f, p));
				const float bh = 420 * u;
				Sprite(s_tex[BEAM], px, ground - bh / 2, (i == 1 ? 150 : 84) * u, bh, 0, Fade(accent, k * 0.85f), add);
			}
		}
		break;
	case FUSION:
		at(GLOW, cx, cy, 640 * circle, 0, accent, 0.45f * shown);
		at(C_FUSION, cx, cy, (460 - 60 * rise) * circle, spin, accent, shown);
		at(C_FUSION, cx, cy, 300 * circle, spin * 1.7f + 1, second, 0.8f * shown);
		if(Moves() && p < hit) {
			const float k = Smooth(p / hit), r = 210 * u * (1 - k) + 4 * u; // the materials run into each other
			for(int i = 0; i < 2; i++) {
				const float w = k * 9 + i * PI;
				at(GLOW, cx + std::cos(w) * r, cy + std::sin(w) * r * 0.8f, 120 + 60 * k, 0, i ? second : accent, shown);
				at(STAR, cx + std::cos(w) * r, cy + std::sin(w) * r * 0.8f, 110, w, SColor(paper ? 0xff0a0a0a : 0xffffffff), shown);
			}
		}
		break;
	case RITUAL:
		at(GLOW, cx, ground, 620 * circle, 0, accent, 0.5f * shown, 0.36f);
		at(C_RITUAL, cx, cy - 10 * u, 440 * circle, -spin * 0.7f, accent, 0.55f * shown);
		at(C_RITUAL, cx, ground, 460 * circle, spin, accent, shown, 0.36f);
		if(Moves()) {
			const float bh = 560 * u, k = Step(0.1f, 0.26f, p) * (1 - 0.7f * Step(0.5f, 0.7f, p));
			Sprite(s_tex[BEAM], cx, ground - bh / 2, 260 * u * (0.7f + 0.3f * k), bh, 0, Fade(accent, k * 0.8f), add);
			for(int i = 0; i < 6; i++) { // candles light up one after the other
				const float w = i * PI / 3 + 0.5f, lit = Step(0.05f + i * 0.03f, 0.1f + i * 0.03f, p);
				const float fx = cx + std::cos(w) * 214 * u, fy = ground + std::sin(w) * 78 * u;
				const float flick = 1 + 0.12f * std::sin(s_clock * 27 + i * 2);
				at(GLOW, fx, fy - 14 * u, 90, 0, second, 0.4f * lit * shown);
				Sprite(s_tex[FLAME], fx, fy - 18 * u * flick, 26 * u, 46 * u * flick, 0, Fade(paper ? SColor(style.theirs) : SColor(0xffbfe6ff), lit * shown), add);
			}
		}
		break;
	case STRONG: {
		const float slam = a.brief ? 1.0f : 2.3f - 1.3f * DuelFx::OutCubic(Step(0, 0.26f, p));
		at(GLOW, cx, cy, 660, 0, accent, 0.5f * shown);
		at(C_POWER, cx, cy - 6 * u, 450 * slam, spin * 0.8f, accent, 0.95f * shown);
		if(Full() && !a.brief && p > hit && p < hit + 0.2f) {
			const float k = 1 - (p - hit) / 0.2f;
			for(int i = -1; i <= 1; i += 2) {
				const float uv[4]{ i > 0 ? 0.0f : 1.0f, 0, i > 0 ? 1.0f : 0.0f, 1 };
				Sprite(s_tex[BOLT], cx + i * 205 * u, cy - 40 * u, 120 * u, 520 * u, i * 0.12f, Fade(second, k * k), add, uv);
			}
		}
		break;
	}
	}
	if(!a.struck && p >= hit) {
		a.struck = true;
		if(!a.brief)
			DuelFx::Shake(a.style == STRONG ? 0.7f : 0.45f);
		if(Moves()) {
			for(int i = 0, n = Full() ? (a.brief ? 12 : 30) : 8; i < n; i++) {
				const float w = Rnd(0, 2 * PI), v = Rnd(180, 520) * u;
				AddBit({ cx + std::cos(w) * 90 * u, cy + std::sin(w) * 90 * u, std::cos(w) * v, std::sin(w) * v, 0, Rnd(0.3f, 0.6f), Rnd(18, 40) * u, 4 * u, w, 0, 0, i % 3 ? accent : second, i % 2 ? SPARK : STAR, add });
			}
		}
	}
	// the monster
	{
		const float size = (a.brief ? 250 : 312) * u;
		float x = cx, y = cy - 8 * u, w = size, h = size, rot = 0, alpha = 1, cut = 1e6f;
		if(!Moves())
			alpha = std::min(1.0f, a.age / 120);
		else if(a.brief)
			w = h = size * (0.6f + 0.4f * DuelFx::OutBack(rise)), alpha = rise;
		else if(a.style == FUSION) { // out of the whirl
			const float k = DuelFx::OutBack(Step(0.36f, 0.56f, p));
			w = h = size * std::max(0.02f, k);
			rot = -2.6f * (1 - DuelFx::OutCubic(Step(0.36f, 0.56f, p)));
			alpha = Step(0.36f, 0.42f, p);
		} else if(a.style == STRONG) { // crashes into the picture
			w = h = size * (2.1f - 1.1f * DuelFx::OutCubic(rise));
			alpha = std::min(1.0f, rise * 2);
		} else { // rises out of its card on the ground
			const float k = DuelFx::OutCubic(rise);
			y = ground + size / 2 - (ground + size / 2 - y) * k;
			cut = ground + 60 * u * k + 4 * u;
			// the card itself, lying in the circle
			if(auto* card = mainGame->imageManager.GetTextureCard(a.code, imgType::ART)) {
				const float ca = Step(0.04f, 0.14f, p) * (1 - Step(0.5f, 0.62f, p)), tw = 50 * u, bw = 66 * u, ch = 44 * u;
				const SColor c = Fade(0xffffffff, ca);
				if(ca > 0)
					Quad(card, { { cx - tw, ground - ch }, { cx + tw, ground - ch }, { cx - bw, ground + ch }, { cx + bw, ground + ch } }, WHOLE, { c, c, c, c }, false);
			}
			alpha = std::min(1.0f, rise * 4);
		}
		const float slow = 1 + 0.05f * Step(hit, 1, p);
		w *= slow;
		h *= slow;
		if(out > 0) { // and into its zone
			const auto zone = mainGame->smgr->getSceneCollisionManager()->getScreenCoordinatesFrom3DPosition({ a.x, a.y, 0.0f }, mainGame->camera);
			x += (zone.X - x) * out * out;
			y += (zone.Y - y) * out * out;
			w *= 1 - 0.8f * out;
			h *= 1 - 0.8f * out;
			alpha *= 1 - out * out * out;
		}
		if(Moves() && rise > 0.1f)
			at(GLOW, x, y, w / u * 1.5f, 0, accent, (paper ? 0.16f : 0.5f) * alpha);
		SoftArt(a.code, x, y, w, h, rot, alpha, cut);
		const float flash = Step(hit - 0.02f, hit, p) * (1 - Step(hit, hit + 0.16f, p));
		if(Moves() && flash > 0 && !paper) {
			at(GLOW, cx, cy, 900, 0, SColor(0xffffffff), flash * 0.85f);
			at(RING, cx, cy, 200 + 560 * Step(hit, hit + 0.16f, p), 0, second, flash);
		}
	}
	DrawBits();
	// the name, large, across the lower part
	{
		const float k = DuelFx::OutCubic(Step(hit - 0.04f, hit + 0.1f, p)), alpha = std::min(k * 1.4f, 1.0f) * (1 - Step(0, 0.7f, out));
		const float y = cy + (a.brief ? 158 : 198) * u, way = a.player == 0 ? 1.0f : -1.0f;
		const SColor ink = paper ? SColor(0xff0a0a0a) : SColor(0xffffffff), edge = paper ? SColor(0xffffffff) : SColor(0xff0a0608);
		auto* font = Fit({ a.brief ? s_fonts.big : s_fonts.huge, s_fonts.big, s_fonts.mid, s_fonts.small }, a.name, f.x1 - f.x0 - 60 * u);
		const float half = std::min((f.x1 - f.x0) / 2, Width(font, a.name) / 2.0f + 120 * u), dx = way * (k - 1) * 160 * u;
		// calm ground for the letters, and a stroke of light or a brush stroke under them
		if(!a.brief)
			Sprite(s_tex[GLOW], cx, y + 4 * u, 2.5f * half, 250 * u, 0, Fade(paper ? SColor(0xffffffff) : SColor(0xff060406), alpha), false);
		Sprite(s_tex[SPARK], cx + dx * 0.4f, y + 2 * u, 2 * half * (0.4f + 0.6f * k), 130 * u, 0, Fade(paper ? SColor(0xffffffff) : Mix(accent, SColor(0xff000000), 0.45f), alpha * 0.95f), false);
		Sprite(s_tex[SPARK], cx - dx, y + Height(font) * 0.52f, 2 * half * k, 16 * u, 0, Fade(paper ? SColor(style.theirs) : accent, alpha), add);
		Text(font, a.name, cx + dx, y, 0, Fade(ink, alpha), Fade(edge, alpha), 2.4f * u);
		if(!a.brief) {
			Text(s_fonts.small, a.label, cx - dx * 0.6f, y - Height(font) * 0.5f - 13 * u, 0, Fade(paper ? SColor(style.theirs) : Mix(accent, SColor(0xffffffff), 0.62f), alpha), Fade(edge, alpha), 1.8f * u);
			Text(s_fonts.small, a.stats, cx + dx * 0.6f, y + Height(font) * 0.5f + 15 * u, 0, Fade(ink, alpha), Fade(edge, alpha), 1.8f * u);
		}
	}
}

// ------------------------------------------------------------------ the toss before a duel

// a coin turned by angle around an axis in the plane of the screen, which leans by lean; 0 shows the heads, PI the tails
void Coin(float x, float y, float d, float angle, float lean, float alpha) {
	const float c = std::cos(angle), s = std::sin(angle), tall = std::fabs(c);
	const P along{ std::cos(lean), std::sin(lean) }, across{ -along.y, along.x };
	const float thick = 0.11f * d * std::fabs(s), way = s * c >= 0 ? 1.0f : -1.0f;
	auto disc = [&](Tex tex, float off, float k, SColor color) {
		P p[4];
		for(int i = 0; i < 4; i++) {
			const float dx = (i & 1 ? 0.5f : -0.5f) * d, dy = (i >> 1 ? 0.5f : -0.5f) * d * k + off;
			p[i] = { x + along.x * dx + across.x * dy, y + along.y * dx + across.y * dy };
		}
		Quad(s_tex[tex], p, WHOLE, { color, color, color, color }, false);
	};
	auto grey = [&](float k) {
		const auto v = static_cast<irr::u32>(255 * k);
		return Fade(SColor(255, v, v, v), alpha);
	};
	const int layers = std::clamp(static_cast<int>(thick / 1.1f), 0, 24); // the rim is a stack of discs
	for(int i = layers; i > 0; i--)
		disc(COIN_EDGE, way * thick * (static_cast<float>(i) / layers - 0.5f), std::max(tall, 0.04f), grey(0.72f + 0.28f * (1 - static_cast<float>(i) / layers)));
	disc(c >= 0 ? COIN_HEADS : COIN_TAILS, -way * thick / 2, tall, grey(s_look.paper ? 1.0f : 0.58f + 0.42f * tall));
}
void DrawToss(float ms) {
	auto& toss = s_toss;
	if(!toss.Alive())
		return;
	toss.age += ms;
	if(toss.verdict)
		toss.said += ms;
	if(toss.leave >= 0 && (toss.leave += ms) >= COIN_OUT) {
		toss = Toss{};
		return;
	}
	namespace T = DuelTheme;
	const bool isVi = CampaignMode::GetLanguage() != "en", moves = Moves(), add = Additive();
	const float after = toss.age - COIN_LANDS, out = std::max(0.0f, toss.leave / COIN_OUT);
	const float in = DuelFx::OutCubic(toss.age / COIN_IN), alpha = in * (1 - out);
	const SColor side = T::Get(toss.heads ? T::MINE : T::FOE), light(toss.heads ? DuelFx::GetStyle().mine : DuelFx::GetStyle().theirs);
	if(!toss.thrown && toss.age >= COIN_SOUND) {
		toss.thrown = true;
		gSoundManager->PlaySoundEffect(SoundManager::SFX::COIN);
	}

	// the box stands on the place of the window that asks for the choice
	const auto choice = mainGame->ResizeWin(530, 338, 800, 473);
	const float u = choice.getWidth() / 270.0f;
	const float thump = moves && after > 0 ? 6 * u * std::exp(-after / 80) * std::cos(after / 30) : 0.0f;
	const float x0 = static_cast<float>(choice.UpperLeftCorner.X), x1 = static_cast<float>(choice.LowerRightCorner.X), cx = (x0 + x1) / 2;
	const float y1 = choice.UpperLeftCorner.Y - 6 * u + thump - ((1 - in) * 18 + out * 10) * u, y0 = y1 - 182 * u;
	auto rect = [](float left, float top, float right, float bottom) {
		return irr::core::recti(static_cast<int>(std::lround(left)), static_cast<int>(std::lround(top)), static_cast<int>(std::lround(right)), static_cast<int>(std::lround(bottom)));
	};
	const auto box = rect(x0, y0, x1, y1), header = rect(x0, y0, x1, y0 + 26 * u);
	if(!mainGame->wFTSelect->isVisible()) // that window brings its own
		s_driver->draw2DRectangle(Fade(T::Get(T::SCRIM), alpha), mainGame->Resize(302, 0, 1024, 640));
	if(T::Active()) {
		const SColor tint = Fade(0xffffffff, alpha);
		T::Draw(T::PANEL, box, nullptr, tint);
		T::Draw(T::HEADER, header, nullptr, tint);
	} else { // like the frames of the other windows in Game::DrawSpec
		auto two = [&](const irr::core::recti& r, irr::u32 top, irr::u32 bottom) {
			s_driver->draw2DRectangle(r, Fade(top, alpha), Fade(top, alpha), Fade(bottom, alpha), Fade(bottom, alpha));
		};
		two(box, 0xf41e1710, 0xf80e0b08);
		two(header, 0xf5422e14, 0xf5261a0c);
		s_driver->draw2DRectangle(Fade(0xffd6ad54, alpha), irr::core::recti(header.UpperLeftCorner.X, header.LowerRightCorner.Y - 1, header.LowerRightCorner.X, header.LowerRightCorner.Y));
		s_driver->draw2DRectangleOutline(box, Fade(0xffe6bd64, alpha));
		s_driver->draw2DRectangleOutline(irr::core::recti(box.UpperLeftCorner.X + 1, box.UpperLeftCorner.Y + 1, box.LowerRightCorner.X - 1, box.LowerRightCorner.Y - 1), Fade(0xff7a5c24, alpha));
	}
	T::DrawFit({ mainGame->guiFont, mainGame->adFont }, isVi ? L"TUNG \u0110\u1ed2NG XU" : L"COIN TOSS", header, T::Get(T::HEADER_TEXT, alpha));

	// which side stands for whom
	const float body = y0 + 26 * u;
	auto legend = [&](bool heads) {
		const bool won = after >= 0 && heads == toss.heads, lost = after >= 0 && !won;
		const float fade = alpha * (lost ? 1 - 0.68f * Smooth(after / 200) : 1.0f);
		const float pop = won && moves ? 0.45f * std::exp(-after / 110) : 0.0f, x = heads ? x0 + 47 * u : x1 - 47 * u;
		const SColor color = T::Get(heads ? T::MINE : T::FOE);
		if(won)
			Sprite(GLOW, x, body + 34 * u, 92 * u, 0, Fade(heads ? DuelFx::GetStyle().mine : DuelFx::GetStyle().theirs, 0.5f * fade), add);
		Coin(x, body + 34 * u, 36 * u * (1 + pop), heads ? 0 : PI, 0, fade);
		const std::wstring name = heads ? (isVi ? L"NG\u1eecA" : L"HEADS") : (isVi ? L"\u00daP" : L"TAILS");
		const std::wstring what = heads ? (isVi ? L"b\u1ea1n ch\u1ecdn" : L"you choose") : (isVi ? L"\u0111\u1ecbch ch\u1ecdn" : L"foe chooses");
		Text(Fit({ s_fonts.small, s_fonts.body, s_fonts.note }, name, 82 * u), name, x, body + 66 * u, 0, Fade(color, fade), 0, 0);
		Text(Fit({ s_fonts.note }, what, 86 * u), what, x, body + 85 * u, 0, T::Get(T::BODY, fade), 0, 0);
	};
	legend(true);
	legend(false);

	// who chooses, then what the opponent chose
	{
		const float y = y1 - 24 * u, room = x1 - x0 - 20 * u;
		if(after < 0) {
			const std::wstring ask = isVi ? L"Ai \u0111\u01b0\u1ee3c ch\u1ecdn l\u01b0\u1ee3t?" : L"Who picks the turn order?";
			Text(Fit({ s_fonts.body, s_fonts.note }, ask, room), ask, cx, y, 0, T::Get(T::BODY, 0.85f * alpha), 0, 0);
		} else {
			const float k = DuelFx::OutCubic((toss.verdict ? toss.said : after) / 180), half = room / 2 * (moves ? 0.35f + 0.65f * k : 1.0f), hh = 15 * u;
			const auto& style = DuelFx::GetStyle();
			const SColor glow = toss.verdict ? SColor(toss.first ? style.mine : style.theirs) : light;
			const SColor mid = Fade(glow, (s_look.paper ? 0.22f : 0.34f) * alpha), none = Fade(glow, 0);
			Shape({ { cx - half, y - hh }, { cx, y - hh }, { cx - half, y + hh }, { cx, y + hh } }, { none, mid, none, mid });
			Shape({ { cx, y - hh }, { cx + half, y - hh }, { cx, y + hh }, { cx + half, y + hh } }, { mid, none, mid, none });
			auto line = [&](const std::wstring& foe) -> std::wstring {
				if(toss.verdict)
					return toss.first ? (isVi ? L"B\u1ea1n \u0111i tr\u01b0\u1edbc" : L"You go first") : foe + (isVi ? L" \u0111i tr\u01b0\u1edbc" : L" goes first");
				if(toss.heads)
					return isVi ? L"Ng\u1eeda! B\u1ea1n \u0111\u01b0\u1ee3c ch\u1ecdn" : L"Heads! You choose";
				return (isVi ? L"\u00dap! " : L"Tails! ") + foe + (isVi ? L" \u0111\u01b0\u1ee3c ch\u1ecdn" : L" chooses");
			};
			auto text = line(toss.foe);
			auto* font = Fit({ s_fonts.small, s_fonts.body, s_fonts.note }, text, room);
			if(Width(font, text) > room)
				text = line(T::Ellipsis(font, toss.foe, static_cast<int>(room) - Width(font, line(L""))));
			const SColor ink = toss.verdict ? T::Get(toss.first ? T::MINE : T::FOE) : side;
			Text(font, text, cx, y + (moves ? (1 - k) * 12 * u : 0), 0, Fade(ink, alpha * k), 0, 0);
		}
	}

	// the coin: pressed down, thrown up at the viewer, back in the box with a second hop
	const float rest = body + 54 * u, p = std::clamp((toss.age - COIN_THROW) / (COIN_LANDS - COIN_THROW), 0.0f, 1.0f);
	const float turns = PI * (toss.heads ? 0 : 1) + 2 * PI * (moves ? 4 : toss.heads ? 1 : 0);
	float high = 0, angle, lean = 0, y = rest, d = 88 * u;
	if(moves) {
		high = 4 * p * (1 - p);
		angle = turns * (0.75f * p + 0.25f * (1 - (1 - p) * (1 - p)));
		lean = 0.32f * std::sin(PI * p);
		y -= 100 * u * high;
		d *= 1 + 0.5f * high;
		if(const float press = Step(COIN_IN, COIN_THROW, toss.age); press > 0 && press < 1) {
			d *= 1 - 0.08f * std::sin(PI * press);
			y += 5 * u * std::sin(PI * press);
		}
		if(after > 0) {
			const float hop = std::min(1.0f, after / 170);
			y -= 11 * u * std::sin(PI * hop);
			angle += 0.55f * std::exp(-after / 130) * std::sin(after / 32);
		}
	} else
		angle = turns * Smooth(p);
	Sprite(GLOW, cx + (3 + 14 * high) * u, rest + (8 + 30 * high) * u, (118 - 16 * high) * u, 0, Fade(0xff000000, (0.6f - 0.36f * high) * alpha), false);
	if(after >= 0) {
		const float flash = moves ? 1 - std::min(1.0f, after / 260) : 0.0f, beat = moves ? 0.5f + 0.5f * std::sin(toss.age / 260) : 1.0f;
		Sprite(GLOW, cx, rest, (150 + 90 * flash) * u, 0, Fade(light, (0.42f + 0.12f * beat + 0.4f * flash) * alpha), add);
		if(Full())
			Sprite(BURST, cx, rest, (132 + 70 * flash) * u, toss.age / 1600, Fade(light, (0.34f + 0.5f * flash) * alpha), add);
	}
	Coin(cx, y, d, angle, lean, alpha);
	if(!toss.landed && after >= 0) {
		toss.landed = true;
		if(moves) {
			DuelFx::Shake(0.3f);
			for(int i = Full() ? 18 : 6; i > 0; i--) {
				const float a = Rnd(0, 2 * PI), v = Rnd(120, 330) * u;
				AddBit({ cx + std::cos(a) * 40 * u, rest + std::sin(a) * 40 * u, std::cos(a) * v, std::sin(a) * v, 0, Rnd(0.25f, 0.6f), Rnd(16, 34) * u, 5 * u, a, 0, 190 * u, light, i % 3 ? SPARK : STAR, add });
			}
		}
	}
	DrawBits();
	if(moves && after >= 0) {
		if(after < 340)
			Sprite(RING, cx, rest, (84 + 120 * DuelFx::OutCubic(after / 340)) * u, 0, Fade(light, (1 - after / 340) * alpha), add);
		if(const float gleam = Step(130, 560, after); gleam > 0 && gleam < 1) // its edge catches the light
			Sprite(STAR, cx + 27 * u, y - 30 * u, 62 * u * std::sin(PI * gleam), gleam * 1.6f, Fade(s_look.paper ? light : SColor(0xffffffff), alpha), add);
	}
}

} // namespace

// ------------------------------------------------------------------ interface

void Setup(irr::video::IVideoDriver* driver, const Look& look, const irr::io::path& dir, const irr::io::path& fallbackDir) {
	s_driver = driver;
	s_look = look;
	for(int i = 0; i < TEX_COUNT; i++) {
		auto path = dir + TEX_NAMES[i] + ".png";
		s_tex[i] = driver->getTexture(path);
		if(!s_tex[i]) {
			path = fallbackDir + TEX_NAMES[i] + ".png";
			s_tex[i] = driver->getTexture(path);
		}
		if(i == DIGITS && s_tex[i]) {
			if(auto* img = driver->createImageFromFile(path)) {
				ReadGlyphs(img);
				img->drop();
			} else
				s_tex[i] = nullptr;
		}
	}
	Reset();
}
void Reset() { // the toss goes on: the duel starts while it still shows the choice
	s_cut = s_leaving = Cut{};
	s_arrival = Arrival{};
	s_seen.clear();
	s_bits.clear();
	s_quiet = s_countAge = s_chainPop = s_chainEnd = 10000;
	s_row = s_chain = s_counter = 0;
	s_count[0] = s_count[1] = 0;
	KindOf(0, 0, false, L"");
}

int Activate(uint32_t code, size_t line, bool mine, bool modify, int look, const std::wstring& name, const std::wstring& text) {
	const bool behind = s_cut.Alive() || s_quiet < 700;
	s_row = behind ? s_row + 1 : 0;
	const int frames = s_row == 0 ? 36 : s_row < 8 ? 15 : 9;
	Cut c;
	c.code = code;
	c.kind = KindOf(code, line, modify, text);
	c.mine = mine;
	c.modify = modify;
	c.look = look;
	c.name = name;
	c.text = text;
	c.age = 0;
	c.hold = frames * FRAME;
	c.fresh = !(s_cut.Alive() && s_cut.mine == mine);
	if(c.fresh && s_cut.Alive()) { // the other side answers: its band covers this one
		s_leaving = s_cut;
		s_leaving.age = std::max(s_leaving.age, s_leaving.hold + LINGER);
	}
	s_cut = std::move(c);
	s_quiet = 0;
	return frames;
}
int Summon(uint32_t code, SummonHow how, int player, float x, float y) {
	const auto* cd = gDataManager->GetCardData(code);
	if(!cd || !Moves())
		return 0;
	Arrival a;
	if(cd->type & TYPE_FUSION)
		a.style = FUSION;
	else if(cd->type & TYPE_RITUAL)
		a.style = RITUAL;
	else if(how == NORMAL_SUMMON && cd->level >= 5)
		a.style = TRIBUTE;
	else if(cd->attack >= 2500)
		a.style = STRONG;
	else
		return 0;
	const bool isVi = CampaignMode::GetLanguage() != "en";
	a.code = code;
	a.how = how;
	a.player = player;
	a.x = x;
	a.y = y;
	a.age = 0;
	a.brief = !s_seen.insert(code).second || !Full();
	a.total = (a.brief ? 30 : 72) * FRAME;
	a.name = std::wstring{ gDataManager->GetName(code) };
	switch(a.style) {
	case TRIBUTE: a.label = isVi ? L"Tri\u1ec7u h\u1ed3i Hi\u1ebfn t\u1ebf" : L"Tribute Summon"; break;
	case FUSION: a.label = isVi ? L"Tri\u1ec7u h\u1ed3i Dung h\u1ee3p" : L"Fusion Summon"; break;
	case RITUAL: a.label = isVi ? L"Tri\u1ec7u h\u1ed3i Nghi th\u1ee9c" : L"Ritual Summon"; break;
	default:
		a.label = how == SPECIAL_SUMMON ? (isVi ? L"Tri\u1ec7u h\u1ed3i \u0110\u1eb7c bi\u1ec7t" : L"Special Summon") : how == FLIP_SUMMON ? (isVi ? L"Tri\u1ec7u h\u1ed3i L\u1eadt" : L"Flip Summon") : (isVi ? L"Tri\u1ec7u h\u1ed3i" : L"Summon");
	}
	auto number = [](int32_t v) { return v < 0 ? std::wstring(L"?") : epro::to_wstring(v); };
	a.stats = L"ATK " + number(cd->attack) + L"   DEF " + number(cd->defense);
	const int frames = static_cast<int>(a.total / FRAME);
	s_arrival = std::move(a);
	return frames;
}
void NumberSize(float part, bool lethal) {
	s_part = std::clamp(part, 0.0f, 1.0f);
	s_lethal = lethal;
}
bool DrawNumber(const std::wstring& text, const irr::core::recti& where, SColor color, SColor edge, float pop, float alpha) {
	if(!s_driver || !s_tex[DIGITS] || std::any_of(text.begin(), text.end(), [](wchar_t c) { return GlyphOf(c) < 0; }))
		return false;
	const auto f = Field();
	const float u = f.u;
	const auto mid = where.getCenter();
	const float x = static_cast<float>(mid.X), y = static_cast<float>(mid.Y);
	float h = (42 + 82 * std::pow(s_part, 0.6f)) * u;
	if(s_lethal)
		h = std::max(h, 128 * u) * 1.12f;
	h *= 1 + (pop - 1) * 0.35f;
	h = std::min(h, h * (f.x1 - f.x0) * 0.86f / std::max(1.0f, DigitsWidth(text, h)));
	Begin();
	if(s_lethal && Full())
		Sprite(s_tex[FOCUS], (f.x0 + f.x1) / 2, f.y1 / 2, f.x1 - f.x0, f.y1 * 1.05f, 0, Fade(s_look.paper ? SColor(0xff0a0a0a) : SColor(0xffffffff), 0.8f * alpha), Additive());
	if(Moves() && (s_part >= 0.2f || s_lethal)) { // a heavy one bursts
		const float k = DuelFx::OutCubic(DuelFx::LpAge() / 220.0f);
		const bool add = Additive();
		Sprite(BURST, x, y, h * (2.4f + 0.7f * k), 0.35f + s_clock * 0.25f, Fade(color, 0.75f * alpha), add);
		Sprite(GLOW, x, y, h * 3.4f, 0, Fade(color, 0.5f * alpha), add);
	}
	Digits(text, x, y, h, color, edge, alpha, DuelFx::LpAge());
	End();
	return true;
}

void ChainLink(int player, int link) {
	s_chain = link;
	s_chainPlayer = player & 1;
	s_chainPop = 0;
	s_chainEnd = -1;
}
void ChainSolve(int link) {
	if(s_chain < 2 && link < 2)
		return;
	s_chain = link;
	s_chainPop = 0;
}
void ChainEnd() { s_chainEnd = s_chain >= 1 && s_chainEnd < 0 ? 0.0f : 10000.0f; }
void Count(int player) {
	s_counter = player & 1;
	s_count[s_counter]++;
	s_countAge = 0;
}
void NewTurn() {
	s_count[0] = s_count[1] = 0;
	s_countAge = 10000;
}

void CoinToss(bool heads, const std::wstring& foe) {
	s_toss = Toss{};
	if(!s_driver)
		return;
	s_toss.heads = heads;
	s_toss.foe = foe;
	s_toss.age = 0;
}
bool CoinVerdict(bool first) {
	if(!CoinShown() || s_toss.heads)
		return false;
	s_toss.verdict = true;
	s_toss.first = first;
	s_toss.said = 0;
	return true;
}
bool CoinBusy() {
	if(!CoinShown())
		return false;
	const float speed = DuelFx::UiSpeed();
	return s_toss.verdict ? s_toss.said < 1000 / speed : s_toss.age < COIN_LANDS + (s_toss.heads ? 480 : 950) / speed;
}
bool CoinShown() { return s_toss.Alive() && s_toss.leave < 0; }
void CoinEnd() {
	if(CoinShown())
		s_toss.leave = 0;
}
void CoinClear() { s_toss = Toss{}; }

const std::vector<uint8_t>& ModifierLooks(uint32_t code) {
	static const std::vector<uint8_t> none;
	static std::unordered_map<uint32_t, std::vector<uint8_t>> cache;
	static uint32_t since = 0;
	if(code < 1900000000 || code >= 1950000000)
		return none;
	const uint32_t now = static_cast<uint32_t>(s_clock);
	if(now - since > 5) { // texts change when a modifier grows: look again now and then
		cache.clear();
		since = now;
	}
	const auto it = cache.find(code);
	if(it != cache.end())
		return it->second;
	std::vector<uint8_t> looks;
	for(wchar_t ch : gDataManager->GetText(code)) {
		if(const int look = LookOf(ch); look >= 0)
			looks.push_back(static_cast<uint8_t>(look));
	}
	std::stable_sort(looks.begin(), looks.end(), [](int a, int b) { return Harmful(a) != Harmful(b) ? Harmful(b) : a > b; });
	return cache[code] = std::move(looks);
}
void DrawGems(const std::vector<uint8_t>& looks, bool plates, bool pile, bool back, float room, float shift) {
	// one strip of pictures: a gem for each look, then "+2" to "+9"; an interface without it has a single gem of its own
	const bool each = s_tex[GEM_TIER] != nullptr;
	auto* tex = each ? s_tex[GEM_TIER] : s_tex[GEM];
	if(!s_driver || !tex || looks.empty())
		return;
	const auto all = s_driver->getTransform(irr::video::ETS_PROJECTION) * (s_driver->getTransform(irr::video::ETS_VIEW) * s_driver->getTransform(irr::video::ETS_WORLD));
	const auto screen = s_driver->getScreenSize();
	auto place = [&](float x, float y) {
		irr::f32 o[4];
		all.transformVect(o, irr::core::vector3df{ x, y, 0 });
		return P{ (o[0] / o[3] + 1) * 0.5f * screen.Width, (1 - o[1] / o[3]) * 0.5f * screen.Height };
	};
	// which way of the card points down on the screen, and which one to the right: it may lie on its side, turned round or on its face
	const P mid = place(0, 0), px = place(0.5f, 0), py = place(0, 0.5f);
	const bool upright = std::fabs(py.y - mid.y) >= std::fabs(px.y - mid.y);
	const P& d = upright ? py : px;
	const P& r = upright ? px : py;
	const float down = d.y >= mid.y ? 1.0f : -1.0f, right = r.x >= mid.x ? 1.0f : -1.0f;
	const float unit = std::max(1.0f, 2 * std::fabs(d.y - mid.y)); // pixels
	// the field leans back and flattens what lies on it: the gems are stretched by as much, their corners have to be counted
	const float stretch = std::min(1.8f, std::max(0.6f, 2 * std::fabs(r.x - mid.x) / unit));
	const float edge = upright ? 0.5f : 0.35f, wide = upright ? room : 1.0f;

	// a card has room for three signs, a covered one for two. More modifiers than that: the best one, the worst of the
	// harmful ones and how many more there are (in red when harmful ones are among those)
	const int total = static_cast<int>(looks.size()), slots = room < 0.5f ? 2 : 3;
	int cell[3], count = 0;
	bool harm = false;
	if(total <= slots || !each) {
		for(count = 0; count < std::min(total, slots); count++)
			cell[count] = looks[count];
	} else {
		const auto bad = std::find_if(looks.begin() + 1, looks.end(), [](int look) { return Harmful(look); });
		cell[count++] = looks[0];
		if(slots == 3)
			cell[count++] = bad != looks.end() ? *bad : looks[1];
		const auto hidden = std::count_if(looks.begin(), looks.end(), [](int look) { return Harmful(look); })
			- (Harmful(looks[0]) ? 1 : 0) - (slots == 3 && bad != looks.end() ? 1 : 0);
		harm = hidden > 0;
		const int rest = total - count; // never less than two
		cell[count++] = 8 + std::min(rest, 9) - 2;
	}
	const float size = std::min(0.27f, wide / count), step = size * 0.96f, tall = size * stretch;
	// across the lower edge, or as near to it as nothing covers: above the numbers (or the level) of a monster, inside the window for the hand
	float row = edge + 0.01f;
	if(pile)
		row = edge - tall * 0.62f;
	else if(plates)
		row = std::min(row, 0.385f - tall / 2);
	else if(const float over = mid.y + (edge + tall / 2 + 0.03f) * unit - screen.Height; over > 0)
		row = std::max(-0.1f, row - over / unit);

	irr::video::S3DVertex v[3 * 4];
	irr::u16 idx[3 * 6];
	int n = 0;
	for(int i = 0; i < count; i++) {
		const float x = shift + (i - (count - 1) / 2.0f) * step, y = row;
		for(int k = 0; k < 4; k++) {
			auto& p = v[i * 4 + k];
			const float across = (x + (k & 1 ? 0.5f : -0.5f) * size) * right, along = (y + (k >> 1 ? 0.5f : -0.5f) * tall) * down;
			p.Pos.set(upright ? across : along, upright ? along : across, back ? -0.012f : 0.012f);
			p.TCoords.set(each ? (cell[i] + (k & 1 ? 0.995f : 0.005f)) / GEM_CELLS : static_cast<float>(k & 1), static_cast<float>(k >> 1));
			p.Color = cell[i] > 7 && harm ? 0xffff8078 : 0xffffffff;
		}
		for(int k : { 0, 1, 2, 2, 1, 3 })
			idx[n++] = static_cast<irr::u16>(i * 4 + k);
	}
	Submit(tex, v, count * 4, idx, count * 2, false);
}
bool HasGems() { return s_driver && s_tex[GEM_TIER]; }
void DrawGem(int look, float x, float y, float size, const irr::core::recti* clip) {
	if(!HasGems() || look < 0)
		return;
	const auto whole = s_tex[GEM_TIER]->getOriginalSize();
	const int cell = static_cast<int>(whole.Width) / GEM_CELLS, half = static_cast<int>(std::lround(size / 2));
	const int cx = static_cast<int>(std::lround(x)), cy = static_cast<int>(std::lround(y));
	s_driver->draw2DImage(s_tex[GEM_TIER], irr::core::recti(cx - half, cy - half, cx + half, cy + half), irr::core::recti(cell * look, 0, cell * (look + 1), whole.Height), clip, nullptr, true);
}

void DrawField() {
	if(!s_driver || !Moves())
		return;
	const auto f = Field();
	LoadFonts(f.u);
	const float u = f.u;
	const auto corner = DuelTheme::Active() ? DuelTheme::Layout().toast : irr::core::vector2di(312, 286);
	const float x = mainGame->ResizeX(static_cast<float>(corner.X)) + 46 * u, y = mainGame->ResizeY(static_cast<float>(corner.Y)) + 26 * u;
	const bool isVi = CampaignMode::GetLanguage() != "en";
	const auto& style = DuelFx::GetStyle();
	const SColor dark(s_look.paper ? 0xffffffff : 0xff0c0806);
	const bool add = Additive();
	if(s_veil >= 1)
		return;
	auto badge = [&](const std::wstring& number, const std::wstring& label, int player, float pop, float alpha, float heat) {
		const SColor side(player == 0 ? style.mine : style.theirs);
		const SColor c = Mix(side, SColor(style.accent), heat);
		const float k = DuelFx::OutBack(pop / 200.0f), h = (38 + 16 * heat) * u;
		Begin();
		Sprite(GLOW, x, y, 150 * u, 0, Fade(c, 0.55f * alpha), add);
		if(pop < 260)
			Sprite(RING, x, y, (40 + 110 * DuelFx::OutCubic(pop / 260)) * u, 0, Fade(c, alpha * (1 - pop / 260)), add);
		if(heat > 0.5f)
			Sprite(BURST, x, y, 120 * u, s_clock * 0.8f, Fade(c, 0.6f * alpha), add);
		Digits(number, x, y - 6 * u, h * (1.9f - 0.9f * k), s_look.paper ? c : Mix(c, SColor(0xffffffff), 0.3f), dark, alpha, 1000);
		End();
		Text(s_fonts.small, label, x, y + h * 0.5f + 5 * u, 0, Fade(s_look.paper ? SColor(0xff0a0a0a) : SColor(0xffffffff), alpha), Fade(dark, alpha), 1.4f * u);
	};
	if(s_chain >= 2 && s_chainEnd < 260) {
		const float alpha = (s_chainEnd < 0 ? 1.0f : 1 - s_chainEnd / 260) * (1 - s_veil);
		badge(epro::to_wstring(s_chain), isVi ? L"CHU\u1ed6I" : L"CHAIN", s_chainPlayer, s_chainPop, alpha, std::min(1.0f, (s_chain - 2) / 4.0f));
	} else if(const int n = s_count[s_counter]; n >= 2 && s_countAge < 1300) {
		const float alpha = std::min(1.0f, (1300 - s_countAge) / 300) * (1 - s_veil);
		badge(L"x" + epro::to_wstring(n), L"COMBO", s_counter, s_countAge, alpha, std::min(1.0f, (n - 2) / 6.0f));
	}
}
void DrawTop() {
	if(!s_driver)
		return;
	const float ms = static_cast<float>(mainGame->delta_time);
	s_clock += ms / 1000;
	const bool band = s_cut.Alive() || s_leaving.Alive();
	s_veil = std::clamp(s_veil + (band ? ms / 90 : -ms / 90), 0.0f, 1.0f);
	if(!band)
		s_countAge += ms;
	s_chainPop += ms;
	if(s_chainEnd >= 0)
		s_chainEnd += ms;
	if(!s_cut.Alive() || s_cut.age > s_cut.hold)
		s_quiet += ms;
	const bool scene = s_cut.Alive() || s_leaving.Alive() || s_arrival.age >= 0;
	if(!scene && !s_toss.Alive()) {
		s_bits.clear();
		return;
	}
	const float real = std::min(DuelFx::RealStep(), 50.0f);
	LoadFonts(Field().u);
	StepBits((scene ? ms : real) / 1000);
	Begin();
	DrawToss(real);
	DrawArrival(ms);
	DrawCut(s_leaving, ms);
	DrawCut(s_cut, ms);
	DrawBits();
	End();
}

} // namespace DuelScene
} // namespace ygo
