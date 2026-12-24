#include "duel_fx.h"
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <unordered_map>
#include <vector>
#include "ocgapi_constants.h"

namespace ygo {
namespace DuelFx {

namespace {

using irr::core::vector3df;
using irr::video::SColor;

enum Tex : uint8_t { GLOW, RING, SPARK, SLASH, SHARD, SMOKE, STAR, BURST, ARROW, RETICLE, FRAME_GLOW, CLAW, CRESCENT, CRACK, FLAME, DROP, TEX_COUNT };
const char* const TEX_NAMES[TEX_COUNT] = { "glow", "ring", "spark", "slash", "shard", "smoke", "star", "burst", "arrow", "reticle", "frame", "claw", "crescent", "crack", "flame", "drop" };

struct Particle {
	vector3df pos, vel;
	float age, life;
	float size0, size1;
	float stretch;   // length / width
	float rot, spin;
	float drag, gravity;
	SColor color;
	Tex tex;
	bool add;
};

struct Move {
	const ClientCard* card{ nullptr };
	int kind{ 0 };   // 1 declare, 2 lunge, 3 land
	float age{ 0 }, life{ 0 };
	float dx{ 0 }, dy{ 0 };
};

constexpr size_t MAX_PARTICLES = 320;
constexpr float PI = 3.14159265f;
constexpr float FRAME = 1000.0f / 60.0f;
constexpr int LUNGE_BACK = 6, LUNGE_HIT = 5, LUNGE_RETURN = 12;

irr::video::IVideoDriver* s_driver = nullptr;
std::array<irr::video::ITexture*, TEX_COUNT> s_tex{};
int s_level = FULL;
std::atomic<float> s_speed{ PACE };
float s_real = 0, s_rest = 0; // milliseconds: of this frame, and what the whole numbers left over
Style s_style;
std::vector<Particle> s_particles, s_marks;
float s_strikeAge = 0, s_strikeSeen = -1;
std::array<Move, 8> s_moves;
float s_trauma = 0, s_shakeTime = 0;
float s_stop = 0;           // hit-stop left, real ms
float s_slow = 0;           // slow motion left, real ms
float s_clock = 0;
float s_dt = 0;             // of the effects: not stopped by a hit-stop, but faster with the speed of the duel
float s_touch = 0, s_touchClock = 0; // of buttons and ripples: always real time
struct { float x{ 0 }, y{ 0 }, amount{ 0 }, age{ 0 }, life{ 0 }; } s_zoom;
float s_trail[2]{ -1, -1 }, s_trailWait[2]{ 0, 0 }, s_kick[2]{ 0, 0 };
float s_pop = 1000, s_chainPop = 1000;
float s_popLife = 700;      // ms the LP number stays; longer for the finishing blow
int s_chainLink = 0;
float s_vignette = 0;
SColor s_vignetteColor(0);
float s_flash = 0;
float s_sweep = 1000;
int s_sweepPlayer = 0;
int s_finish = -1;
float s_finishAge = 0, s_finishSpawn = 0;
struct Ripple { float x, y, age; };
std::vector<Ripple> s_ripples;
struct PressState { float value{ 0 }, vel{ 0 }; bool down{ false }; float seen{ 0 }; };
std::unordered_map<const void*, PressState> s_press;
uint32_t s_seed = 0x2545F491;

float Rnd() { // visual only: never touches the duel's own random numbers
	s_seed ^= s_seed << 13;
	s_seed ^= s_seed >> 17;
	s_seed ^= s_seed << 5;
	return static_cast<float>(s_seed & 0xffff) / 65535.0f;
}
float Rnd(float a, float b) { return a + (b - a) * Rnd(); }

SColor WithAlpha(SColor c, float a) {
	c.setAlpha(static_cast<irr::u32>(std::clamp(a, 0.0f, 1.0f) * 255.0f));
	return c;
}
SColor SideColor(int player) { return SColor(player == 0 ? s_style.mine : s_style.theirs); }

int Count(int full) { return s_level == FULL ? full : std::max(1, full / 3); }

void Add(const Particle& p) {
	if(s_level == OFF)
		return;
	if(s_particles.size() >= MAX_PARTICLES)
		s_particles.erase(s_particles.begin());
	s_particles.push_back(p);
}
// a still picture that grows and fades
void Bloom(Tex tex, float x, float y, float size0, float size1, float life, SColor color, bool add, float rot = 0) {
	Add({ vector3df(x, y, 0.45f), vector3df(), 0, life, size0, size1, 1, rot, 0, 0, 0, color, tex, add });
}
void Spray(Tex tex, float x, float y, int n, float speed, float size, float life, float stretch, SColor color, bool add, float angle = 0, float spread = 2 * PI, float gravity = 0) {
	n = Count(n);
	for(int i = 0; i < n; i++) {
		const float a = angle + (Rnd() - 0.5f) * spread;
		const float v = speed * Rnd(0.35f, 1.0f);
		const float s = size * Rnd(0.6f, 1.25f);
		Add({ vector3df(x + std::cos(a) * 0.12f, y + std::sin(a) * 0.12f, 0.5f), vector3df(std::cos(a) * v, std::sin(a) * v, Rnd(0.0f, 0.6f)),
			0, life * Rnd(0.6f, 1.1f), s, s * 0.25f, stretch, a, stretch > 1.5f ? 0 : Rnd(-6, 6), 3.2f, gravity, color, tex, add });
	}
}
void Trauma(float amount) {
	if(s_level == FULL)
		s_trauma = std::min(1.0f, s_trauma + amount * s_style.shake);
	else if(s_level == LIGHT)
		s_trauma = std::min(0.45f, s_trauma + amount * s_style.shake * 0.4f);
}
void HitStop(float ms) {
	if(s_level == FULL)
		s_stop = std::max(s_stop, ms);
}
void Zoom(float x, float y, float amount, float ms) {
	if(s_level == FULL)
		s_zoom = { x, y, amount * s_style.shake, 0, ms };
}
float ZoomNow() { // quick in, slow out
	if(s_zoom.life <= 0)
		return 0;
	const float t = s_zoom.age / s_zoom.life;
	return s_zoom.amount * (t < 0.12f ? OutCubic(t / 0.12f) : t < 0.55f ? 1.0f + 0.15f * (t - 0.12f) : 1.065f * (1 - (t - 0.55f) / 0.45f) * (1 - (t - 0.55f) / 0.45f) * (3 - 2 * (1 - (t - 0.55f) / 0.45f)));
}
Move& NewMove(const ClientCard* card) {
	Move* oldest = &s_moves[0];
	for(auto& m : s_moves) {
		if(m.card == card)
			return m;
		if(!m.card)
			oldest = &m;
	}
	return *oldest;
}

} // namespace

float OutCubic(float t) {
	t = 1.0f - std::clamp(t, 0.0f, 1.0f);
	return 1.0f - t * t * t;
}
float OutBack(float t) {
	t = std::clamp(t, 0.0f, 1.0f) - 1.0f;
	return 1.0f + 2.70158f * t * t * t + 1.70158f * t * t;
}

void Setup(irr::video::IVideoDriver* driver, int level, const Style& style, const irr::io::path& dir, const irr::io::path& fallbackDir) {
	s_driver = driver;
	s_level = std::clamp(level, 0, 2);
	s_style = style;
	for(int i = 0; i < TEX_COUNT; i++) {
		s_tex[i] = driver->getTexture(dir + TEX_NAMES[i] + ".png");
		if(!s_tex[i])
			s_tex[i] = driver->getTexture(fallbackDir + TEX_NAMES[i] + ".png");
	}
	s_particles.reserve(MAX_PARTICLES);
	Clear();
}
int GetLevel() { return s_level; }
void SetLevel(int level) { s_level = std::clamp(level, 0, 2); }
void SetSpeed(float factor) { s_speed = std::clamp(factor, 1.0f, 5.0f) * PACE; }
float UiSpeed() { return s_speed / PACE; }
float RealStep() { return s_real; }
const Style& GetStyle() { return s_style; }

void Clear() {
	s_particles.clear();
	s_moves.fill(Move{});
	s_trauma = s_stop = s_slow = s_vignette = s_flash = 0;
	s_zoom = {};
	s_trail[0] = s_trail[1] = -1;
	s_kick[0] = s_kick[1] = 0;
	s_finish = -1;
	s_sweep = 1000;
}

uint32_t BeginFrame(uint32_t realMs) {
	const float speed = s_speed;
	s_real = static_cast<float>(realMs);
	const float wall = static_cast<float>(std::min<uint32_t>(realMs, 50)); // a long hitch must not teleport everything
	s_touch = wall / 1000.0f;
	s_touchClock += s_touch;
	const float real = wall * speed;
	s_dt = real / 1000.0f;
	if(s_zoom.life > 0 && (s_zoom.age += real) >= s_zoom.life)
		s_zoom = {};
	s_clock += s_dt;
	s_shakeTime += s_dt * 30.0f;
	s_trauma = std::max(0.0f, s_trauma - 1.7f * s_dt);
	s_vignette = std::max(0.0f, s_vignette - 1.6f * s_dt);
	s_flash = std::max(0.0f, s_flash - 5.0f * s_dt);
	s_pop += real;
	s_chainPop += real;
	s_sweep += real;
	for(auto& k : s_kick)
		k = std::max(0.0f, k - 2.6f * s_dt);
	for(auto& m : s_moves) {
		if(m.card && (m.age += real) >= m.life)
			m = Move{};
	}
	for(auto it = s_particles.begin(); it != s_particles.end();) {
		auto& p = *it;
		p.age += s_dt;
		if(p.age >= p.life) {
			it = s_particles.erase(it);
			continue;
		}
		p.vel *= std::max(0.0f, 1.0f - p.drag * s_dt);
		p.vel.Y += p.gravity * s_dt;
		p.pos += p.vel * s_dt;
		p.rot += p.spin * s_dt;
		++it;
	}
	for(auto it = s_ripples.begin(); it != s_ripples.end();) {
		it->age += s_touch;
		it = it->age > 0.35f ? s_ripples.erase(it) : it + 1;
	}
	if(s_finish >= 0) {
		s_finishAge += s_dt;
		s_finishSpawn -= s_dt;
		if(s_finishSpawn <= 0 && s_finishAge < 2.4f) {
			s_finishSpawn = s_level == FULL ? 0.03f : 0.12f;
			const float x = Rnd(1.2f, 7.2f);
			if(s_finish == 0) {
				const SColor c = Rnd() < 0.5f ? SColor(s_style.accent) : (Rnd() < 0.5f ? SColor(s_style.mine) : SColor(0xffffffff));
				Add({ vector3df(x, -3.6f, 0.6f), vector3df(Rnd(-0.5f, 0.5f), Rnd(1.6f, 3.2f), 0), 0, 2.2f, 0.2f, 0.17f, 1.4f, Rnd(0, 6), Rnd(-7, 7), 0.2f, 0.5f, c, Rnd() < 0.35f ? STAR : SHARD, s_style.additive && Rnd() < 0.4f });
			} else
				Add({ vector3df(x, Rnd(-3.0f, 3.0f), 0.6f), vector3df(Rnd(-0.1f, 0.1f), Rnd(0.1f, 0.5f), 0), 0, 1.8f, 0.5f, 1.2f, 1, Rnd(0, 6), Rnd(-0.4f, 0.4f), 0, 0, SColor(120, 30, 26, 34), SMOKE, false });
		}
	}
	// hit-stop and slow motion: only the duel's own animations slow down
	float scale = 1.0f;
	if(s_stop > 0) {
		s_stop -= real;
		return 0;
	}
	if(s_slow > 0) {
		s_slow -= real;
		scale = 0.4f;
	}
	s_rest += realMs * scale * speed;
	const auto whole = static_cast<uint32_t>(s_rest);
	s_rest -= whole;
	return whole;
}

irr::core::matrix4 Camera(const irr::core::matrix4& steady) {
	const float s = s_trauma * s_trauma;
	irr::core::matrix4 shake;
	shake.setTranslation(vector3df(0.16f * s * std::sin(s_shakeTime * 1.7f), 0.13f * s * std::sin(s_shakeTime * 2.3f + 1.0f), 0));
	auto view = steady * shake;
	if(const float z = ZoomNow(); z > 0.001f) { // stretched around the struck place, seen from the camera
		vector3df at(s_zoom.x, s_zoom.y, 0);
		steady.transformVect(at);
		irr::core::matrix4 grow;
		grow[0] = grow[5] = 1 + z;
		grow[12] = -z * at.X;
		grow[13] = -z * at.Y;
		view = grow * view;
	}
	return view;
}
bool Zoomed() { return ZoomNow() > 0.02f; }
void Shake(float amount) { Trauma(amount); }
irr::core::vector2di ShakePixels(irr::s32 screenHeight) {
	const float s = s_trauma * s_trauma * screenHeight / 640.0f;
	return { static_cast<irr::s32>(7 * s * std::sin(s_shakeTime * 1.9f + 2.0f)), static_cast<irr::s32>(6 * s * std::sin(s_shakeTime * 2.6f)) };
}

void Declare(const ClientCard* attacker) {
	if(s_level == OFF)
		return;
	auto& m = NewMove(attacker);
	m = Move{ attacker, 1, 0, 460, 0, 0 };
}
int Lunge(const ClientCard* attacker, float dx, float dy) {
	if(s_level == OFF)
		return 0;
	auto& m = NewMove(attacker);
	m = Move{ attacker, 2, 0, (LUNGE_BACK + LUNGE_HIT + LUNGE_RETURN) * FRAME, dx, dy };
	return LUNGE_BACK + LUNGE_HIT;
}
void Rush(float x0, float y0, float x1, float y1, int player) {
	const float dx = x1 - x0, dy = y1 - y0, len = std::sqrt(dx * dx + dy * dy), rot = std::atan2(dy, dx);
	if(len < 0.1f)
		return;
	const float start = LUNGE_BACK / 60.0f, run = LUNGE_HIT / 60.0f;
	for(int i = 0, n = Count(9); i < n; i++) {
		const float at = static_cast<float>(i) / n, off = Rnd(-0.28f, 0.28f);
		Add({ vector3df(x0 + dx * at - dy / len * off, y0 + dy * at + dx / len * off, 0.3f), vector3df(dx / len * 2, dy / len * 2, 0), -(start + run * at), 0.22f, 0.12f, 0.04f, 9.0f, rot, 0, 3.0f, 0, i % 3 ? SideColor(player) : SColor(0xffffffff), SPARK, s_style.additive });
	}
}
void Impact(float x, float y, int power, uint32_t attribute, float angle) {
	const bool add = s_style.additive;
	SColor c(s_style.hit), light(0xffffffff);
	if(s_style.mono)
		light = SColor(s_style.theirs);
	else {
		switch(attribute) {
		case ATTRIBUTE_EARTH: c = SColor(0xffe0a050); break;
		case ATTRIBUTE_WATER: c = SColor(0xff4fb4ff); break;
		case ATTRIBUTE_FIRE: c = SColor(0xffff6a26); break;
		case ATTRIBUTE_WIND: c = SColor(0xff62e08a); break;
		case ATTRIBUTE_LIGHT: c = SColor(0xffffe27a); break;
		case ATTRIBUTE_DARK: c = SColor(0xffb060ff); break;
		default: break;
		}
		if(!add) // on a pale mat
			c = SColor(255, c.getRed() * 78 / 100, c.getGreen() * 66 / 100, c.getBlue() * 74 / 100);
	}
	const float big = 1.0f + 0.3f * power;
	auto later = [&](Tex tex, float delay, float size0, float size1, float life, float stretch, float rot, float spin, SColor col, bool bright) {
		Add({ vector3df(x, y, 0.46f), vector3df(), -delay, life, size0, size1, stretch, rot, spin, 0, 0, col, tex, bright });
	};
	Bloom(BURST, x, y, 0.5f, 1.7f * big, 0.22f, light, add, Rnd(0, 6));
	Bloom(GLOW, x, y, 1.4f, 2.6f * big, 0.34f, c, add);
	if(power > 0)
		Bloom(RING, x, y, 0.4f, 3.0f * big, 0.38f, c, add);
	const float cut = angle + PI / 2; // across the way it came
	switch(attribute) {
	case ATTRIBUTE_FIRE: {
		later(SLASH, 0, 2.0f, 3.0f * big, 0.24f, 1.2f, cut - 0.5f, 0, light, add);
		const int n = Count(10 + 8 * power);
		for(int i = 0; i < n; i++) {
			const float a = Rnd(0, 2 * PI), v = Rnd(0.6f, 2.4f) * big;
			Add({ vector3df(x + Rnd(-0.3f, 0.3f), y + Rnd(-0.3f, 0.3f), 0.5f), vector3df(std::cos(a) * v, std::sin(a) * v - 0.7f, 0), -Rnd(0, 0.08f), Rnd(0.35f, 0.65f), Rnd(0.35f, 0.65f) * big, 0.1f, 1, PI + Rnd(-0.4f, 0.4f), 0, 2.0f, -1.6f, i % 3 ? c : SColor(s_style.accent), FLAME, add });
		}
		Spray(SMOKE, x, y, 6, 1.1f, 0.7f, 0.8f, 1, SColor(120, 40, 34, 34), false);
		break;
	}
	case ATTRIBUTE_WATER:
		later(CRESCENT, 0, 1.6f, 3.0f * big, 0.3f, 1, cut, 2.5f, c, add);
		later(RING, 0.09f, 0.4f, 3.4f * big, 0.45f, 1, 0, 0, c, add);
		Spray(DROP, x, y, 12 + 8 * power, 4.4f * big, 0.2f, 0.65f, 1.0f, c, false, 0, 2 * PI, 5.0f);
		break;
	case ATTRIBUTE_WIND:
		for(int i = 0; i < 3 + power; i++)
			later(CRESCENT, i * 0.05f, 1.2f, (2.5f + 0.3f * i) * big, 0.32f, 1, cut + i * 2.2f, i % 2 ? -5.0f : 5.0f, i % 2 ? light : c, add);
		Spray(SPARK, x, y, 10 + 6 * power, 5.0f, 0.07f, 0.45f, 7.0f, c, add);
		break;
	case ATTRIBUTE_LIGHT:
		later(SLASH, 0, 2.2f, 3.6f * big, 0.26f, 1.3f, cut - 0.65f, 0, light, add);
		later(SLASH, 0.07f, 2.2f, 3.6f * big, 0.26f, 1.3f, cut + 0.65f, 0, c, add);
		later(STAR, 0.05f, 1.2f, 3.6f * big, 0.4f, 1, 0, 0.8f, c, add);
		Spray(STAR, x, y, 8 + 6 * power, 3.4f, 0.26f, 0.6f, 1, c, add);
		break;
	case ATTRIBUTE_DARK:
		later(SMOKE, 0, 1.2f, 2.6f * big, 0.5f, 1, Rnd(0, 6), 0.6f, SColor(190, 26, 12, 40), false);
		later(CLAW, 0, 1.7f, 2.5f * big, 0.34f, 1, cut - 0.35f, 0, c, add);
		later(CLAW, 0.02f, 1.5f, 2.3f * big, 0.2f, 1, cut - 0.35f, 0, light, add);
		Spray(SMOKE, x, y, 7, 1.4f, 0.6f, 0.7f, 1, SColor(150, 40, 20, 62), false);
		break;
	default: // earth and everything unknown
		later(CRACK, 0, 1.6f, 2.6f * big, 0.75f, 1, Rnd(0, 6), 0, SColor(s_style.mono ? 0xff0a0a0a : 0xd8201408), false);
		later(SLASH, 0, 2.0f, 2.9f * big, 0.22f, 1, cut - 0.5f, 0, light, add);
		Spray(SMOKE, x, y, 7, 1.5f, 0.6f, 0.6f, 1, WithAlpha(SColor(s_style.dust), 0.75f), false);
		break;
	}
	Spray(SPARK, x, y, 10 + 8 * power, 5.5f + power, 0.09f, 0.42f, 5.0f, c, add);
	Spray(SHARD, x, y, 5 + 5 * power, 3.6f, 0.13f, 0.6f, 1.0f, attribute == ATTRIBUTE_EARTH && !s_style.mono ? SColor(0xff8a6236) : SColor(s_style.accent), false, 0, 2 * PI, 2.6f);
	if(power == 2) { // the mat gives way
		if(attribute != ATTRIBUTE_EARTH && attribute != 0)
			later(CRACK, 0, 1.4f, 2.8f, 0.6f, 1, Rnd(0, 6), 0, SColor(s_style.mono ? 0xff0a0a0a : 0xc0100a08), false);
		later(RING, 0.08f, 0.6f, 5.2f, 0.45f, 1, 0, 0, light, add);
	}
	Trauma(0.38f + 0.22f * power);
	HitStop(50.0f + 30.0f * power);
	s_flash = std::max(s_flash, 0.35f + 0.3f * power);
}
void Damage(int player, int amount, int startLp, bool lethal) {
	const float part = static_cast<float>(amount) / static_cast<float>(std::max(1, startLp));
	const int power = lethal || part >= 0.28f ? 2 : (part >= 0.1f ? 1 : 0);
	s_kick[player & 1] = 1;
	s_trailWait[player & 1] = 0.45f;
	s_pop = 0;
	s_popLife = lethal && s_level == FULL ? 1280.0f : 700.0f;
	Trauma(0.26f + 0.24f * power);
	HitStop(lethal ? 150.0f : 25.0f + 25.0f * power);
	const float y = player == 0 ? 3.0f : -3.0f;
	if(lethal) {
		if(s_level == FULL)
			s_slow = 800;
		Zoom(4.05f, y * 0.75f, 0.3f, 1500);
	} else if(power == 2)
		Zoom(4.05f, y * 0.6f, 0.06f, 420);
	Bloom(GLOW, 4.05f, y, 2.0f, 5.5f + power, 0.45f, SColor(s_style.hit), s_style.additive);
	Spray(SPARK, 4.05f, y, 10 + 10 * power, 5.0f, 0.1f, 0.5f, 5.0f, SColor(s_style.hit), s_style.additive, player == 0 ? -PI / 2 : PI / 2, 2.6f);
	if(player == 0) {
		s_vignette = 0.45f + 0.25f * power;
		s_vignetteColor = SColor(s_style.hit);
	}
}
void Recover(int player) {
	const float y = player == 0 ? 2.7f : -2.7f;
	s_pop = 0;
	s_popLife = 700;
	const SColor c(s_style.heal);
	const int n = Count(16);
	for(int i = 0; i < n; i++)
		Add({ vector3df(Rnd(2.0f, 6.1f), y + Rnd(-0.4f, 0.5f), 0.5f), vector3df(0, Rnd(-1.3f, -0.5f), 0), 0, Rnd(0.6f, 1.0f), 0.13f, 0.03f, 1, 0, 0, 0.6f, 0, c, i % 3 ? GLOW : STAR, s_style.additive });
	Bloom(GLOW, 4.05f, y, 3.0f, 5.0f, 0.6f, WithAlpha(c, 0.55f), s_style.additive);
	if(player == 0) {
		s_vignette = 0.3f;
		s_vignetteColor = c;
	}
}
void PayCost(int player) {
	s_kick[player & 1] = 0.5f;
	s_trailWait[player & 1] = 0.35f;
	s_pop = 0;
	s_popLife = 700;
}
void Land(const ClientCard* card, float x, float y, int player, int power) {
	if(s_level == OFF)
		return;
	auto& m = NewMove(card);
	m = Move{ card, 3, 0, 260.0f, 0, 0 };
	// the dust starts when the card touches the mat
	const float hold = 0.11f;
	const bool add = s_style.additive;
	const int n = Count(8 + 5 * power);
	for(int i = 0; i < n; i++) {
		const float a = 2 * PI * i / n + Rnd(-0.2f, 0.2f);
		const float v = Rnd(1.1f, 2.0f) + 0.5f * power;
		Add({ vector3df(x + std::cos(a) * 0.32f, y + std::sin(a) * 0.45f, 0.02f), vector3df(std::cos(a) * v, std::sin(a) * v, 0), -hold, 0.42f, 0.3f, 0.75f, 1, Rnd(0, 6), Rnd(-1, 1), 4.0f, 0, WithAlpha(SColor(s_style.dust), 0.6f), SMOKE, false });
	}
	Particle ring{ vector3df(x, y, 0.03f), vector3df(), -hold, 0.34f, 0.8f, 2.2f + 0.8f * power, 1, 0, 0, 0, 0, SideColor(player), RING, add };
	Add(ring);
	if(power > 0) {
		Bloom(GLOW, x, y, 1.0f, 3.0f + power, 0.5f, SColor(s_style.accent), add);
		Spray(STAR, x, y, 8 + 8 * power, 3.0f, 0.16f, 0.7f, 1, SColor(s_style.accent), add);
	}
	if(power >= 0)
		Trauma(0.16f + 0.2f * std::max(0, power));
}
void Break(float x, float y, int player) {
	const bool add = s_style.additive;
	Bloom(BURST, x, y, 0.6f, 1.7f, 0.24f, SColor(0xffffffff), add, Rnd(0, 6));
	Spray(SHARD, x, y, 16, 3.6f, 0.17f, 0.75f, 1.3f, SideColor(player), false, 0, 2 * PI, 2.4f);
	Spray(SMOKE, x, y, 6, 1.0f, 0.55f, 0.6f, 1, SColor(150, 60, 52, 50), false);
	Spray(SPARK, x, y, 8, 4.2f, 0.08f, 0.4f, 4.0f, SColor(s_style.hit), add);
	Trauma(0.2f);
}
void Vanish(float x, float y) {
	const SColor c(s_style.banish);
	Bloom(RING, x, y, 2.2f, 0.1f, 0.4f, c, s_style.additive);
	Bloom(GLOW, x, y, 2.0f, 0.2f, 0.45f, c, s_style.additive);
	const int n = Count(12);
	for(int i = 0; i < n; i++) {
		const float a = 2 * PI * i / n;
		Add({ vector3df(x + std::cos(a) * 1.1f, y + std::sin(a) * 1.1f, 0.5f), vector3df(-std::cos(a) * 2.6f, -std::sin(a) * 2.6f, 0), 0, 0.4f, 0.1f, 0.03f, 3.0f, a, 0, 0, 0, c, SPARK, s_style.additive });
	}
}
void Chain(float x, float y, int player, int link) {
	const SColor c = SideColor(player);
	Bloom(RING, x, y, 0.5f, 2.6f, 0.45f, c, s_style.additive);
	Bloom(GLOW, x, y, 1.4f, 2.4f, 0.5f, c, s_style.additive);
	Spray(STAR, x, y, 7, 2.2f, 0.13f, 0.6f, 1, SColor(s_style.accent), s_style.additive);
	s_chainPop = 0;
	s_chainLink = link;
	if(link > 1)
		Trauma(0.08f * std::min(link, 5));
}
void Resolve(float x, float y, int player, int link) {
	const SColor c = SideColor(player);
	const bool add = s_style.additive;
	Bloom(RING, x, y, 2.4f, 0.5f, 0.24f, c, add); // closes on the card, then lets go
	Add({ vector3df(x, y, 0.45f), vector3df(), -0.2f, 0.34f, 0.6f, 3.0f, 1, 0, 0, 0, 0, SColor(s_style.accent), RING, add });
	Add({ vector3df(x, y, 0.45f), vector3df(), -0.18f, 0.4f, 1.0f, 2.8f, 1, 0, 0, 0, 0, c, GLOW, add });
	const int n = Count(link > 1 ? 14 : 8);
	for(int i = 0; i < n; i++) {
		const float a = 2 * PI * i / n + Rnd(-0.15f, 0.15f), v = Rnd(2.6f, 4.2f);
		Add({ vector3df(x + std::cos(a) * 0.3f, y + std::sin(a) * 0.4f, 0.5f), vector3df(std::cos(a) * v, std::sin(a) * v, 0), -0.2f, Rnd(0.3f, 0.5f), 0.11f, 0.03f, 4.0f, a, 0, 4.0f, 0, i % 2 ? c : SColor(s_style.accent), SPARK, add });
	}
	s_chainPop = 0;
	s_chainLink = link;
	if(link > 1)
		Trauma(0.14f);
}
void Negate(float x, float y) {
	Bloom(SLASH, x, y, 1.2f, 2.4f, 0.3f, SColor(s_style.theirs), s_style.additive, -0.7f);
	Bloom(SLASH, x, y, 1.2f, 2.4f, 0.3f, SColor(s_style.theirs), s_style.additive, 0.7f);
	Spray(SMOKE, x, y, 7, 1.2f, 0.5f, 0.6f, 1, SColor(150, 60, 52, 60), false);
	Trauma(0.22f);
}
void Flip(float x, float y, int player) {
	Bloom(GLOW, x, y, 0.8f, 2.4f, 0.35f, SColor(0xffffffff), s_style.additive);
	Spray(STAR, x, y, 8, 2.4f, 0.12f, 0.5f, 1, SideColor(player), s_style.additive);
}
void Turn(int player) {
	s_sweep = 0;
	s_sweepPlayer = player & 1;
}
void Finish(int result) {
	s_finish = result;
	s_finishAge = s_finishSpawn = 0;
	if(result == 0) {
		s_flash = 0.9f;
		Trauma(0.45f);
		for(int side = 0; side < 2; ++side) { // two confetti cannons from the player's corners
			for(int i = 0, n = Count(36); i < n; ++i) {
				const float a = side ? Rnd(3.55f, 4.55f) : Rnd(4.87f, 5.87f), v = Rnd(4.5f, 10.5f), s = Rnd(0.14f, 0.26f);
				const float pick = Rnd();
				const SColor c = pick < 0.45f ? SColor(s_style.accent) : pick < 0.75f ? SColor(s_style.mine) : pick < 0.88f ? SColor(s_style.theirs) : SColor(0xffffffff);
				Add({ vector3df(side ? 7.6f : 0.8f, 3.4f, 0.6f), vector3df(std::cos(a) * v, std::sin(a) * v, 0), 0, Rnd(1.5f, 2.3f), s, s * 0.8f, Rnd(1.0f, 1.8f), Rnd(0, 6), Rnd(-9, 9), 1.5f, 4.0f, c, Rnd() < 0.3f ? STAR : SHARD, false });
			}
		}
	}
}
void Tap(irr::s32 x, irr::s32 y) {
	if(s_level != OFF && s_ripples.size() < 6)
		s_ripples.push_back({ static_cast<float>(x), static_cast<float>(y), 0 });
}

void TravelPose(uint8_t travel, float t, int player, vector3df& offset, float& scale, float& roll) {
	const float arc = std::sin(t * PI), way = player == 0 ? 1.0f : -1.0f;
	switch(travel) {
	case DRAWN:
		offset.Z += 0.9f * arc;
		scale *= 1 + 0.16f * arc;
		roll -= 0.22f * arc * way;
		break;
	case TO_GRAVE: // drops off the field, a little crooked
		scale *= 1 - 0.12f * arc;
		roll += 0.5f * arc * way;
		break;
	case TO_BANISHED: // whirls away
		scale *= 1 - 0.5f * arc;
		roll += 2 * PI * t;
		break;
	case SETTING: // up, then slapped down
		offset.Z += 0.8f * std::sin(std::pow(t, 0.7f) * PI);
		scale *= 1 + 0.1f * std::sin(std::pow(t, 0.7f) * PI);
		break;
	default:
		break;
	}
}
void Trail(uint8_t travel, float x, float y, int player) {
	if(s_level == OFF || Rnd() > s_dt * (s_level == FULL ? 75.0f : 25.0f))
		return;
	const float px = x + Rnd(-0.25f, 0.25f), py = y + Rnd(-0.35f, 0.35f);
	const bool add = s_style.additive;
	switch(travel) {
	case DRAWN:
		Add({ vector3df(px, py, 0.4f), vector3df(), 0, 0.4f, 0.2f, 0.05f, 1, Rnd(0, 6), Rnd(-3, 3), 0, 0, WithAlpha(SideColor(player), 0.75f), Rnd() < 0.4f ? STAR : GLOW, add });
		break;
	case TO_GRAVE:
		Add({ vector3df(px, py, 0.1f), vector3df(0, 0, 0), 0, 0.5f, 0.36f, 0.7f, 1, Rnd(0, 6), Rnd(-1, 1), 0, 0, SColor(105, 44, 36, 58), SMOKE, false });
		break;
	case TO_BANISHED:
		Add({ vector3df(px, py, 0.4f), vector3df(), 0, 0.38f, 0.32f, 0.06f, 1, 0, 0, 0, 0, WithAlpha(SColor(s_style.banish), 0.8f), GLOW, add });
		break;
	default:
		break;
	}
}
void Arrive(uint8_t travel, float x, float y, int player) {
	const bool add = s_style.additive;
	switch(travel) {
	case DRAWN:
		Bloom(GLOW, x, y, 0.8f, 1.7f, 0.25f, WithAlpha(SideColor(player), 0.6f), add);
		break;
	case TO_GRAVE:
		Bloom(RING, x, y, 0.5f, 1.5f, 0.3f, SColor(150, 120, 96, 160), add);
		Spray(SMOKE, x, y, 7, 1.0f, 0.45f, 0.55f, 1, SColor(130, 50, 42, 66), false);
		break;
	case TO_BANISHED:
		Bloom(RING, x, y, 0.2f, 1.5f, 0.32f, SColor(s_style.banish), add);
		Spray(SPARK, x, y, 8, 2.6f, 0.08f, 0.35f, 3.5f, SColor(s_style.banish), add);
		break;
	default:
		break;
	}
}

bool Pose(const ClientCard* card, vector3df& offset, float& scale, float& roll) {
	for(const auto& m : s_moves) {
		if(m.card != card)
			continue;
		if(m.kind == 1) { // the attacker rises and leans in while the arrow is drawn
			const float t = m.age / m.life;
			const float k = t < 0.25f ? OutBack(t / 0.25f) : (t > 0.85f ? (1 - t) / 0.15f : 1.0f);
			offset.Z += 0.35f * k;
			scale *= 1.0f + 0.1f * k;
		} else if(m.kind == 2) {
			const float back = LUNGE_BACK * FRAME, hit = back + LUNGE_HIT * FRAME;
			float k;
			if(m.age < back)
				k = -0.16f * OutCubic(m.age / back);
			else if(m.age < hit) {
				const float t = (m.age - back) / (hit - back);
				k = -0.16f + 0.98f * t * t;
			} else
				k = 0.82f * (1.0f - OutCubic((m.age - hit) / (m.life - hit)));
			offset += vector3df(m.dx * k, m.dy * k, 0.5f);
			scale *= 1.0f + 0.12f * std::max(0.0f, k);
			roll += 0.06f * (m.dx > 0 ? 1.0f : -1.0f) * k;
		} else if(m.kind == 3) { // falls on the mat, squashes a little, settles
			const float t = m.age / m.life;
			if(t < 0.42f) {
				const float k = 1.0f - (t / 0.42f) * (t / 0.42f);
				offset.Z += 1.1f * k;
				scale *= 1.0f + 0.32f * k;
			} else {
				const float u = (t - 0.42f) / 0.58f;
				scale *= 1.0f - 0.07f * std::sin(u * PI) * (1 - u);
			}
		}
		return true;
	}
	return false;
}

float LpTrail(int player, int lp) {
	player &= 1;
	const float now = static_cast<float>(lp);
	float& t = s_trail[player];
	if(t < 0 || now >= t || s_level == OFF)
		t = now;
	else if(s_trailWait[player] > 0)
		s_trailWait[player] -= s_dt;
	else {
		t += (now - t) * std::min(1.0f, s_dt * 6.0f);
		if(t - now < 1)
			t = now;
	}
	return t;
}
float LpKick(int player) { return s_level == OFF ? 0 : s_kick[player & 1]; }
float LpPop() {
	if(s_level == OFF)
		return 1;
	return s_pop < 180 ? 1.7f - 0.7f * OutBack(s_pop / 180.0f) : 1.0f;
}
float LpAge() {
	return s_pop;
}
float LpFade() {
	return s_level == OFF ? 1.0f : std::clamp((s_popLife - s_pop) / 200.0f, 0.0f, 1.0f);
}
float ChainPop(int link) {
	if(link != s_chainLink || s_level == OFF || s_chainPop >= 220)
		return 1;
	return 2.2f - 1.2f * OutBack(s_chainPop / 220.0f);
}
float Press(const void* element, bool down) {
	if(s_press.size() > 64)
		s_press.clear();
	auto& p = s_press[element];
	if(s_level == OFF)
		return down ? 1.0f : 0.0f;
	if(p.seen == s_touchClock) // drawn twice in one frame
		return p.value;
	const float gap = s_touchClock - p.seen;
	p.seen = s_touchClock;
	if(gap > 0.25f) { // just shown: no bounce from an old state
		p.value = down ? 1.0f : 0.0f;
		p.vel = 0;
		return p.value;
	}
	if(down)
		p.value += (1.0f - p.value) * std::min(1.0f, s_touch * 40.0f), p.vel = 0;
	else { // under-damped spring: a small overshoot on release
		p.vel += (-420.0f * p.value - 22.0f * p.vel) * s_touch;
		p.value += p.vel * s_touch;
		if(std::fabs(p.value) < 0.004f && std::fabs(p.vel) < 0.05f)
			p.value = p.vel = 0;
	}
	return p.value;
}

void MarkPick(float x, float y, float w, float h, irr::u32 color, bool chosen) {
	if(s_level == OFF || !s_tex[FRAME_GLOW])
		return;
	const float wave = 0.5f + 0.5f * std::sin(s_clock * 5.2f);
	const float grow = 1.24f + (chosen ? 0.02f : 0.05f * wave);
	const SColor c = WithAlpha(SColor(color), chosen ? 1.0f : 0.45f + 0.5f * wave);
	// the picture is square: stretched along the card's long side
	s_marks.push_back({ vector3df(x, y, 0.04f), vector3df(), 0, 1, w * grow, w * grow, h / w, PI / 2, 0, 0, 0, c, FRAME_GLOW, false });
	if(chosen && s_style.additive)
		s_marks.push_back({ vector3df(x, y, 0.04f), vector3df(), 0, 1, w * grow, w * grow, h / w, PI / 2, 0, 0, 0, WithAlpha(c, 0.6f), FRAME_GLOW, true });
}
void MarkStrike(float x0, float y0, float x1, float y1, int player) {
	if(s_level == OFF || !s_tex[ARROW] || !s_tex[RETICLE])
		return;
	if(s_clock - s_strikeSeen > 0.1f)
		s_strikeAge = 0;
	s_strikeSeen = s_clock;
	s_strikeAge += s_dt;
	const SColor c = SideColor(player);
	const bool add = s_style.additive;
	const float dx = x1 - x0, dy = y1 - y0, len = std::max(0.01f, std::sqrt(dx * dx + dy * dy)), rot = std::atan2(dy, dx);
	const float reach = OutCubic(std::min(1.0f, s_strikeAge / 0.16f)); // the beam shoots out
	auto mark = [&](Tex tex, float at, float size, float stretch, float r, SColor col, bool light) {
		s_marks.push_back({ vector3df(x0 + dx * at, y0 + dy * at, 0.5f), vector3df(), 0, 1, size, size, stretch, r, 0, 0, 0, col, tex, light });
	};
	mark(SPARK, reach * 0.5f, 0.62f, len * reach * 1.25f / 0.62f, rot, WithAlpha(c, 0.75f), add);
	mark(SPARK, reach * 0.5f, 0.22f, len * reach * 1.2f / 0.22f, rot, SColor(add ? 0xd0ffffff : 0xffffffff), false);
	const int n = std::max(2, static_cast<int>(len / 0.55f));
	for(int i = 0; i < n; i++) {
		const float at = std::fmod(s_strikeAge * 2.6f + static_cast<float>(i) / n, 1.0f);
		if(at > reach)
			continue;
		const float edge = std::min(1.0f, std::min(at, 1 - at) * 5); // born and gone softly
		mark(ARROW, at, 0.42f + 0.3f * at, 1, rot, WithAlpha(c, edge), false);
	}
	const float lock = std::min(1.0f, s_strikeAge / 0.22f);
	mark(RETICLE, 1, 3.0f - 1.55f * OutBack(lock), 1, s_strikeAge * 1.6f, WithAlpha(SColor(s_style.hit), lock), false);
	mark(GLOW, 1, 1.9f, 1, 0, WithAlpha(SColor(s_style.hit), 0.4f * lock), add);
}

void MarkString(float x0, float y0, float x1, float y1, int player0, int player1) {
	const float dx = x1 - x0, dy = y1 - y0, len = std::sqrt(dx * dx + dy * dy);
	if(s_level == OFF || len < 0.3f)
		return;
	const float rot = std::atan2(dy, dx), beat = 0.5f + 0.5f * std::sin(s_clock * 7);
	const bool add = s_style.additive;
	const SColor a = SideColor(player0), b = SideColor(player1);
	auto mark = [&](Tex tex, float at, float size, float stretch, float r, SColor col, bool light) {
		s_marks.push_back({ vector3df(x0 + dx * at, y0 + dy * at, 0.4f), vector3df(), 0, 1, size, size, stretch, r, 0, 0, 0, col, tex, light });
	};
	// each half in the colour of its end
	mark(SPARK, 0.36f, 0.42f, len * 0.92f / 0.42f, rot, WithAlpha(a, 0.6f + 0.25f * beat), add);
	mark(SPARK, 0.64f, 0.42f, len * 0.92f / 0.42f, rot, WithAlpha(b, 0.6f + 0.25f * beat), add);
	mark(SPARK, 0.5f, 0.12f, len * 1.15f / 0.12f, rot, SColor(s_style.mono ? 0xff101010 : add ? 0xe0ffffff : 0xffffffff), false);
	const int n = std::max(2, static_cast<int>(len / 0.6f));
	for(int i = 0; i < n; i++) {
		const float at = 1 - std::fmod(s_clock * 0.9f + static_cast<float>(i) / n, 1.0f);
		mark(STAR, at, 0.34f, 1, s_clock * 3 + i, WithAlpha(SColor(s_style.accent), std::min(1.0f, std::min(at, 1 - at) * 6)), add);
	}
}

void DrawMesh(irr::video::IVideoDriver* driver, const irr::video::S3DVertex* v, irr::u32 vertices, const irr::u16* idx, irr::u32 triangles) {
#if (IRRLICHT_VERSION_MAJOR==1 && IRRLICHT_VERSION_MINOR==9)
	if(const auto type = driver->getDriverType(); type == irr::video::EDT_OGLES2 || type == irr::video::EDT_OGLES1) {
		// Our GLES drivers paint vertices from memory in the one colour of the material; only vertices in a
		// buffer on the graphics card keep their own. A few buffers in turn, so that none is refilled while in use.
		static std::array<irr::scene::SMeshBuffer*, 24> ring{};
		static size_t turn = 0;
		auto*& mesh = ring[turn];
		turn = (turn + 1) % ring.size();
		if(!mesh) {
			mesh = new irr::scene::SMeshBuffer();
			mesh->setHardwareMappingHint(irr::scene::EHM_STREAM, irr::scene::EBT_VERTEX);
		}
		mesh->Vertices.set_used(vertices);
		std::copy_n(v, vertices, mesh->Vertices.pointer());
		mesh->Indices.set_used(triangles * 3);
		std::copy_n(idx, triangles * 3, mesh->Indices.pointer());
		mesh->setDirty(irr::scene::EBT_VERTEX);
		driver->setMinHardwareBufferVertexCount(0);
		driver->drawMeshBuffer(mesh);
		return;
	}
#endif
	driver->drawVertexPrimitiveList(v, vertices, idx, triangles);
}

void DrawWorld() {
	if(!s_driver || (s_particles.empty() && s_marks.empty()))
		return;
	static std::vector<irr::video::S3DVertex> v;
	static std::vector<irr::u16> idx;
	static irr::video::SMaterial mat;
	static bool ready = false;
	if(!ready) {
		ready = true;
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
	}
	s_driver->setTransform(irr::video::ETS_WORLD, irr::core::IdentityMatrix);
	// one call per picture and blend mode; normal blending first, light on top
	for(int add = 0; add < 2; add++) {
		for(int t = 0; t < TEX_COUNT; t++) {
			if(!s_tex[t])
				continue;
			v.clear();
			idx.clear();
			for(size_t n = 0; n < s_marks.size() + s_particles.size(); n++) {
				const auto& p = n < s_marks.size() ? s_marks[n] : s_particles[n - s_marks.size()];
				if(p.tex != t || p.add != (add == 1) || p.age < 0)
					continue;
				const float k = p.age / p.life;
				const float size = p.size0 + (p.size1 - p.size0) * OutCubic(k);
				const float w = size * 0.5f, l = w * p.stretch;
				const float c = std::cos(p.rot), s = std::sin(p.rot);
				const float fade = k < 0.6f ? 1.0f : (1.0f - k) / 0.4f;
				SColor col = p.color;
				col.setAlpha(static_cast<irr::u32>(col.getAlpha() * fade));
				const irr::u16 base = static_cast<irr::u16>(v.size());
				const float cx[4]{ -l, l, -l, l }, cy[4]{ -w, -w, w, w };
				for(int i = 0; i < 4; i++)
					v.emplace_back(p.pos.X + cx[i] * c - cy[i] * s, p.pos.Y + cx[i] * s + cy[i] * c, p.pos.Z, 0.f, 0.f, 1.f, col, static_cast<float>(i & 1), static_cast<float>(i >> 1));
				for(irr::u16 i : { 0, 1, 2, 2, 1, 3 })
					idx.push_back(base + i);
			}
			if(v.empty())
				continue;
			mat.MaterialTypeParam = irr::video::pack_textureBlendFunc(irr::video::EBF_SRC_ALPHA, add ? irr::video::EBF_ONE : irr::video::EBF_ONE_MINUS_SRC_ALPHA,
				irr::video::EMFN_MODULATE_1X, irr::video::EAS_VERTEX_COLOR | irr::video::EAS_TEXTURE);
			mat.setTexture(0, s_tex[t]);
			s_driver->setMaterial(mat);
			DrawMesh(s_driver, v.data(), static_cast<irr::u32>(v.size()), idx.data(), static_cast<irr::u32>(idx.size() / 3));
		}
	}
	s_marks.clear();
}

void DrawOverlay(const irr::core::recti& r) {
	if(!s_driver || s_level == OFF)
		return;
	const int x0 = r.UpperLeftCorner.X, y0 = r.UpperLeftCorner.Y, x1 = r.LowerRightCorner.X, y1 = r.LowerRightCorner.Y;
	const SColor none = WithAlpha(s_vignetteColor, 0);
	if(s_vignette > 0.01f) {
		const SColor c = WithAlpha(s_vignetteColor, s_vignette * 0.75f);
		const int d = (y1 - y0) / 5;
		s_driver->draw2DRectangle(irr::core::recti(x0, y1 - d, x1, y1), none, none, c, c);
		s_driver->draw2DRectangle(irr::core::recti(x0, y0, x1, y0 + d / 2), c, c, none, none);
		s_driver->draw2DRectangle(irr::core::recti(x0, y0, x0 + d, y1), c, none, c, none);
		s_driver->draw2DRectangle(irr::core::recti(x1 - d, y0, x1, y1), none, c, none, c);
	}
	if(s_flash > 0.01f && s_level == FULL)
		s_driver->draw2DRectangle(SColor(static_cast<irr::u32>(70 * s_flash), 255, 255, 255), r);
	if(s_sweep < 520) { // whose turn: a band of light runs over that half of the field
		const float t = OutCubic(s_sweep / 520.0f);
		const int mid = (y0 + y1) / 2, w = (x1 - x0) / 3;
		const int cx = x0 - w + static_cast<int>((x1 - x0 + 2 * w) * t);
		const SColor c = WithAlpha(SideColor(s_sweepPlayer), 0.4f * (1 - t * 0.6f)), e = WithAlpha(c, 0);
		const int ya = s_sweepPlayer == 0 ? mid : y0, yb = s_sweepPlayer == 0 ? y1 : mid;
		const irr::core::recti field(x0, ya, x1, yb);
		s_driver->draw2DRectangle(irr::core::recti(cx - w, ya, cx, yb), e, c, e, c, &field);
		s_driver->draw2DRectangle(irr::core::recti(cx, ya, cx + w / 4, yb), c, e, c, e, &field);
	}
}
void DrawRipples(irr::s32 screenHeight) {
	if(s_driver && s_tex[RING] && !s_ripples.empty()) {
		const auto sz = s_tex[RING]->getOriginalSize();
		const irr::core::recti src(0, 0, sz.Width, sz.Height);
		for(const auto& p : s_ripples) {
			const float t = p.age / 0.35f;
			const int rad = static_cast<int>(screenHeight * (0.02f + 0.045f * OutCubic(t)));
			SColor c = WithAlpha(SColor(s_style.accent), 0.8f * (1 - t));
			const SColor cs[4]{ c, c, c, c };
			s_driver->draw2DImage(s_tex[RING], irr::core::recti(static_cast<int>(p.x) - rad, static_cast<int>(p.y) - rad, static_cast<int>(p.x) + rad, static_cast<int>(p.y) + rad), src, nullptr, cs, true);
		}
	}
}

void DrawRays(irr::s32 x, irr::s32 y, irr::s32 radius, float t) {
	if(!s_driver || s_level == OFF || !s_tex[BURST] || !s_tex[GLOW])
		return;
	const float k = OutBack(t);
	auto draw = [&](Tex tex, float size, SColor c) {
		const auto sz = s_tex[tex]->getOriginalSize();
		const int r = static_cast<int>(radius * size);
		const SColor cs[4]{ c, c, c, c };
		s_driver->draw2DImage(s_tex[tex], irr::core::recti(x - r, y - r, x + r, y + r), irr::core::recti(0, 0, sz.Width, sz.Height), nullptr, cs, true);
	};
	draw(GLOW, 1.5f * k, WithAlpha(SColor(s_style.accent), 0.55f));
	draw(BURST, 1.35f * k + 0.05f * std::sin(s_clock * 5.0f), WithAlpha(SColor(s_style.accent), 0.7f));
}

} // namespace DuelFx
} // namespace ygo
