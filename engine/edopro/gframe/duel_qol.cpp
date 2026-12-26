#include "duel_qol.h"
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdlib>
#include <deque>
#include <fstream>
#include <limits>
#include <mutex>
#include <nlohmann/json.hpp>
#include "CGUITTFont/CGUITTFont.h"
#include "bufferio.h"
#include "campaign_mode.h"
#include "client_card.h"
#include "client_field.h"
#include "core_utils.h"
#include "data_manager.h"
#include "duel_fx.h"
#include "duel_theme.h"
#include "duelclient.h"
#include "fmt.h"
#include "game.h"
#include "game_config.h"
#include "image_manager.h"
#include "logging.h"
#include "materials.h"
#include "sound_manager.h"
#include "utils_gui.h"

namespace ygo {
namespace DuelQol {

namespace T = DuelTheme;
using irr::core::recti;
using irr::core::vector2di;
using irr::video::SColor;

namespace {

constexpr const char* PREFS_FILE = "./saves/duel_prefs.json";
constexpr int SPEED_COUNT = 4;
constexpr float SPEEDS[SPEED_COUNT]{ 1.0f, 1.5f, 2.0f, 5.0f };
constexpr uint32_t BANNER_MS = 6000;

enum Toggle { MUST, PLACE, ASK, USABLE, FORECAST, REMINDER, BANNER_ON, FIELD_ART, FULLSCREEN, TOGGLE_COUNT };
constexpr const char* TOGGLE_KEYS[TOGGLE_COUNT]{ "auto_standby", "auto_place", "ask_always", "usable", "forecast", "reminder", "recap", "", "" };

struct Prefs {
	int speed{ 0 };
	bool on[TOGGLE_COUNT]{ false, false, false, true, true, true, true, false, false };
	// Effects and automation also exist in the lobby. A choice made in a duel holds until the lobby's own value
	// changes: {the lobby's value back then, the choice}; -1 none
	int fx[2]{ -1, -1 }, must[2]{ -1, -1 }, place[2]{ -1, -1 };
} s_prefs;

// ---------------------------------------------------------------- touch

enum Id { NOTHING, OUTSIDE, SHEET_BOX, CLOSE, HUD_SPEED, HUD_RECAP, HUD_BANNER, RESUME, TO_RECAP, TO_SETTINGS, GIVE_UP, GIVE_UP_YES, GIVE_UP_NO,
	SPEED, FX, TOGGLE, SOUND, MUSIC, DEFAULTS, TURN, ENTRY, LEAVE_ANYWAY, TO_BATTLE, STAY, NEVER_AGAIN,
	SWAP_MAIN, SWAP_EXTRA, SWAP_SIDE, SWAP_MOVE, SWAP_RESET, SWAP_DONE, ID_COUNT };
constexpr const char* ID_NAMES[ID_COUNT]{ "", "outside", "", "close", "hud_speed", "hud_recap", "banner", "resume", "recap", "settings", "surrender", "surrender_yes", "surrender_no",
	"speed", "effects", "toggle", "sound", "music", "defaults", "turn", "entry", "leave_anyway", "to_battle", "stay", "never_again",
	"swap_main", "swap_extra", "swap_side", "swap_move", "swap_reset", "swap_done" };
constexpr int ARGS = 64;
char s_keys[ID_COUNT * ARGS]; // only their addresses: the names of the buttons for DuelFx::Press

struct Hit {
	recti box;
	int id{ NOTHING }, arg{ 0 };
};
std::vector<Hit> s_hits;    // of the last frame, the topmost last
Hit s_down;                 // what the finger went down on
vector2di s_downAt;
bool s_dragged = false;
int s_scroll = 0, s_scrollMax = 0, s_scrollFrom = 0;

Sheet s_sheet = NONE;
bool s_fromPause = false;   // closing goes back to the pause menu
bool s_surrender = false;   // the pause menu asks "really?"
uint32_t s_openedAt = 0;
bool s_unsaved = false;     // volume and the like live in system.conf
bool s_inDuel = false;
int s_turnTab = 0;

bool s_quiet = false;
int s_holdButton = 0;
bool s_holdBattle = false;  // the reminder can send the player into the Battle Phase
std::vector<uint32_t> s_holdCards;
std::wstring s_holdText;

// the screen between the duels of a match
int s_pickZone = 0;         // SWAP_MAIN, SWAP_EXTRA, SWAP_SIDE; 0: no card is chosen
int s_pickAt = 0;
uint32_t s_pickedAt = 0;    // when the chosen card came to its place
uint32_t s_hoverCode = 0;   // a mouse shows a card without choosing it
bool s_swapSent = false;

// ---------------------------------------------------------------- the last turns

enum Kind { SUMMON, SPECIAL, FLIP, SET_MONSTER, SET_CARD, ACTIVATE, ATTACK, DIRECT, DESTROYED, BANISHED, RETURNED, DISCARDED, ADDED, CONTROL, DAMAGE, RECOVER, COST, KIND_COUNT };
struct Entry {
	Kind kind;
	int player;                     // who did it, or whose cards they were
	std::vector<uint32_t> cards;    // 0: not seen
	int hit{ -1 };                  // whose LP changed
	int from{ 0 }, to{ 0 };
	bool negated{ false };
};
struct TurnLog {
	int number{ 0 }, player{ 0 };
	int from[2]{}, to[2]{};
	std::vector<Entry> log;
};
std::mutex s_logMutex;              // the client thread writes, the main thread draws
std::deque<TurnLog> s_turns;
std::vector<size_t> s_chain;        // entries of the links of the current chain
int s_solving = 0;
std::atomic<uint32_t> s_bannerAt{ 0 };

std::atomic<bool> s_targetNext{ false }, s_targeting{ false }; // "select an attack target"
ClientCard* s_attacker = nullptr;

// ---------------------------------------------------------------- helpers

bool Vi() {
	return CampaignMode::GetLanguage() == "vi";
}
const wchar_t* L(const wchar_t* vi, const wchar_t* en) {
	return Vi() ? vi : en;
}
bool InDuel() {
	return mainGame && (CampaignMode::IsActive() || CampaignMode::IsReplayOnly()) && mainGame->dInfo.isInDuel;
}
bool Siding() {
	return mainGame && CampaignMode::IsActive() && mainGame->is_siding && !mainGame->dInfo.isInDuel;
}
uint32_t Now() {
	return mainGame->device->getTimer()->getRealTime();
}
recti Shrink(const recti& r, int d) {
	return { r.UpperLeftCorner.X + d, r.UpperLeftCorner.Y + d, r.LowerRightCorner.X - d, r.LowerRightCorner.Y - d };
}
recti Design(const recti& r) {
	return mainGame->Resize(r.UpperLeftCorner.X, r.UpperLeftCorner.Y, r.LowerRightCorner.X, r.LowerRightCorner.Y);
}

// sheets use the unit of the fonts, made smaller only when a tiny window has no room
float s_unit = 1;
int U(float v) {
	return static_cast<int>(std::lround(v * s_unit));
}
void SetUnit(float w, float h) {
	const auto& size = mainGame->window_size;
	s_unit = std::min({ static_cast<float>(mainGame->Scale(1000)) / 1000.0f, size.Width / w, size.Height / h });
}

irr::gui::CGUITTFont *s_small = nullptr, *s_big = nullptr; // the classic skin has only one readable size
irr::gui::CGUITTFont* Small() {
	return s_small ? s_small : mainGame->adFont;
}
irr::gui::CGUITTFont* Big() {
	return s_big ? s_big : mainGame->titleFont;
}

enum Align { LEFT, CENTER, RIGHT };
// one line, vertically centred, in the first font it fits in
void Text(std::initializer_list<irr::gui::CGUITTFont*> fonts, const std::wstring& text, recti r, SColor color, Align align = LEFT, const recti* clip = nullptr) {
	if(r.getWidth() <= 0 || text.empty())
		return;
	irr::gui::CGUITTFont* font = nullptr;
	int width = 0;
	for(auto* f : fonts) {
		font = f;
		width = static_cast<int>(f->getDimensionustring(text.c_str()).Width);
		if(width <= r.getWidth())
			break;
	}
	const auto shown = T::Ellipsis(font, text, r.getWidth());
	if(align == RIGHT)
		r.UpperLeftCorner.X = std::max(r.UpperLeftCorner.X, r.LowerRightCorner.X - width);
	font->drawustring(shown.c_str(), r, color, align == CENTER, true, clip);
}
int Width(irr::gui::CGUITTFont* font, const std::wstring& text) {
	return static_cast<int>(font->getDimensionustring(text.c_str()).Width);
}
struct Metal {
	irr::u32 top, bottom, edge, inner;
};
Metal ClassicLook(T::Frame frame) { // stone and gold, as drawing.cpp paints the classic windows
	switch(frame) {
	case T::PANEL: return { 0xf81e1710, 0xfa0e0b08, 0xffe6bd64, 0xff7a5c24 };
	case T::HEADER: return { 0xff422e14, 0xff261a0c, 0xffd6ad54, 0 };
	case T::INSET: return { 0xe6150f0a, 0xe60c0805, 0xff4a3818, 0 };
	case T::BTN_PRIMARY: return { 0xfae6b94c, 0xfa966916, 0xfffff0a6, 0x99ffffff };
	case T::BTN_DANGER: return { 0xf27a202c, 0xf53d0d14, 0xffe86474, 0x66ffb0b8 };
	case T::TOAST: return { 0xf02a1f12, 0xf2110c08, 0xffd6ad54, 0x66ffe28a };
	case T::PAUSE: return { 0xee2e2214, 0xf4130e09, 0xffe0b858, 0x66ffe89a };
	case T::TRACK: return { 0xff0b0806, 0xff0b0806, 0xff9c7830, 0 };
	case T::BAR_MINE: return { 0xffffe680, 0xffb87e1c, 0xfffff0a6, 0 };
	case T::KNOB: return { 0xfffff0c4, 0xffb98a38, 0xff2a1c0c, 0 };
	default: return { 0xf234281b, 0xf518120c, 0xffc99e44, 0x66ffe28a };
	}
}
void Frame(T::Frame frame, const recti& r, const recti* clip = nullptr, SColor tint = 0xffffffff) {
	if(T::Active()) {
		T::Draw(frame, r, clip, tint);
		return;
	}
	if(frame == T::SWITCH_ON || frame == T::SWITCH_OFF) {
		const bool on = frame == T::SWITCH_ON;
		Frame(on ? T::BTN_PRIMARY : T::TRACK, r);
		const int w = r.getWidth() / 2;
		const auto knob = Shrink(on ? recti(r.LowerRightCorner.X - w, r.UpperLeftCorner.Y, r.LowerRightCorner.X, r.LowerRightCorner.Y) : recti(r.UpperLeftCorner.X, r.UpperLeftCorner.Y, r.UpperLeftCorner.X + w, r.LowerRightCorner.Y), std::max(2, r.getHeight() / 9));
		if(on)
			mainGame->driver->draw2DRectangle(SColor(0xff2a1c0c), knob);
		else
			mainGame->driver->draw2DRectangle(knob, 0xff6a5a40, 0xff6a5a40, 0xff3c3222, 0xff3c3222);
		return;
	}
	const auto m = ClassicLook(frame);
	auto* driver = mainGame->driver;
	recti seen = r;
	if(clip)
		seen.clipAgainst(*clip);
	if(seen.getWidth() <= 0 || seen.getHeight() <= 0)
		return;
	driver->draw2DRectangle(r, m.top, m.top, m.bottom, m.bottom, clip);
	driver->draw2DRectangleOutline(seen, m.edge);
	if(m.inner)
		driver->draw2DRectangleOutline(Shrink(seen, 1), m.inner);
}

void AddHit(int id, int arg, const recti& r, int grow = 0) {
	s_hits.push_back({ Shrink(r, -grow), id, arg });
}
bool IsDown(int id, int arg) {
	return s_down.id == id && s_down.arg == arg && !s_dragged;
}
// a frame that sinks under the finger; gives the place for its label
recti Plate(int id, int arg, const recti& r, T::Frame frame) {
	const void* key = &s_keys[id * ARGS + arg % ARGS];
	if(T::Active())
		return T::DrawButton(frame, r, key, IsDown(id, arg));
	const auto pressed = Shrink(r, static_cast<int>(std::lround(DuelFx::Press(key, IsDown(id, arg)) * U(3))));
	Frame(frame, pressed);
	return pressed;
}
void Button(int id, int arg, const recti& r, T::Frame frame, const std::wstring& label, bool large = true) {
	const auto color = frame == T::BTN_PRIMARY ? T::PRIMARY_TEXT : frame == T::BTN_DANGER ? T::DANGER_TEXT : T::BTN_TEXT;
	const auto in = Plate(id, arg, r, frame);
	const recti place(in.UpperLeftCorner.X + U(8), in.UpperLeftCorner.Y, in.LowerRightCorner.X - U(8), in.LowerRightCorner.Y);
	if(large)
		Text({ Big(), mainGame->textFont, Small() }, label, place, T::Get(color), CENTER);
	else
		Text({ mainGame->textFont, Small() }, label, place, T::Get(color), CENTER);
	AddHit(id, arg, r, U(2));
}
void CardPicture(uint32_t code, const recti& r, const recti* clip = nullptr) {
	auto& images = mainGame->imageManager;
	auto* tex = code ? images.GetTextureCard(code, imgType::THUMB) : nullptr;
	if(tex && r.getWidth() * 4 > static_cast<int>(tex->getOriginalSize().Width) * 5) // a thumbnail this large is only blocks
		tex = images.GetSharpCard(code);
	if(!tex)
		tex = images.tCover[0];
	if(!tex)
		return;
	const auto size = tex->getOriginalSize();
	T::DrawSmooth(tex, r, recti(0, 0, size.Width, size.Height), clip);
}
std::wstring CardName(uint32_t code) {
	return code ? std::wstring(gDataManager->GetName(code)) : std::wstring(L(L"Lá úp", L"Face-down card"));
}

// ---------------------------------------------------------------- settings

void Save() {
	try {
		nlohmann::json j;
		j["speed"] = SPEEDS[s_prefs.speed];
		for(int i = ASK; i <= BANNER_ON; i++)
			j[TOGGLE_KEYS[i]] = s_prefs.on[i];
		auto choice = [&j](const char* key, const int (&v)[2]) {
			if(v[0] >= 0)
				j["over_lobby"][key] = { v[0], v[1] };
		};
		choice("fx_level", s_prefs.fx);
		choice("auto_standby", s_prefs.must);
		choice("auto_place", s_prefs.place);
		std::ofstream(PREFS_FILE) << j.dump(1);
	} catch(const std::exception& e) {
		ErrorLog("Cannot save {}: {}", PREFS_FILE, e.what());
	}
}
bool Get(Toggle id) {
	switch(id) {
	case MUST: return gGameConfig->auto_standby;
	case PLACE: return gGameConfig->auto_place;
	case FIELD_ART: return gGameConfig->draw_field_spell;
	case FULLSCREEN: return gGameConfig->fullscreen;
	default: return s_prefs.on[id];
	}
}
// the engine saves its config from the widgets, so they follow
void SetMust(bool on) {
	gGameConfig->auto_standby = on;
	mainGame->gSettings.chkAutoStandby->setChecked(on);
	mainGame->tabSettings.chkAutoStandby->setChecked(on);
}
void SetPlace(bool on) {
	gGameConfig->auto_place = on;
	mainGame->gSettings.chkAutoPlace->setChecked(on);
	mainGame->tabSettings.chkAutoPlace->setChecked(on);
}
void Set(Toggle id, bool on) {
	switch(id) {
	case MUST:
		SetMust(on);
		s_prefs.must[0] = CampaignMode::Config().auto_standby;
		s_prefs.must[1] = on;
		break;
	case PLACE:
		SetPlace(on);
		s_prefs.place[0] = CampaignMode::Config().auto_place;
		s_prefs.place[1] = on;
		break;
	case FIELD_ART:
		gGameConfig->draw_field_spell = on;
		mainGame->gSettings.chkDrawFieldSpells->setChecked(on);
		s_unsaved = true;
		return;
	case FULLSCREEN:
		if(gGameConfig->fullscreen != on)
			GUIUtils::ToggleFullscreen(mainGame->device.get(), gGameConfig->fullscreen);
		mainGame->gSettings.chkFullscreen->setChecked(gGameConfig->fullscreen);
		s_unsaved = true;
		return;
	default:
		s_prefs.on[id] = on;
	}
	Save();
}
void SetSpeed(int index) {
	s_prefs.speed = std::clamp(index, 0, SPEED_COUNT - 1);
	DuelFx::SetSpeed(SPEEDS[s_prefs.speed]);
}
void ChooseFx(int level) {
	s_prefs.fx[0] = CampaignMode::Config().fx_level;
	s_prefs.fx[1] = level;
	DuelFx::SetLevel(level);
}
int Volume(bool music) {
	if(music)
		return gGameConfig->enablemusic ? gGameConfig->musicVolume : 0;
	return gGameConfig->enablesound ? gGameConfig->soundVolume : 0;
}
void SetVolume(bool music, int value) { // 0 is off
	value = std::clamp(value, 0, 100);
	const bool on = value > 0;
	if(music) {
		if(on) {
			gGameConfig->musicVolume = value;
			gSoundManager->SetMusicVolume(value / 100.0);
			mainGame->gSettings.scrMusicVolume->setPos(value);
			mainGame->tabSettings.scrMusicVolume->setPos(value);
		}
		if(gGameConfig->enablemusic != on) {
			gGameConfig->enablemusic = on;
			gSoundManager->EnableMusic(on);
			mainGame->gSettings.chkEnableMusic->setChecked(on);
			mainGame->tabSettings.chkEnableMusic->setChecked(on);
		}
	} else {
		if(on) {
			gGameConfig->soundVolume = value;
			gSoundManager->SetSoundVolume(value / 100.0);
			mainGame->gSettings.scrSoundVolume->setPos(value);
			mainGame->tabSettings.scrSoundVolume->setPos(value);
		}
		if(gGameConfig->enablesound != on) {
			gGameConfig->enablesound = on;
			gSoundManager->EnableSounds(on);
			mainGame->gSettings.chkEnableSound->setChecked(on);
			mainGame->tabSettings.chkEnableSound->setChecked(on);
		}
	}
	s_unsaved = true;
}
void Defaults() {
	const auto& lobby = CampaignMode::Config();
	s_prefs = Prefs{};
	SetSpeed(0);
	DuelFx::SetLevel(lobby.fx_level);
	SetMust(lobby.auto_standby);
	SetPlace(lobby.auto_place);
	Set(FIELD_ART, true);
	SetVolume(false, 65);
	SetVolume(true, 0);
	Save();
}
// The duel screen is up: the lobby's values are in place now, the choices made in earlier duels go on top.
void EnterDuel() {
	const auto& lobby = CampaignMode::Config();
	if(s_prefs.fx[0] == lobby.fx_level)
		DuelFx::SetLevel(s_prefs.fx[1]);
	if(CampaignMode::IsActive()) {
		// set even without a choice of an earlier duel: the check boxes must agree, SaveConfig() (also run when the app
		// goes to the background) takes the values from them
		SetMust(s_prefs.must[0] == static_cast<int>(lobby.auto_standby) ? s_prefs.must[1] != 0 : lobby.auto_standby);
		SetPlace(s_prefs.place[0] == static_cast<int>(lobby.auto_place) ? s_prefs.place[1] != 0 : lobby.auto_place);
	}
	DuelFx::SetSpeed(SPEEDS[s_prefs.speed]);
}

void Close() {
	if(s_sheet == SETTINGS && std::exchange(s_unsaved, false))
		mainGame->SaveConfig();
	const bool back = std::exchange(s_fromPause, false) && (s_sheet == SETTINGS || s_sheet == RECAP);
	s_sheet = NONE;
	if(back)
		Open(PAUSE);
}
// same answers as the phase buttons (event_handler.cpp)
void AnswerPhase(int button) {
	const auto msg = mainGame->dInfo.curMsg;
	int answer = -1;
	if(msg == MSG_SELECT_IDLECMD)
		answer = button == BUTTON_BP ? 6 : button == BUTTON_EP ? 7 : -1;
	else if(msg == MSG_SELECT_BATTLECMD)
		answer = button == BUTTON_M2 ? 2 : button == BUTTON_EP ? 3 : -1;
	if(answer < 0)
		return;
	DuelClient::SetResponseI(answer);
	DuelClient::SendResponse();
}

Deck::Vector& ZoneOf(Deck& deck, int zone) {
	return zone == SWAP_MAIN ? deck.main : zone == SWAP_EXTRA ? deck.extra : deck.side;
}
bool InExtraDeck(const CardDataC* card) {
	return (card->type & (TYPE_FUSION | TYPE_SYNCHRO | TYPE_XYZ)) != 0;
}
uint32_t CodeAt(int zone, int at) {
	auto deck = mainGame->deckBuilder.GetCurrentDeck();
	const auto& cards = ZoneOf(deck, zone);
	return at >= 0 && at < static_cast<int>(cards.size()) ? cards[at]->code : 0;
}
bool SwapReady() { // the same number of cards as in the first duel
	const auto &now = mainGame->deckBuilder.GetCurrentDeck(), &before = gdeckManager->pre_deck;
	return now.main.size() == before.main.size() && now.extra.size() == before.extra.size();
}
void Pick(int zone, int at) {
	s_pickZone = zone;
	s_pickAt = at;
	s_pickedAt = 0;
	if(const auto code = CodeAt(zone, at))
		mainGame->ShowCardInfo(code);
}
// to the other side; it stays chosen there, so the same tap takes it back
void MovePick() {
	auto deck = mainGame->deckBuilder.GetCurrentDeck();
	auto& from = ZoneOf(deck, s_pickZone);
	if(!s_pickZone || s_pickAt >= static_cast<int>(from.size()))
		return;
	const auto* card = from[s_pickAt];
	const int zone = s_pickZone != SWAP_SIDE ? SWAP_SIDE : InExtraDeck(card) ? SWAP_EXTRA : SWAP_MAIN;
	from.erase(from.begin() + s_pickAt);
	auto& to = ZoneOf(deck, zone);
	to.push_back(card);
	const int at = static_cast<int>(to.size()) - 1;
	mainGame->deckBuilder.SetCurrentDeck(std::move(deck));
	gSoundManager->PlaySoundEffect(SoundManager::SFX::SET);
	Pick(zone, at);
	s_pickedAt = Now();
}

void Click(int id, int arg) {
	switch(id) {
	case SWAP_MAIN:
	case SWAP_EXTRA:
	case SWAP_SIDE:
		if(s_pickZone == id && s_pickAt == arg)
			MovePick();
		else
			Pick(id, arg);
		break;
	case SWAP_MOVE: MovePick(); break;
	case SWAP_RESET:
		mainGame->deckBuilder.SetCurrentDeck(gdeckManager->pre_deck);
		s_pickZone = 0;
		mainGame->ClearCardInfo(0);
		break;
	case SWAP_DONE:
		s_swapSent = true;
		s_pickZone = 0;
		mainGame->deckBuilder.SendSide();
		break;
	case OUTSIDE:
	case CLOSE:
	case RESUME:
	case STAY:
		s_fromPause = s_fromPause && id != RESUME;
		Close();
		break;
	case HUD_SPEED:
		SetSpeed((s_prefs.speed + 1) % SPEED_COUNT);
		Save();
		break;
	case HUD_RECAP:
	case HUD_BANNER:
		s_bannerAt = 0;
		Open(RECAP);
		break;
	case TO_RECAP:
		Open(RECAP);
		s_fromPause = true;
		break;
	case TO_SETTINGS:
		Open(SETTINGS);
		s_fromPause = true;
		break;
	case GIVE_UP: s_surrender = true; break;
	case GIVE_UP_NO: s_surrender = false; break;
	case GIVE_UP_YES:
		s_fromPause = false;
		Close();
		mainGame->btnPause->setVisible(false);
		DuelClient::SendPacketToServer(CTOS_SURRENDER);
		break;
	case SPEED:
		SetSpeed(arg);
		Save();
		break;
	case FX:
		ChooseFx(arg);
		Save();
		break;
	case TOGGLE: Set(static_cast<Toggle>(arg), !Get(static_cast<Toggle>(arg))); break;
	case DEFAULTS: Defaults(); break;
	case TURN:
		s_turnTab = arg;
		s_scroll = 0;
		break;
	case ENTRY: {
		uint32_t code = 0;
		{
			std::lock_guard<std::mutex> lock(s_logMutex);
			if(s_turnTab < static_cast<int>(s_turns.size())) {
				const auto& log = s_turns[s_turns.size() - 1 - s_turnTab].log;
				if(arg < static_cast<int>(log.size()) && !log[arg].cards.empty())
					code = log[arg].cards.front();
			}
		}
		if(code)
			mainGame->ShowCardInfo(code); // in the card panel, which the log leaves free
		break;
	}
	case NEVER_AGAIN: Set(REMINDER, !Get(REMINDER)); break;
	case LEAVE_ANYWAY:
		Close();
		AnswerPhase(s_holdButton);
		break;
	case TO_BATTLE:
		Close();
		AnswerPhase(BUTTON_BP);
		break;
	default: break;
	}
}
void DragSlider(int x) {
	const auto& r = s_down.box;
	const int pad = U(22);
	SetVolume(s_down.id == MUSIC, (x - r.UpperLeftCorner.X - pad) * 100 / std::max(1, r.getWidth() - 2 * pad));
}
Hit Find(const vector2di& at) {
	for(auto it = s_hits.rbegin(); it != s_hits.rend(); ++it) {
		if(it->box.isPointInside(at))
			return *it;
	}
	return {};
}
// The buttons at the edge of the field lie under a question or a card list that reaches over them.
bool Covered(const vector2di& at) {
	for(const irr::gui::IGUIElement* window : std::initializer_list<const irr::gui::IGUIElement*>{ mainGame->wFTSelect, mainGame->wQuery, mainGame->wMessage, mainGame->wOptions, mainGame->wPosSelect,
			mainGame->wCardSelect, mainGame->wCardDisplay, mainGame->wPick, mainGame->wANCard, mainGame->wANNumber, mainGame->wANRace, mainGame->wANAttribute, mainGame->wCmdMenu }) {
		if(window && window->isVisible() && window->getAbsoluteClippingRect().isPointInside(at))
			return true;
	}
	return false;
}

} // namespace

void Init() {
	if(!CampaignMode::IsActive() && !CampaignMode::IsReplayOnly())
		return;
	if(std::ifstream file(PREFS_FILE); file.is_open()) {
		try {
			nlohmann::json j;
			file >> j;
			const float speed = j.value("speed", 1.0f);
			s_prefs.speed = speed > 3.5f ? 3 : speed > 1.75f ? 2 : speed > 1.25f ? 1 : 0;
			for(int i = ASK; i <= BANNER_ON; i++)
				s_prefs.on[i] = j.value(TOGGLE_KEYS[i], s_prefs.on[i]);
			auto choice = [&j](const char* key, int (&v)[2]) {
				if(const auto over = j.find("over_lobby"); over != j.end() && over->contains(key)) {
					v[0] = over->at(key).at(0).get<int>();
					v[1] = over->at(key).at(1).get<int>();
				}
			};
			choice("fx_level", s_prefs.fx);
			choice("auto_standby", s_prefs.must);
			choice("auto_place", s_prefs.place);
		} catch(const std::exception& e) {
			ErrorLog("Bad {}: {}", PREFS_FILE, e.what());
		}
	}
	if(!T::Active()) {
		auto fit = [](GameConfig::TextFont font, int size) {
			font.size = static_cast<uint8_t>(std::clamp(mainGame->Scale(size), 8, 220));
			return font;
		};
		auto font = [&fit](int size) {
			auto others = gGameConfig->fallbackFonts;
			for(auto& other : others)
				other = fit(other, size);
			return irr::gui::CGUITTFont::createTTFont(mainGame->env, fit(gGameConfig->textfont, size), others);
		};
		s_small = font(13);
		s_big = font(20);
	}
}
void FitFonts(float factor) {
	for(auto* font : { s_small, s_big }) {
		if(font)
			font->setScale(factor);
	}
}
void Open(Sheet sheet) {
	mainGame->wCmdMenu->setVisible(false);
	s_sheet = sheet;
	s_fromPause = false;
	s_surrender = false;
	s_openedAt = Now();
	s_down = {};
	s_scroll = 0;
	s_pickZone = 0;
	s_hoverCode = 0;
	s_swapSent = false;
	if(sheet == RECAP) { // the opponent's last turn; the running one is only a start
		std::lock_guard<std::mutex> lock(s_logMutex);
		s_turnTab = 0;
		for(int i = 0; i < 3 && i < static_cast<int>(s_turns.size()); i++) {
			const auto& turn = s_turns[s_turns.size() - 1 - i];
			if(turn.player == 1 && !turn.log.empty()) {
				s_turnTab = i;
				break;
			}
		}
	}
}
bool AskToLeave() {
	if(!CampaignMode::IsActive() || !InDuel() || !mainGame->btnPause->isVisible())
		return false;
	Open(PAUSE);
	s_surrender = true;
	return true;
}
bool AskAlways() {
	return s_prefs.on[ASK] && InDuel();
}

// between two duels: the card panel at the left keeps its own touches, the rest belongs to the screen
bool OnSwapEvent(const irr::SEvent& e) {
	if(e.EventType == irr::EET_KEY_INPUT_EVENT)
		return e.KeyInput.Key == irr::KEY_ESCAPE || e.KeyInput.Key == irr::KEY_CANCEL;
	if(e.EventType != irr::EET_MOUSE_INPUT_EVENT)
		return false;
	const vector2di at(e.MouseInput.X, e.MouseInput.Y);
	const auto here = Find(at);
	const auto isCard = [](int id) { return id == SWAP_MAIN || id == SWAP_EXTRA || id == SWAP_SIDE; };
	switch(e.MouseInput.Event) {
	case irr::EMIE_LMOUSE_PRESSED_DOWN:
		s_down = here;
		s_downAt = at;
		s_dragged = false;
		break;
	case irr::EMIE_MOUSE_MOVED: {
		if(s_down.id != NOTHING) {
			s_dragged = s_dragged || std::abs(at.X - s_downAt.X) + std::abs(at.Y - s_downAt.Y) > U(10);
			return true;
		}
#if !EDOPRO_ANDROID && !EDOPRO_IOS
		const auto code = isCard(here.id) ? CodeAt(here.id, here.arg) : 0;
		if(code != s_hoverCode && (code || here.id != NOTHING)) {
			s_hoverCode = code;
			if(const auto shown = code ? code : CodeAt(s_pickZone, s_pickAt); shown && (code || s_pickZone))
				mainGame->ShowCardInfo(shown);
		}
#endif
		break;
	}
	case irr::EMIE_LMOUSE_LEFT_UP: {
		const auto down = std::exchange(s_down, Hit{});
		if(down.id == NOTHING)
			break;
		if(!std::exchange(s_dragged, false) && here.id == down.id && here.arg == down.arg)
			Click(here.id, here.arg);
		return true;
	}
	case irr::EMIE_RMOUSE_LEFT_UP: // a mouse moves a card with one click
		if(isCard(here.id)) {
			Pick(here.id, here.arg);
			MovePick();
		}
		break;
	default: break;
	}
	return here.id != NOTHING;
}

bool OnEvent(const irr::SEvent& e) {
	if(s_sheet == SIDING && Siding())
		return !mainGame->wMessage->isVisible() && OnSwapEvent(e);
	if(!InDuel())
		return false;
	if(e.EventType == irr::EET_KEY_INPUT_EVENT) {
		const auto& key = e.KeyInput;
		if((key.Key == irr::KEY_ESCAPE || key.Key == irr::KEY_CANCEL) && CampaignMode::IsActive()) { // Android: the Back key
			if(!key.PressedDown) {
				if(s_sheet != NONE)
					Close();
				else if(mainGame->btnPause->isVisible())
					Open(PAUSE);
			}
			return true;
		}
		if(key.Key == irr::KEY_KEY_O && key.Control) { // the engine's own settings window has nothing for a Goat Pro duel
			if(!key.PressedDown && CampaignMode::IsActive())
				Open(SETTINGS);
			return true;
		}
		return false;
	}
	if(e.EventType != irr::EET_MOUSE_INPUT_EVENT)
		return false;
	const vector2di at(e.MouseInput.X, e.MouseInput.Y);
	const bool mine = s_sheet != NONE || s_down.id != NOTHING;
	switch(e.MouseInput.Event) {
	case irr::EMIE_LMOUSE_PRESSED_DOWN:
		s_down = s_sheet == NONE && Covered(at) ? Hit{} : Find(at);
		s_downAt = at;
		s_dragged = false;
		s_scrollFrom = s_scroll;
		if(s_down.id == SOUND || s_down.id == MUSIC)
			DragSlider(at.X);
		return s_sheet != NONE || s_down.id != NOTHING;
	case irr::EMIE_MOUSE_MOVED:
		if(s_down.id == SOUND || s_down.id == MUSIC)
			DragSlider(at.X);
		else if(s_down.id != NOTHING) {
			if(std::abs(at.X - s_downAt.X) + std::abs(at.Y - s_downAt.Y) > U(10))
				s_dragged = true;
			if(s_sheet == RECAP && s_dragged)
				s_scroll = std::clamp(s_scrollFrom + s_downAt.Y - at.Y, 0, s_scrollMax);
		}
		return mine;
	case irr::EMIE_LMOUSE_LEFT_UP: {
		const auto down = std::exchange(s_down, Hit{});
		const bool dragged = std::exchange(s_dragged, false);
		if(down.id == NOTHING || dragged)
			return mine;
		const auto up = Find(at);
		if(up.id == down.id && up.arg == down.arg)
			Click(up.id, up.arg);
		return true;
	}
	case irr::EMIE_MOUSE_WHEEL:
		if(s_sheet == RECAP)
			s_scroll = std::clamp(s_scroll - static_cast<int>(e.MouseInput.Wheel * U(60)), 0, s_scrollMax);
		return s_sheet != NONE;
	default:
		return s_sheet != NONE;
	}
}

// ---------------------------------------------------------------- recording

void OnMessage(uint8_t msg, const uint8_t* buf, uint32_t len) {
	if(!CampaignMode::IsActive() && !CampaignMode::IsReplayOnly())
		return;
	(void)len;
	const auto& info = mainGame->dInfo;
	if(msg == MSG_HINT) {
		const auto type = BufferIO::Read<uint8_t>(buf);
		BufferIO::Read<uint8_t>(buf);
		if(type == HINT_SELECTMSG)
			s_targetNext = BufferIO::Read<uint64_t>(buf) == 549; // "Select an attack target"
		return;
	}
	s_targeting = msg == MSG_SELECT_CARD && s_targetNext.exchange(false);
	if(info.compat_mode)
		return;
	auto place = [&buf] {
		auto loc = CoreUtils::ReadLocInfo(buf, false);
		loc.controler = mainGame->LocalPlayer(loc.controler);
		return loc;
	};
	auto player = [&buf] { return static_cast<int>(mainGame->LocalPlayer(BufferIO::Read<uint8_t>(buf))); };
	auto seen = [](const CoreUtils::loc_info& loc) -> uint32_t {
		const auto* card = mainGame->dField.GetCard(loc.controler, loc.location, loc.sequence);
		return card ? card->code : 0;
	};
	std::lock_guard<std::mutex> lock(s_logMutex);
	if(msg == MSG_START) {
		s_turns.clear();
		s_chain.clear();
		s_bannerAt = 0;
		return;
	}
	if(msg == MSG_NEW_TURN) {
		TurnLog turn;
		turn.player = player();
		turn.number = info.turn + 1;
		for(int i = 0; i < 2; i++)
			turn.from[i] = turn.to[i] = std::max(0, info.lp[i]);
		if(!s_turns.empty()) {
			auto& last = s_turns.back();
			std::copy(turn.from, turn.from + 2, last.to);
			if(turn.player == 0 && last.player == 1 && !last.log.empty() && !info.isReplay && !info.isCatchingUp)
				s_bannerAt = std::max(1u, Now());
		}
		s_turns.push_back(std::move(turn));
		if(s_turns.size() > 6)
			s_turns.pop_front();
		s_chain.clear();
		return;
	}
	if(s_turns.empty())
		return;
	auto& turn = s_turns.back();
	auto add = [&turn](Kind kind, int who, std::vector<uint32_t> cards) -> Entry& {
		turn.log.push_back({ kind, who, std::move(cards) });
		return turn.log.back();
	};
	// cards hit by the same effect share a row
	auto collect = [&](Kind kind, int who, uint32_t code) {
		if(!turn.log.empty() && turn.log.back().kind == kind && turn.log.back().player == who)
			turn.log.back().cards.push_back(code);
		else
			add(kind, who, { code });
	};
	auto lp = [&](Kind kind, int who, int64_t change) {
		const int from = std::max(0, info.lp[who]), to = static_cast<int>(std::clamp<int64_t>(from + change, 0, std::numeric_limits<int>::max()));
		if(from == to)
			return;
		Entry* cause = nullptr;
		if(s_solving > 0 && s_solving <= static_cast<int>(s_chain.size()))
			cause = &turn.log[s_chain[s_solving - 1]];
		else if(!turn.log.empty() && (turn.log.back().kind == ATTACK || turn.log.back().kind == DIRECT || turn.log.back().kind == ACTIVATE))
			cause = &turn.log.back();
		if(!cause || cause->hit >= 0)
			cause = &add(kind, who, cause && !cause->cards.empty() ? std::vector<uint32_t>{ cause->cards.front() } : std::vector<uint32_t>{});
		cause->hit = who;
		cause->from = from;
		cause->to = to;
		turn.to[who] = to;
	};
	switch(msg) {
	case MSG_SUMMONING:
	case MSG_SPSUMMONING:
	case MSG_FLIPSUMMONING: {
		const auto code = BufferIO::Read<uint32_t>(buf);
		const auto loc = place();
		const auto kind = msg == MSG_SUMMONING ? SUMMON : msg == MSG_SPSUMMONING ? SPECIAL : FLIP;
		if(kind == SPECIAL)
			collect(kind, loc.controler, code);
		else
			add(kind, loc.controler, { code });
		break;
	}
	case MSG_SET: {
		const auto code = BufferIO::Read<uint32_t>(buf);
		const auto loc = place();
		collect(loc.location & LOCATION_MZONE ? SET_MONSTER : SET_CARD, loc.controler, code);
		break;
	}
	case MSG_CHAINING: {
		const auto code = BufferIO::Read<uint32_t>(buf);
		place();
		s_chain.push_back(turn.log.size());
		add(ACTIVATE, player(), { code });
		break;
	}
	case MSG_CHAIN_SOLVING: s_solving = BufferIO::Read<uint8_t>(buf); break;
	case MSG_CHAIN_SOLVED: s_solving = 0; break;
	case MSG_CHAIN_END:
		s_solving = 0;
		s_chain.clear();
		break;
	case MSG_CHAIN_NEGATED:
	case MSG_CHAIN_DISABLED: {
		const size_t link = BufferIO::Read<uint8_t>(buf);
		if(link > 0 && link <= s_chain.size())
			turn.log[s_chain[link - 1]].negated = true;
		break;
	}
	case MSG_ATTACK: {
		const auto from = place(), to = place();
		if(to.location)
			add(ATTACK, from.controler, { seen(from), seen(to) });
		else
			add(DIRECT, from.controler, { seen(from) });
		break;
	}
	case MSG_BATTLE: { // a face-down target is known now
		place();
		buf += 9;
		const auto to = place();
		if(to.location && !turn.log.empty() && turn.log.back().kind == ATTACK)
			turn.log.back().cards[1] = seen(to);
		break;
	}
	case MSG_MOVE: {
		const auto code = BufferIO::Read<uint32_t>(buf);
		const auto from = place(), to = place();
		const auto reason = BufferIO::Read<uint32_t>(buf);
		const bool left = (from.location & LOCATION_ONFIELD) && !(from.location & LOCATION_OVERLAY) && !(to.location & LOCATION_ONFIELD);
		const auto shown = code ? code : from.location ? seen(from) : 0;
		if(left && (reason & REASON_DESTROY))
			collect(DESTROYED, from.controler, shown);
		else if(left && (to.location & LOCATION_REMOVED) && !(reason & REASON_COST))
			collect(BANISHED, from.controler, shown);
		else if(left && (to.location & (LOCATION_HAND | LOCATION_DECK | LOCATION_EXTRA)) && !(reason & REASON_COST))
			collect(RETURNED, from.controler, shown);
		else if((from.location & LOCATION_HAND) && (reason & REASON_DISCARD))
			collect(DISCARDED, from.controler, shown);
		else if((to.location & LOCATION_HAND) && (from.location & (LOCATION_DECK | LOCATION_GRAVE | LOCATION_REMOVED)))
			collect(ADDED, to.controler, code);
		else if((from.location & LOCATION_MZONE) && (to.location & LOCATION_MZONE) && from.controler != to.controler)
			collect(CONTROL, to.controler, shown);
		break;
	}
	case MSG_DAMAGE: {
		const auto who = player();
		lp(DAMAGE, who, -static_cast<int64_t>(BufferIO::Read<uint32_t>(buf)));
		break;
	}
	case MSG_RECOVER: {
		const auto who = player();
		lp(RECOVER, who, static_cast<int64_t>(BufferIO::Read<uint32_t>(buf)));
		break;
	}
	case MSG_PAY_LPCOST: {
		const auto who = player();
		lp(COST, who, -static_cast<int64_t>(BufferIO::Read<uint32_t>(buf)));
		break;
	}
	case MSG_LPUPDATE: { // set by a sigil or a modifier
		const auto who = player();
		const auto change = static_cast<int64_t>(BufferIO::Read<uint32_t>(buf)) - info.lp[who];
		lp(change < 0 ? DAMAGE : RECOVER, who, change);
		break;
	}
	default: break;
	}
}

// ---------------------------------------------------------------- reminder

void Quiet(bool on) {
	s_quiet = on;
}
bool HoldPhase(int button) {
	if(s_quiet || !s_prefs.on[REMINDER] || !InDuel() || s_sheet != NONE || button == BUTTON_BP)
		return false;
	auto& field = mainGame->dField;
	const auto msg = mainGame->dInfo.curMsg;
	std::vector<uint32_t> cards;
	s_holdBattle = false;
	if(msg == MSG_SELECT_BATTLECMD) {
		for(const auto* card : field.attackable_cards) {
			if(card && card->attack > 0)
				cards.push_back(card->code);
		}
		if(cards.empty())
			return false;
		s_holdText = epro::format(L(L"{} quái của bạn chưa tấn công.", L"{} of your monsters can still attack."), cards.size());
	} else if(msg == MSG_SELECT_IDLECMD && button == BUTTON_EP) {
		if(mainGame->btnBP->isVisible() && mainGame->btnBP->isEnabled()) {
			for(const auto* card : field.mzone[0]) {
				if(card && card->position == POS_FACEUP_ATTACK && card->attack > 0)
					cards.push_back(card->code);
			}
		}
		if(!cards.empty()) {
			s_holdBattle = true;
			s_holdText = epro::format(L(L"Bạn chưa đánh: {} quái đang ở thế tấn công.", L"You have not battled: {} monsters are in Attack Position."), cards.size());
		} else {
			for(const auto* card : field.summonable_cards) {
				if(card)
					cards.push_back(card->code);
			}
			if(cards.empty())
				return false;
			s_holdText = L(L"Bạn chưa dùng lượt Triệu hồi thường.", L"You have not used your Normal Summon.");
		}
	} else
		return false;
	Open(REMIND);
	s_holdButton = button;
	s_holdCards = std::move(cards);
	return true;
}
void AttackWith(ClientCard* card) {
	s_attacker = card;
}

// ---------------------------------------------------------------- the light on usable cards

namespace {

void Halo(float strength, bool steady) {
	static irr::video::ITexture* tex = nullptr;
	static irr::video::SMaterial mat;
	static bool ready = false;
	auto* driver = mainGame->driver;
	if(!ready) {
		ready = true;
		tex = driver->getTexture("./textures/fx/halo.png");
		mat.Lighting = false;
		mat.BackfaceCulling = false;
		mat.ZBuffer = irr::video::ECFN_DISABLED;
#if (IRRLICHT_VERSION_MAJOR==1 && IRRLICHT_VERSION_MINOR==9)
		mat.ZWriteEnable = irr::video::EZW_OFF;
#else
		mat.ZWriteEnable = false;
#endif
		mat.MaterialType = irr::video::EMT_ONETEXTURE_BLEND;
		mat.MaterialTypeParam = irr::video::pack_textureBlendFunc(irr::video::EBF_SRC_ALPHA, irr::video::EBF_ONE_MINUS_SRC_ALPHA, irr::video::EMFN_MODULATE_1X, irr::video::EAS_VERTEX_COLOR | irr::video::EAS_TEXTURE);
		mat.TextureLayer[0].TextureWrapU = irr::video::ETC_CLAMP_TO_EDGE;
		mat.TextureLayer[0].TextureWrapV = irr::video::ETC_CLAMP_TO_EDGE;
	}
	if(!tex)
		return;
	const float wave = 0.5f + 0.5f * std::sin(static_cast<float>(Now() % 1500) / 1500.0f * 6.28318f);
	const float alpha = steady ? strength : strength * (0.62f + 0.38f * wave), grow = steady ? 1.0f : 1.0f + 0.035f * wave;
	SColor color(DuelFx::GetStyle().accent);
	color.setAlpha(static_cast<irr::u32>(255 * alpha));
	const float x = 0.5f * grow, y = 0.65f * grow; // the picture: a card of 0.7 x 1 and its light
	const irr::video::S3DVertex v[4]{
		{ -x, y, 0, 0, 0, 1, color, 0, 0 }, { x, y, 0, 0, 0, 1, color, 1, 0 },
		{ -x, -y, 0, 0, 0, 1, color, 0, 1 }, { x, -y, 0, 0, 0, 1, color, 1, 1 },
	};
	static constexpr irr::u16 index[6]{ 0, 1, 2, 2, 1, 3 };
	mat.setTexture(0, tex);
	driver->setMaterial(mat);
	DuelFx::DrawMesh(driver, v, 4, index, 2);
}
constexpr uint32_t PLAY = COMMAND_ACTIVATE | COMMAND_SUMMON | COMMAND_SPSUMMON | COMMAND_ATTACK;
bool MyMove() {
	return s_prefs.on[USABLE] && InDuel() && (mainGame->dInfo.curMsg == MSG_SELECT_IDLECMD || mainGame->dInfo.curMsg == MSG_SELECT_BATTLECMD);
}

} // namespace

void DrawUsable(const ClientCard* card) {
	if((card->cmdFlag & PLAY) && (card->location & LOCATION_ONFIELD) && !card->is_moving && MyMove())
		Halo(1.0f, false);
}
void DrawHand(int player) {
	if(!MyMove())
		return;
	for(const auto* card : mainGame->dField.hand[player]) {
		if(!(card->cmdFlag & (PLAY | COMMAND_MSET | COMMAND_SSET)) || card->is_moving)
			continue;
		mainGame->driver->setTransform(irr::video::ETS_WORLD, card->mTransform);
		if(card->cmdFlag & PLAY) { // twice: only the upper edge shows
			Halo(1.0f, false);
			Halo(1.0f, false);
		} else
			Halo(0.35f, true); // it can only be Set
	}
}
void DrawPiles() {
	if(!MyMove())
		return;
	auto& field = mainGame->dField;
	auto light = [](bool usable, const auto& quad, size_t count) {
		if(!usable)
			return;
		irr::core::matrix4 at;
		at.setTranslation({ (quad[0].Pos.X + quad[1].Pos.X) / 2, (quad[0].Pos.Y + quad[2].Pos.Y) / 2, count * 0.01f + 0.02f });
		mainGame->driver->setTransform(irr::video::ETS_WORLD, at);
		Halo(1.0f, false);
	};
	for(int p = 0; p < 2; p++) {
		light(field.deck_act[p], matManager.getDeck()[p], field.deck[p].size());
		light(field.grave_act[p], matManager.getGrave()[p], field.grave[p].size());
		light(field.remove_act[p], matManager.getRemove()[p], field.remove[p].size());
		light(field.extra_act[p], matManager.getExtra()[p], field.extra[p].size());
	}
}

// ---------------------------------------------------------------- battle forecast

namespace {

struct Forecast {
	enum Result { WIN, LOSE, BOTH, NOTHING_DIES, UNKNOWN } result{ UNKNOWN };
	int player{ -1 }, damage{ 0 }; // who loses LP
	bool defending{ false };
	int value{ 0 };                // of the target
};
// from the numbers on the table only: no effects, no piercing
Forecast Foresee(const ClientCard* attacker, const ClientCard* target) {
	Forecast f;
	if(!target) {
		f.result = Forecast::NOTHING_DIES;
		f.player = 1;
		f.damage = std::max(0, attacker->attack);
		return f;
	}
	f.defending = (target->position & POS_DEFENSE) != 0;
	if((target->position & POS_FACEDOWN) || !target->code || attacker->attack < 0)
		return f;
	f.value = f.defending ? target->defense : target->attack;
	if(f.value < 0)
		return f;
	const int gap = attacker->attack - f.value;
	if(gap > 0) {
		f.result = Forecast::WIN;
		if(!f.defending)
			f.player = 1, f.damage = gap;
	} else if(gap < 0) {
		f.result = f.defending ? Forecast::NOTHING_DIES : Forecast::LOSE;
		f.player = 0;
		f.damage = -gap;
	} else
		f.result = f.defending || attacker->attack == 0 ? Forecast::NOTHING_DIES : Forecast::BOTH;
	return f;
}
SColor ResultColor(const Forecast& f) {
	switch(f.result) {
	case Forecast::WIN: return 0xf51d7f3f;
	case Forecast::LOSE: return 0xf5b3202c;
	case Forecast::BOTH: return 0xf5a8641a;
	case Forecast::NOTHING_DIES: return f.player == 0 ? 0xf5b3202c : f.player == 1 ? 0xf51d7f3f : 0xf5474d5c;
	default: return 0xf5474d5c;
	}
}
std::wstring LpText(const Forecast& f) {
	if(f.player < 0 || f.damage == 0)
		return L(L"Không mất LP", L"No LP lost");
	return epro::format(L"{} −{}", f.player == 0 ? L(L"Bạn", L"You") : L(L"Địch", L"Foe"), f.damage);
}
// a label over the half of the monster zone next to the middle of the field (`upper`: the other half, clear of the command menu)
void Badge(const irr::core::vector3df& zone, const wchar_t* title, const Forecast& f, bool upper) {
	auto project = [](const irr::core::vector3df& at) {
		return mainGame->smgr->getSceneCollisionManager()->getScreenCoordinatesFrom3DPosition(at, mainGame->camera);
	};
	const auto middle = project(zone), corner = project(zone + irr::core::vector3df(0.52f, 0.5f, 0));
	const bool lethal = f.player == 1 && f.damage >= mainGame->dInfo.lp[1];
	const bool two = f.result != Forecast::UNKNOWN && f.damage > 0;
	const int w = std::abs(corner.X - middle.X), bottom = upper ? middle.Y + mainGame->Scale(4) : std::max(corner.Y, middle.Y);
	const int line = static_cast<int>(Small()->getDimensionustring(L"Ấg").Height) + mainGame->Scale(1), pad = mainGame->Scale(3);
	const recti r(middle.X - w, bottom - (two ? 2 : 1) * line - 2 * pad, middle.X + w, bottom);
	auto* driver = mainGame->driver;
	driver->draw2DRectangle(SColor(0x90000000), r + vector2di(mainGame->Scale(2), mainGame->Scale(2)));
	driver->draw2DRectangle(ResultColor(f), r);
	driver->draw2DRectangleOutline(r, SColor(lethal ? 0xffffe066 : 0xffffffff));
	const recti in(r.UpperLeftCorner.X + pad, r.UpperLeftCorner.Y + pad, r.LowerRightCorner.X - pad, r.LowerRightCorner.Y - pad);
	if(two) {
		Text({ Small() }, title, { in.UpperLeftCorner.X, in.UpperLeftCorner.Y, in.LowerRightCorner.X, in.UpperLeftCorner.Y + line }, 0xffffffff, CENTER);
		auto lp = LpText(f);
		if(static_cast<int>(Small()->getDimensionustring(lp).Width) > in.getWidth())
			lp = epro::format(L"−{}", f.damage); // the colour says whose
		Text({ Small() }, lethal ? std::wstring(L(L"KẾT LIỄU", L"LETHAL")) : lp, { in.UpperLeftCorner.X, in.UpperLeftCorner.Y + line, in.LowerRightCorner.X, in.LowerRightCorner.Y }, lethal ? 0xffffe066 : 0xffffffff, CENTER);
	} else
		Text({ f.result == Forecast::UNKNOWN ? mainGame->textFont : Small() }, title, in, 0xffffffff, CENTER);
}
const wchar_t* ShortResult(const Forecast& f) {
	switch(f.result) {
	case Forecast::WIN: return L(L"Phá được", L"Destroy");
	case Forecast::LOSE: return L(L"Mất quái", L"You lose it");
	case Forecast::BOTH: return L(L"Cùng vỡ", L"Both die");
	case Forecast::NOTHING_DIES: return L(L"Không phá", L"No kill");
	default: return L"?";
	}
}
// both monsters side by side and what happens, at the bottom where the hand is not needed now
void ForecastPanel(const ClientCard* attacker, const ClientCard* target, const Forecast& f) {
	SetUnit(1024, 560);
	const auto field = mainGame->Resize(302, 0, 1024, 640);
	const int w = std::min(U(430), field.getWidth() - U(16)), h = U(74), x = field.getCenter().X - w / 2, y = field.LowerRightCorner.Y - h - U(6);
	const recti box(x, y, x + w, y + h);
	Frame(T::PANEL, box);
	const int ch = h - U(20), cw = ch * 7 / 10, pad = U(12);
	const recti left(x + pad, y + U(10), x + pad + cw, y + U(10) + ch), right(x + w - pad - cw, y + U(10), x + w - pad, y + U(10) + ch);
	CardPicture(attacker->code, left);
	CardPicture((target->position & POS_FACEUP) ? target->code : 0, right);
	const int mid = x + w / 2, top = y + U(9), low = y + U(36);
	const int gapX = U(20);
	Text({ Big(), mainGame->textFont }, epro::format(L"ATK {}", std::max(0, attacker->attack)), { left.LowerRightCorner.X + U(6), top, mid - gapX, low }, T::Get(T::ATK), CENTER);
	Text({ Big(), mainGame->textFont }, f.result == Forecast::UNKNOWN ? std::wstring(L"?") : epro::format(L"{} {}", f.defending ? L"DEF" : L"ATK", f.value), { mid + gapX, top, right.UpperLeftCorner.X - U(6), low }, T::Get(f.defending ? T::DEF : T::ATK), CENTER);
	Text({ mainGame->textFont }, L"vs", { mid - gapX, top, mid + gapX, low }, T::Get(T::MUTED), CENTER);
	std::wstring line;
	switch(f.result) {
	case Forecast::WIN: line = L(L"Phá hủy mục tiêu", L"The target is destroyed"); break;
	case Forecast::LOSE: line = L(L"Quái của bạn bị phá hủy", L"Your monster is destroyed"); break;
	case Forecast::BOTH: line = L(L"Cả hai bị phá hủy", L"Both are destroyed"); break;
	case Forecast::NOTHING_DIES: line = L(L"Không quái nào bị phá hủy", L"Neither is destroyed"); break;
	default: line = L(L"Lá úp: chưa biết kết quả", L"Face-down: the result is unknown"); break;
	}
	if(f.damage > 0)
		line += L" · " + LpText(f) + L" LP";
	Text({ mainGame->textFont, Small() }, line, { left.LowerRightCorner.X + U(6), low, right.UpperLeftCorner.X - U(6), y + h - U(8) }, T::Get(T::BODY), CENTER);
}

} // namespace

void DrawForecast() {
	if(!InDuel() || !s_prefs.on[FORECAST] || s_sheet != NONE)
		return;
	const auto& game = *mainGame;
	auto& field = mainGame->dField;
	const bool menu = game.dInfo.curMsg == MSG_SELECT_BATTLECMD && game.wCmdMenu->isVisible() && field.clicked_card && (field.clicked_card->cmdFlag & COMMAND_ATTACK);
	const auto* attacker = menu ? field.clicked_card : s_targeting && game.dInfo.curMsg == MSG_SELECT_CARD ? s_attacker : nullptr;
	if(!attacker || std::find(std::begin(field.mzone[0]), std::end(field.mzone[0]), attacker) == std::end(field.mzone[0]))
		return;
	const ClientCard* only = nullptr;
	int count = 0, monsters = 0;
	for(const auto* target : field.mzone[1]) {
		monsters += target != nullptr;
		if(!target || (!menu && !target->is_selectable))
			continue;
		const auto f = Foresee(attacker, target);
		Badge(target->curPos, ShortResult(f), f, menu);
		only = target;
		count++;
	}
	if(menu && !monsters) {
		const auto& zone = matManager.vFieldMzone[1][2];
		Badge({ (zone[0].Pos.X + zone[1].Pos.X) / 2, (zone[0].Pos.Y + zone[2].Pos.Y) / 2, 0 }, L(L"Trực tiếp", L"Direct"), Foresee(attacker, nullptr), true);
	}
	if(menu)
		return; // the menu lies over the rest
	const auto* chosen = count == 1 ? only : field.hovered_card;
	if(chosen && chosen->controler == 1 && chosen->location == LOCATION_MZONE && chosen->is_selectable)
		ForecastPanel(attacker, chosen, Foresee(attacker, chosen));
}

// ---------------------------------------------------------------- HUD

namespace {

constexpr const wchar_t* SPEED_LABELS[SPEED_COUNT]{ L"x1", L"x1.5", L"x2", L"x5" };
void ListGlyph(irr::core::position2di c, irr::video::SColor ink) {
	const int s = U(9), t = std::max(1, U(2.5f));
	for(int i = -1; i <= 1; i++) {
		const int y = c.Y + i * U(7);
		mainGame->driver->draw2DRectangle(ink, recti(c.X - s, y - t / 2, c.X - s + t, y - t / 2 + t));
		mainGame->driver->draw2DRectangle(ink, recti(c.X - s + 2 * t, y - t / 2, c.X + s, y - t / 2 + t));
	}
}

} // namespace

// what the marks without words mean, in the card panel while no card has been looked at
void DrawPrimer(const recti& r) {
	if(!InDuel() || !T::Active())
		return;
	SetUnit(1024, 560);
	const struct { const wchar_t* name; const wchar_t* text; } rows[3]{
		{ L(L"Viền vàng", L"Gold edge"), L(L"Lá dùng được ngay", L"You can use it now") },
		{ L(L"Diễn biến", L"Recap"), L(L"Đối thủ vừa làm gì", L"What just happened") },
		{ L(L"Tốc độ", L"Speed"), L(L"Hoạt ảnh nhanh, chậm", L"How fast it all moves") },
	};
	const int high = U(50), box = U(37), x = r.UpperLeftCorner.X + U(16), right = r.LowerRightCorner.X - U(10);
	int y = r.LowerRightCorner.Y - U(14) - 3 * high;
	mainGame->driver->draw2DRectangle(T::Get(T::LINE, 0.5f), recti(x, y - U(10), right - U(6), y - U(10) + std::max(1, U(1))));
	for(int i = 0; i < 3; ++i, y += high) {
		const recti icon(x, y + (high - box) / 2, x + box, y + (high + box) / 2);
		if(i == 0) {
			const int w = box * 11 / 16, cx = icon.getCenter().X;
			recti card(cx - w / 2, icon.UpperLeftCorner.Y, cx - w / 2 + w, icon.LowerRightCorner.Y);
			for(int k = U(5); k > 0; k--) // the same light as under a card
				mainGame->driver->draw2DRectangle(irr::video::SColor(static_cast<irr::u32>(210 / (k + 1)), 255, 214, 10), recti(card.UpperLeftCorner.X - k, card.UpperLeftCorner.Y - k, card.LowerRightCorner.X + k, card.LowerRightCorner.Y + k));
			CardPicture(0, card);
		} else {
			T::Draw(T::PAUSE, icon);
			if(i == 1)
				ListGlyph(icon.getCenter(), T::Get(T::PAUSE_TEXT));
			else
				Text({ mainGame->textFont, Small() }, SPEED_LABELS[s_prefs.speed], Shrink(icon, U(3)), T::Get(T::PAUSE_TEXT), CENTER);
		}
		const int left = icon.LowerRightCorner.X + U(12), mid = y + high / 2;
		Text({ mainGame->textFont, Small() }, rows[i].name, { left, mid - U(18), right, mid }, T::Get(T::BODY));
		Text({ Small() }, rows[i].text, { left, mid, right, mid + U(17) }, T::Get(T::MUTED));
	}
}
void DrawHud() {
	s_hits.clear();
	const bool in = InDuel();
	if(in != s_inDuel) {
		s_inDuel = in;
		if(s_sheet != SIDING) // it opens as the duel ends
			s_sheet = NONE;
		s_down = {};
		s_attacker = nullptr;
		if(in)
			EnterDuel();
	}
	if(!in || !mainGame->dInfo.isStarted)
		return;
	SetUnit(1024, 560);
	const bool themed = T::Active();
	const auto& hud = T::Layout();
	const auto speed = Design(themed ? hud.speed : recti(985, 56, 1022, 94)), recap = Design(themed ? hud.recap : recti(308, 56, 345, 94));
	const auto ink = T::Get(T::PAUSE_TEXT);
	{
		const auto r = Plate(HUD_SPEED, 0, speed, T::PAUSE);
		Text({ mainGame->textFont, Small() }, SPEED_LABELS[s_prefs.speed], Shrink(r, U(3)), ink, CENTER);
		AddHit(HUD_SPEED, 0, speed, U(4));
	}
	{
		const auto r = Plate(HUD_RECAP, 0, recap, T::PAUSE);
		ListGlyph(r.getCenter(), ink);
		AddHit(HUD_RECAP, 0, recap, U(4));
	}
	const uint32_t shown = s_bannerAt;
	const uint32_t age = shown ? Now() - shown : BANNER_MS;
	if(age >= BANNER_MS || !s_prefs.on[BANNER_ON])
		return;
	if(mainGame->stHintMsg->isVisible() && *mainGame->stHintMsg->getText())
		return; // the game is asking for something in the same place
	std::lock_guard<std::mutex> lock(s_logMutex);
	if(s_turns.size() < 2)
		return;
	const auto& turn = s_turns[s_turns.size() - 2];
	auto r = Design(themed ? hud.banner : recti(476, 54, 854, 102));
	const float t = std::min({ 1.0f, age / 220.0f, (BANNER_MS - age) / 220.0f });
	r += vector2di(0, static_cast<int>((DuelFx::OutCubic(t) - 1.0f) * (r.getHeight() + U(8))));
	Frame(T::TOAST, r);
	std::vector<uint32_t> cards; // what the opponent used, each once
	for(const auto& entry : turn.log) {
		if(entry.player == 1 && entry.kind <= DIRECT && !entry.cards.empty() && std::find(cards.begin(), cards.end(), entry.cards.front()) == cards.end())
			cards.push_back(entry.cards.front());
	}
	const int pad = U(6), ch = r.getHeight() - 2 * pad, cw = ch * 7 / 10;
	int x = r.UpperLeftCorner.X + U(12);
	for(size_t i = 0; i < cards.size() && i < 4; i++, x += cw + U(3))
		CardPicture(cards[i], { x, r.UpperLeftCorner.Y + pad, x + cw, r.UpperLeftCorner.Y + pad + ch });
	x += U(8);
	const int mid = r.getCenter().Y, right = r.LowerRightCorner.X - U(10);
	Text({ mainGame->textFont, Small() }, L(L"Đối thủ vừa làm gì?", L"What did they do?"), { x, r.UpperLeftCorner.Y + U(3), right, mid - U(1) }, T::Get(T::BODY));
	const int lost = turn.from[0] - turn.to[0];
	const auto line = lost > 0 ? epro::format(L(L"Bạn mất {} LP · chạm để xem", L"You lost {} LP · tap to see"), lost)
		: epro::format(L(L"{} hành động · chạm để xem", L"{} actions · tap to see"), turn.log.size());
	Text({ Small() }, line, { x, mid, right, r.LowerRightCorner.Y - U(4) }, T::Get(lost > 0 ? T::DAMAGE : T::MUTED));
	AddHit(HUD_BANNER, 0, r);
}

// ---------------------------------------------------------------- sheets

namespace {

// the box with its title bar and close button; gives the room under the bar
recti Board(recti r, const std::wstring& title) {
	const float t = DuelFx::OutCubic(std::min(1.0f, (Now() - s_openedAt) / 140.0f));
	r += vector2di(0, static_cast<int>((1.0f - t) * U(26)));
	const auto& size = mainGame->window_size;
	const recti all(0, 0, size.Width, size.Height);
	auto dim = T::Get(T::SCRIM);
	dim.setAlpha(static_cast<irr::u32>(std::max<irr::u32>(dim.getAlpha(), 0x88) * t));
	mainGame->driver->draw2DRectangle(dim, all);
	AddHit(OUTSIDE, 0, all);
	AddHit(SHEET_BOX, 0, r);
	Frame(T::PANEL, r);
	const recti bar(r.UpperLeftCorner.X, r.UpperLeftCorner.Y, r.LowerRightCorner.X, r.UpperLeftCorner.Y + U(42));
	Frame(T::HEADER, bar);
	const recti close(bar.LowerRightCorner.X - U(50), bar.UpperLeftCorner.Y + U(4), bar.LowerRightCorner.X - U(8), bar.LowerRightCorner.Y - U(4));
	Text({ Big(), mainGame->textFont }, title, { bar.UpperLeftCorner.X + U(54), bar.UpperLeftCorner.Y, close.UpperLeftCorner.X - U(4), bar.LowerRightCorner.Y }, T::Get(T::HEADER_TEXT), CENTER);
	const auto in = Plate(CLOSE, 0, close, T::BTN);
	const auto c = in.getCenter();
	const auto ink = T::Get(T::BTN_TEXT);
	const int s = U(6), w = std::max(2, U(3));
	for(int k = -s; k <= s; k++) {
		mainGame->driver->draw2DRectangle(ink, recti(c.X + k - w / 2, c.Y + k, c.X + k - w / 2 + w, c.Y + k + 1));
		mainGame->driver->draw2DRectangle(ink, recti(c.X - k - w / 2, c.Y + k, c.X - k - w / 2 + w, c.Y + k + 1));
	}
	AddHit(CLOSE, 0, close, U(6));
	return { r.UpperLeftCorner.X, bar.LowerRightCorner.Y, r.LowerRightCorner.X, r.LowerRightCorner.Y };
}
recti Centered(float w, float h) {
	SetUnit(w + 12, h + 10);
	const auto& size = mainGame->window_size;
	const int x = (static_cast<int>(size.Width) - U(w)) / 2, y = (static_cast<int>(size.Height) - U(h)) / 2;
	return { x, y, x + U(w), y + U(h) };
}

void DrawPause() {
	const auto& info = mainGame->dInfo;
	const auto r = Board(Centered(380, 380), L(L"TẠM DỪNG", L"PAUSED"));
	const int x0 = r.UpperLeftCorner.X + U(24), x1 = r.LowerRightCorner.X - U(24);
	int y = r.UpperLeftCorner.Y + U(12);
	const recti state(x0, y, x1, y + U(48));
	Frame(T::INSET, state);
	const auto names = [&info](int p) {
		const auto& list = (p == 0) == info.isTeam1 ? info.selfnames : info.opponames;
		return list.empty() ? std::wstring() : list.front();
	};
	const int third = state.getWidth() / 3;
	for(int p = 0; p < 2; p++) {
		const int left = p == 0 ? x0 : x1 - third;
		Text({ Small() }, names(p), { left + U(6), y + U(4), left + third - U(6), y + U(22) }, T::Get(T::MUTED), CENTER);
		Text({ Big(), mainGame->textFont }, epro::format(L"{}", std::max(0, info.lp[p])), { left + U(4), y + U(20), left + third - U(4), y + U(45) }, T::Get(p == 0 ? T::MINE : T::FOE), CENTER);
	}
	Text({ Small() }, L(L"Lượt", L"Turn"), { x0 + third, y + U(4), x1 - third, y + U(22) }, T::Get(T::MUTED), CENTER);
	Text({ Big(), mainGame->textFont }, epro::format(L"{}", info.turn), { x0 + third, y + U(20), x1 - third, y + U(45) }, T::Get(T::BODY), CENTER);
	y = state.LowerRightCorner.Y + U(12);
	auto next = [&] {
		const recti b(x0, y, x1, y + U(54));
		y += U(63);
		return b;
	};
	if(s_surrender) {
		const auto rows = T::Wrap(mainGame->textFont, L(L"Đầu hàng ngay bây giờ? Trận này sẽ được tính là thua.", L"Surrender now? This duel will count as a loss."), x1 - x0 - U(16));
		int ty = y + U(18);
		for(const auto& row : rows) {
			Text({ mainGame->textFont }, row, { x0, ty, x1, ty + U(24) }, T::Get(T::BODY), CENTER);
			ty += U(24);
		}
		y += U(126);
		Button(GIVE_UP_NO, 0, next(), T::BTN_PRIMARY, L(L"Đấu tiếp", L"Keep dueling"));
		Button(GIVE_UP_YES, 0, next(), T::BTN_DANGER, L(L"Đầu hàng", L"Surrender"));
		return;
	}
	Button(RESUME, 0, next(), T::BTN_PRIMARY, L(L"Tiếp tục", L"Resume"));
	Button(TO_RECAP, 0, next(), T::BTN, L(L"Xem lại lượt trước", L"Last turns"));
	Button(TO_SETTINGS, 0, next(), T::BTN, L(L"Cài đặt", L"Settings"));
	Button(GIVE_UP, 0, next(), T::BTN_DANGER, L(L"Đầu hàng", L"Surrender"));
}

// a column of titled groups of rows
struct Column {
	int x0, x1, y;
	int row;
	bool first{ true };
	int left{ 0 };

	void Group(const wchar_t* title, int rows) {
		Text({ Big(), mainGame->textFont }, title, { x0 + U(4), y, x1, y + U(26) }, T::Get(T::ATK));
		y += U(27);
		Frame(T::INSET, { x0, y, x1, y + rows * row });
		first = true;
		left = rows;
	}
	// label and explanation; gives the row. `room`: kept free on the right
	recti Row(const wchar_t* label, const wchar_t* note, int room) {
		const recti r(x0, y, x1, y + row);
		if(!first) {
			auto line = T::Get(T::LINE);
			line.setAlpha(line.getAlpha() * 2 / 5);
			mainGame->driver->draw2DRectangle(line, recti(x0 + U(10), y, x1 - U(10), y + std::max(1, U(1))));
		}
		first = false;
		const int tx0 = x0 + U(12), tx1 = x1 - U(12) - room;
		if(note) {
			Text({ mainGame->textFont, Small() }, label, { tx0, y + U(3), tx1, y + row / 2 + U(3) }, T::Get(T::BODY));
			Text({ Small() }, note, { tx0, y + row / 2 + U(1), tx1, y + row - U(3) }, T::Get(T::MUTED));
		} else
			Text({ mainGame->textFont, Small() }, label, { tx0, y, tx1, y + row }, T::Get(T::BODY));
		y += row;
		if(--left == 0)
			y += U(7);
		return r;
	}
	void Switch(Toggle id, const wchar_t* label, const wchar_t* note) {
		const auto r = Row(label, note, U(72));
		const int w = U(60), h = U(32), cy = r.getCenter().Y;
		const float press = DuelFx::Press(&s_keys[TOGGLE * ARGS + id], IsDown(TOGGLE, id));
		Frame(Get(id) ? T::SWITCH_ON : T::SWITCH_OFF, Shrink({ x1 - U(12) - w, cy - h / 2, x1 - U(12), cy - h / 2 + h }, static_cast<int>(std::lround(press * U(2)))));
		AddHit(TOGGLE, id, r);
	}
	void Choice(int id, const wchar_t* label, const wchar_t* note, std::initializer_list<const wchar_t*> options, int chosen) {
		const int w = U(70), gap = U(3), count = static_cast<int>(options.size());
		const auto r = Row(label, note, count * (w + gap) + U(6));
		int x = x1 - U(10) - count * w - (count - 1) * gap, i = 0;
		for(const auto* option : options) {
			const recti b(x, r.UpperLeftCorner.Y + U(4), x + w, r.LowerRightCorner.Y - U(4));
			Button(id, i, b, i == chosen ? T::BTN_PRIMARY : T::BTN, option, false);
			x += w + gap;
			i++;
		}
	}
	void Slider(int id, const wchar_t* label, int value) {
		const int room = U(262);
		const auto r = Row(label, nullptr, room);
		const int cy = r.getCenter().Y, k = U(13);
		const recti number(x1 - U(64), r.UpperLeftCorner.Y, x1 - U(12), r.LowerRightCorner.Y);
		const recti track(x1 - room, cy - U(6), number.UpperLeftCorner.X - U(16), cy + U(6));
		Frame(T::TRACK, track);
		const int at = track.UpperLeftCorner.X + track.getWidth() * value / 100;
		if(value > 0) {
			const recti part(track.UpperLeftCorner.X, track.UpperLeftCorner.Y, at, track.LowerRightCorner.Y);
			Frame(T::BAR_MINE, track, &part);
		}
		Frame(T::KNOB, { at - k, cy - k, at + k, cy + k });
		Text({ mainGame->textFont, Small() }, value ? epro::format(L"{}%", value) : std::wstring(L(L"Tắt", L"Off")), number, T::Get(value ? T::BODY : T::MUTED), RIGHT);
		const int pad = U(22); // DragSlider takes it off again
		AddHit(id, 0, { track.UpperLeftCorner.X - pad, r.UpperLeftCorner.Y, track.LowerRightCorner.X + pad, r.LowerRightCorner.Y });
	}
};

void DrawSettings() {
#if EDOPRO_ANDROID || EDOPRO_IOS
	constexpr bool window = false; // always full screen
#else
	constexpr bool window = true;
#endif
	const auto r = Board(Centered(880, 510), L(L"CÀI ĐẶT TRẬN ĐẤU", L"DUEL SETTINGS"));
	const int pad = U(16), mid = r.getCenter().X, top = r.UpperLeftCorner.Y + U(9);
	const int rows = window ? 7 : 6; // of the longer column, with three titles
	const int row = std::min(U(52), (r.LowerRightCorner.Y - U(10) - top - 3 * U(27) - 2 * U(7)) / rows);
	Column a{ r.UpperLeftCorner.X + pad, mid - U(8), top, row }, b{ mid + U(8), r.LowerRightCorner.X - pad, top, row };
	a.Group(L(L"Nhịp độ", L"Pace"), 2);
	a.Choice(SPEED, L(L"Tốc độ trận đấu", L"Duel speed"), nullptr, { L"x1", L"x1.5", L"x2", L"x5" }, s_prefs.speed);
	a.Choice(FX, L(L"Hiệu ứng hình ảnh", L"Visual effects"), nullptr, { L(L"Tắt", L"Off"), L(L"Nhẹ", L"Light"), L(L"Đầy đủ", L"Full") }, DuelFx::GetLevel());
	a.Group(L(L"Tự động", L"Automation"), 3);
	a.Switch(MUST, L(L"Tự kích hoạt hiệu ứng bắt buộc", L"Auto-activate mandatory effects"), L(L"Không hỏi khi lá bài buộc phải kích hoạt", L"No question when a card has to activate"));
	a.Switch(PLACE, L(L"Tự chọn ô đặt bài", L"Auto-place cards"), L(L"Đặt vào ô trống đầu tiên từ bên trái", L"First free zone from the left"));
	a.Switch(ASK, L(L"Hỏi phản ứng ở mọi thời điểm", L"Ask at every chance to respond"), L(L"Tắt: chỉ hỏi ở những lúc quan trọng", L"Off: only at the moments that matter"));
	a.Group(L(L"Hiển thị", L"Display"), window ? 2 : 1);
	a.Switch(FIELD_ART, L(L"Tranh nền của bài Môi trường", L"Field Spell artwork"), L(L"Bài Môi trường đổi hình mặt sân", L"Field Spells change the look of the field"));
	if constexpr(window)
		a.Switch(FULLSCREEN, L(L"Toàn màn hình", L"Full screen"), nullptr);
	b.Group(L(L"Trợ giúp", L"Assistance"), 4);
	b.Switch(USABLE, L(L"Phát sáng lá dùng được", L"Light up usable cards"), L(L"Sáng mờ: chỉ úp được", L"Faint light: it can only be Set"));
	b.Switch(FORECAST, L(L"Dự đoán kết quả tấn công", L"Battle forecast"), L(L"Theo ATK/DEF đang thấy, chưa tính hiệu ứng", L"From the visible ATK/DEF, without effects"));
	b.Switch(REMINDER, L(L"Nhắc trước khi kết thúc lượt", L"Remind before ending the turn"), L(L"Khi còn quái chưa đánh hoặc chưa triệu hồi", L"Attacks or the Normal Summon are left"));
	b.Switch(BANNER_ON, L(L"Báo lượt vừa rồi của đối thủ", L"Show the opponent's last turn"), L(L"Hiện ngắn ở đầu lượt của bạn", L"A short note as your turn starts"));
	b.Group(L(L"Âm lượng", L"Volume"), 2);
	b.Slider(SOUND, L(L"Âm thanh", L"Sounds"), Volume(false));
	b.Slider(MUSIC, L(L"Nhạc nền", L"Music"), Volume(true));
	const int h = std::min(U(46), r.LowerRightCorner.Y - U(12) - b.y - U(4)), w = (b.x1 - b.x0 - U(10)) / 2, y = r.LowerRightCorner.Y - U(12) - h;
	Button(DEFAULTS, 0, { b.x0, y, b.x0 + w, y + h }, T::BTN, L(L"Về mặc định", L"Defaults"), false);
	Button(CLOSE, 1, { b.x1 - w, y, b.x1, y + h }, T::BTN_PRIMARY, L(L"Xong", L"Done"), false);
}

void DrawEntry(const Entry& e, int index, const recti& r, const recti& clip) {
	static constexpr const wchar_t* verbs[KIND_COUNT][2]{
		{ L"Triệu hồi", L"Summoned" }, { L"Triệu hồi đặc biệt", L"Special Summoned" }, { L"Lật triệu hồi", L"Flip Summoned" },
		{ L"Úp quái", L"Set a monster" }, { L"Úp phép/bẫy", L"Set a Spell/Trap" }, { L"Kích hoạt", L"Activated" },
		{ L"Tấn công", L"Attacked" }, { L"Đánh trực tiếp", L"Attacked directly" }, { L"Bị phá hủy", L"Destroyed" },
		{ L"Bị loại bỏ", L"Banished" }, { L"Bị trả về", L"Returned" }, { L"Bỏ khỏi tay", L"Discarded" },
		{ L"Thêm lên tay", L"Added to hand" }, { L"Đổi chủ sang", L"Taken by" }, { L"Mất LP", L"Lost LP" },
		{ L"Hồi LP", L"Gained LP" }, { L"Trả LP", L"Paid LP" },
	};
	recti seen = r;
	seen.clipAgainst(clip);
	if(seen.getHeight() <= 0)
		return;
	Frame(T::INSET, r, &clip);
	const auto side = T::Get(e.player == 0 ? T::MINE : T::FOE);
	recti mark(r.UpperLeftCorner.X + U(3), r.UpperLeftCorner.Y + U(4), r.UpperLeftCorner.X + U(7), r.LowerRightCorner.Y - U(4));
	mark.clipAgainst(clip);
	if(mark.getHeight() > 0)
		mainGame->driver->draw2DRectangle(side, mark);
	const int ch = r.getHeight() - U(10), cw = ch * 7 / 10, y0 = r.UpperLeftCorner.Y + U(5);
	int x = r.UpperLeftCorner.X + U(12);
	const size_t pictures = std::min<size_t>(e.cards.size(), 3);
	for(size_t i = 0; i < pictures; i++) {
		CardPicture(e.cards[i], { x, y0, x + cw, y0 + ch }, &clip);
		x += cw + U(3);
		if(e.kind == ATTACK && i == 0) {
			Text({ mainGame->textFont }, L"→", { x, y0, x + U(16), y0 + ch }, T::Get(T::MUTED), CENTER, &clip);
			x += U(18);
		}
	}
	x += U(5);
	int right = r.LowerRightCorner.X - U(8);
	const int mid = r.getCenter().Y;
	if(e.hit >= 0) {
		const int change = e.to - e.from;
		const auto big = epro::format(L"{} {}{}", e.hit == 0 ? L(L"Bạn", L"You") : L(L"Địch", L"Foe"), change < 0 ? L"−" : L"+", std::abs(change));
		const auto range = epro::format(L"{} → {}", e.from, e.to);
		const int w = std::max(Width(mainGame->textFont, big), Width(Small(), range));
		const recti box(right - w, r.UpperLeftCorner.Y, right, r.LowerRightCorner.Y);
		Text({ mainGame->textFont }, big, { box.UpperLeftCorner.X, r.UpperLeftCorner.Y + U(6), right, mid + U(2) }, T::Get(change < 0 ? T::DAMAGE : T::RECOVER), RIGHT, &clip);
		Text({ Small() }, range, { box.UpperLeftCorner.X, mid, right, r.LowerRightCorner.Y - U(6) }, T::Get(T::MUTED), RIGHT, &clip);
		right -= w + U(8);
	}
	std::wstring verb = epro::format(L"{}. {}", index + 1, verbs[e.kind][Vi() ? 0 : 1]);
	if(e.kind == CONTROL)
		verb += e.player == 0 ? L(L" bạn", L" you") : L(L" đối thủ", L" the opponent");
	if(e.negated)
		verb += L(L" (bị chặn)", L" (negated)");
	std::wstring names;
	if(e.kind == ATTACK)
		names = CardName(e.cards[0]) + L" → " + CardName(e.cards[1]);
	else if((e.kind == SET_MONSTER || e.kind == SET_CARD) && std::count(e.cards.begin(), e.cards.end(), 0u) == static_cast<int>(e.cards.size()))
		names = epro::format(L(L"{} lá úp", L"{} face-down"), e.cards.size());
	else {
		for(const auto code : e.cards)
			names += (names.empty() ? L"" : L", ") + CardName(code);
	}
	Text({ Small() }, verb, { x, r.UpperLeftCorner.Y + U(6), right, names.empty() ? r.LowerRightCorner.Y - U(6) : mid }, side, LEFT, &clip);
	Text({ mainGame->textFont, Small() }, names, { x, mid - U(1), right, r.LowerRightCorner.Y - U(6) }, T::Get(T::BODY), LEFT, &clip);
	if(!e.cards.empty() && e.cards.front())
		AddHit(ENTRY, index, seen);
}

void DrawRecap() {
	SetUnit(1024, 530);
	// the card panel stays free: touched cards are shown there
	const auto field = mainGame->Resize(302, 0, 1024, 640);
	const auto r = Board(Shrink(field, U(7)), L(L"DIỄN BIẾN CÁC LƯỢT", L"THE LAST TURNS"));
	const int pad = U(14), x0 = r.UpperLeftCorner.X + pad, x1 = r.LowerRightCorner.X - pad;
	int y = r.UpperLeftCorner.Y + U(9);
	std::lock_guard<std::mutex> lock(s_logMutex);
	const int count = std::min<int>(3, static_cast<int>(s_turns.size()));
	if(count == 0) {
		Text({ mainGame->textFont }, L(L"Chưa có lượt nào.", L"No turns yet."), r, T::Get(T::MUTED), CENTER);
		return;
	}
	s_turnTab = std::clamp(s_turnTab, 0, count - 1);
	const int gap = U(8), w = (x1 - x0 - 2 * gap) / 3;
	for(int i = 0; i < count; i++) { // the newest on the right
		const auto& turn = s_turns[s_turns.size() - 1 - i];
		const int slot = count - 1 - i;
		const auto label = epro::format(L(L"Lượt {} · {}", L"Turn {} · {}"), turn.number, turn.player == 0 ? L(L"Bạn", L"You") : L(L"Đối thủ", L"Foe"));
		Button(TURN, i, { x0 + slot * (w + gap), y, x0 + slot * (w + gap) + w, y + U(42) }, i == s_turnTab ? T::BTN_PRIMARY : T::BTN, label, false);
	}
	y += U(48);
	const auto& turn = s_turns[s_turns.size() - 1 - s_turnTab];
	auto change = [&](int p, const wchar_t* who, const recti& place, Align align) {
		const int d = turn.to[p] - turn.from[p];
		Text({ mainGame->textFont, Small() }, d ? epro::format(L"{}: {} → {} LP", who, turn.from[p], turn.to[p]) : epro::format(L"{}: {} LP", who, turn.to[p]), place, T::Get(d < 0 ? T::DAMAGE : d > 0 ? T::RECOVER : T::BODY), align);
	};
	change(0, L(L"Bạn", L"You"), { x0 + U(4), y, r.getCenter().X, y + U(24) }, LEFT);
	change(1, L(L"Đối thủ", L"Foe"), { r.getCenter().X, y, x1 - U(4), y + U(24) }, RIGHT);
	y += U(28);
	const recti view(x0, y, x1, r.LowerRightCorner.Y - U(12));
	const int cell = U(64), step = cell + U(6), total = static_cast<int>((turn.log.size() + 1) / 2) * step - U(6);
	s_scrollMax = std::max(0, total - view.getHeight());
	s_scroll = std::clamp(s_scroll, 0, s_scrollMax);
	const int bar = s_scrollMax > 0 ? U(10) : 0, col = (view.getWidth() - bar - U(8)) / 2;
	if(turn.log.empty())
		Text({ mainGame->textFont }, L(L"Lượt này chưa có gì xảy ra.", L"Nothing happened this turn."), view, T::Get(T::MUTED), CENTER);
	for(int i = 0; i < static_cast<int>(turn.log.size()); i++) {
		const int cx = view.UpperLeftCorner.X + (i % 2) * (col + U(8)), cy = view.UpperLeftCorner.Y + i / 2 * step - s_scroll;
		DrawEntry(turn.log[i], i, { cx, cy, cx + col, cy + cell }, view);
	}
	if(s_scrollMax > 0) {
		const recti track(view.LowerRightCorner.X - U(6), view.UpperLeftCorner.Y, view.LowerRightCorner.X, view.LowerRightCorner.Y);
		const int len = std::max(U(30), track.getHeight() * view.getHeight() / std::max(1, total)), at = track.UpperLeftCorner.Y + (track.getHeight() - len) * s_scroll / s_scrollMax;
		auto back = T::Get(T::LINE);
		mainGame->driver->draw2DRectangle(T::Get(T::LINE, 0.3f), track);
		mainGame->driver->draw2DRectangle(back, recti(track.UpperLeftCorner.X, at, track.LowerRightCorner.X, at + len));
	}
}

void DrawRemind() {
	const auto r = Board(Centered(470, 306), L(L"KẾT THÚC LUÔN?", L"LEAVE NOW?"));
	const int x0 = r.UpperLeftCorner.X + U(22), x1 = r.LowerRightCorner.X - U(22);
	int y = r.UpperLeftCorner.Y + U(10);
	Text({ mainGame->textFont, Small() }, s_holdText, { x0, y, x1, y + U(26) }, T::Get(T::BODY), CENTER);
	y += U(32);
	const int ch = U(84), cw = ch * 7 / 10, gap = U(8), count = static_cast<int>(std::min<size_t>(s_holdCards.size(), 6));
	int x = r.getCenter().X - (count * (cw + gap) - gap) / 2;
	for(int i = 0; i < count; i++, x += cw + gap)
		CardPicture(s_holdCards[i], { x, y, x + cw, y + ch });
	y += ch + U(8);
	const recti never(x0, y, x1, y + U(38));
	const int sw = U(56), sh = U(30);
	const auto label = std::wstring(L(L"Đừng nhắc nữa", L"Don't remind me again"));
	const int lw = Width(mainGame->textFont, label), left = r.getCenter().X - (sw + U(12) + lw) / 2;
	Frame(Get(REMINDER) ? T::SWITCH_OFF : T::SWITCH_ON, { left, y + U(4), left + sw, y + U(4) + sh });
	Text({ mainGame->textFont }, label, { left + sw + U(12), y, x1, y + U(38) }, T::Get(T::BODY));
	AddHit(NEVER_AGAIN, 0, never);
	const int h = U(50), w = (x1 - x0 - U(12)) / 2;
	y = r.LowerRightCorner.Y - U(14) - h;
	Button(LEAVE_ANYWAY, 0, { x0, y, x0 + w, y + h }, T::BTN, s_holdButton == BUTTON_M2 ? L(L"Cứ sang Chính 2", L"Go to Main 2") : L(L"Kết thúc luôn", L"End anyway"));
	if(s_holdBattle)
		Button(TO_BATTLE, 0, { x1 - w, y, x1, y + h }, T::BTN_PRIMARY, L(L"Vào chiến đấu", L"Battle"));
	else
		Button(STAY, 0, { x1 - w, y, x1, y + h }, T::BTN_PRIMARY, L(L"Quay lại", L"Go back"));
}

// The screen between the duels of a match: Main (and Fusion) Deck beside the Side Deck. The first touch shows a card at
// the left, the second one moves it to the other side.
void SwapGrid(int zone, const Deck::Vector& cards, size_t before, const recti& r, const wchar_t* title, bool counted) {
	Frame(T::INSET, r);
	const int pad = U(8), bar = U(30);
	const recti head(r.UpperLeftCorner.X + pad, r.UpperLeftCorner.Y + U(2), r.LowerRightCorner.X - pad, r.UpperLeftCorner.Y + bar);
	const auto count = counted ? epro::format(L"{}/{}", cards.size(), before) : epro::to_wstring(cards.size());
	const int cw = Width(mainGame->textFont, count) + U(4);
	Text({ mainGame->textFont }, count, head, T::Get(!counted ? T::BODY : cards.size() == before ? T::MINE : T::FOE), RIGHT);
	Text({ mainGame->textFont, Small() }, title, { head.UpperLeftCorner.X, head.UpperLeftCorner.Y, head.LowerRightCorner.X - cw, head.LowerRightCorner.Y }, T::Get(T::TITLE_TEXT));
	const recti box(r.UpperLeftCorner.X + pad, r.UpperLeftCorner.Y + bar, r.LowerRightCorner.X - pad, r.LowerRightCorner.Y - pad);
	const int gap = U(4), all = static_cast<int>(cards.size());
	int cols, w, h, stepY;
	const auto arrange = [&](int n) {
		cols = 1;
		w = 0;
		for(int c = 1; c <= n; c++) { // the columns that leave the largest cards
			const int rows = (n + c - 1) / c;
			const int fit = std::min((box.getWidth() + gap) / c - gap, ((box.getHeight() + gap) / rows - gap) * 100 / 146);
			if(fit > w) {
				w = fit;
				cols = c;
			}
		}
		w = std::min(w, U(92));
		h = w * 146 / 100;
		const int rows = (std::max(all, 1) + cols - 1) / cols;
		stepY = rows > 1 ? std::min(h + gap, (box.getHeight() - h) / (rows - 1)) : h + gap;
	};
	arrange(std::max(1, static_cast<int>(before)));
	if(stepY < h * 7 / 8) // a card or two more keep the places of the others, the rows only move closer
		arrange(all);
	const int stepX = cols > 1 ? std::min((box.getWidth() - w) / (cols - 1), w + U(10)) : 0;
	const int x0 = box.UpperLeftCorner.X + (box.getWidth() - stepX * (cols - 1) - w) / 2;
	recti chosen;
	for(int i = 0; i < all; i++) {
		const int x = x0 + i % cols * stepX, y = box.UpperLeftCorner.Y + i / cols * stepY;
		const recti place(x, y, x + w, y + h);
		CardPicture(cards[i]->code, place);
		if(s_swapSent)
			continue;
		if(s_pickZone == zone && s_pickAt == i)
			chosen = place;
		else if(IsDown(zone, i))
			mainGame->driver->draw2DRectangle(SColor(0x40ffffff), place);
		AddHit(zone, i, place, gap / 2);
	}
	if(chosen.getWidth() > 0) {
		CardPicture(cards[s_pickAt]->code, chosen); // whole, over its neighbours
		const float t = std::min(1.0f, (Now() - s_pickedAt) / 260.0f); // it lands: the frame closes in
		const int grow = static_cast<int>((1.0f - DuelFx::OutCubic(t)) * U(16)), thick = std::max(2, U(4));
		for(int k = 0; k <= thick; k++)
			mainGame->driver->draw2DRectangleOutline(Shrink(chosen, -(grow + k)), k == thick ? SColor(0xff000000) : SColor(0xffffd21a));
	}
}
void DrawSiding() {
	SetUnit(1000, 620);
	recti r = Design({ 306, 5, 1019, 635 });
	r += vector2di(0, static_cast<int>((1.0f - DuelFx::OutCubic(std::min(1.0f, (Now() - s_openedAt) / 180.0f))) * U(30)));
	AddHit(SHEET_BOX, 0, r);
	Frame(T::PANEL, r);
	const auto &score = CampaignMode::Telemetry();
	const int duel = score.player_game_wins + score.bot_game_wins + 1;
	const recti bar(r.UpperLeftCorner.X, r.UpperLeftCorner.Y, r.LowerRightCorner.X, r.UpperLeftCorner.Y + U(44));
	Frame(T::HEADER, bar);
	const auto standing = epro::format(L(L"Bạn {} – {} Địch", L"You {} – {} Foe"), score.player_game_wins, score.bot_game_wins);
	const int side = Width(mainGame->textFont, standing) + U(16), pad = U(14);
	Text({ mainGame->textFont }, standing, { bar.LowerRightCorner.X - side - pad, bar.UpperLeftCorner.Y, bar.LowerRightCorner.X - pad - U(4), bar.LowerRightCorner.Y }, T::Get(T::HEADER_TEXT), RIGHT);
	Text({ Big(), mainGame->textFont, Small() }, epro::format(L(L"ĐỔI BÀI TRƯỚC VÁN {}", L"SWAP CARDS BEFORE DUEL {}"), duel),
		{ bar.UpperLeftCorner.X + pad + U(4), bar.UpperLeftCorner.Y, bar.LowerRightCorner.X - side - pad, bar.LowerRightCorner.Y }, T::Get(T::HEADER_TEXT));
	const int x0 = r.UpperLeftCorner.X + pad, x1 = r.LowerRightCorner.X - pad;
	int y = bar.LowerRightCorner.Y + U(4);
	Text({ mainGame->textFont, Small() }, L(L"Chạm một lá để xem, chạm lần nữa để chuyển giữa Main và Side.", L"Tap a card to see it, tap it again to move it between Main and Side."),
		{ x0, y, x1, y + U(26) }, T::Get(T::MUTED));
	y += U(30);
	const int bh = U(48), low = r.LowerRightCorner.Y - U(12) - bh;
	const auto &deck = mainGame->deckBuilder.GetCurrentDeck(), &before = gdeckManager->pre_deck;
	const bool fusions = !before.extra.empty() || !deck.extra.empty() || std::any_of(before.side.begin(), before.side.end(), InExtraDeck);
	const int gap = U(8), room = x1 - x0 - gap, bottom = low - U(10);
	const int mid = x0 + room * 73 / 100;
	const int split = fusions ? bottom - (bottom - y) * 27 / 100 : bottom;
	SwapGrid(SWAP_MAIN, deck.main, before.main.size(), { x0, y, mid, fusions ? split - gap : bottom }, L"MAIN DECK", true);
	if(fusions)
		SwapGrid(SWAP_EXTRA, deck.extra, before.extra.size(), { x0, split, mid, bottom }, L"FUSION DECK", true);
	SwapGrid(SWAP_SIDE, deck.side, before.side.size(), { mid + gap, y, x1, bottom }, L"SIDE DECK", false);
	const recti row(x0, low, x1, low + bh);
	if(s_swapSent) {
		Text({ Big(), mainGame->textFont }, L(L"Chờ đối thủ đổi bài…", L"Waiting for the opponent…"), row, T::Get(T::BODY), CENTER);
		return;
	}
	const int third = (row.getWidth() - 2 * gap) / 3;
	const recti reset(x0, low, x0 + third, low + bh), move(x0 + third + gap, low, x1 - third - gap, low + bh), done(x1 - third, low, x1, low + bh);
	bool changed = deck.main.size() != before.main.size() || deck.extra.size() != before.extra.size() || deck.side.size() != before.side.size();
	for(auto list : { &Deck::main, &Deck::extra, &Deck::side })
		changed = changed || deck.*list != before.*list;
	const auto off = [](const recti& at, const std::wstring& label) {
		Frame(T::BTN_OFF, at);
		Text({ mainGame->textFont, Small() }, label, Shrink(at, U(6)), T::Get(T::PHASE_OFF_TEXT), CENTER);
	};
	const std::wstring undo = L(L"Trả lại như cũ", L"Undo all");
	if(changed)
		Button(SWAP_RESET, 0, reset, T::BTN, undo, false);
	else
		off(reset, undo);
	if(s_pickZone)
		Button(SWAP_MOVE, 0, move, T::BTN, s_pickZone != SWAP_SIDE ? L(L"Cất vào Side", L"Move to Side") : InExtraDeck(deck.side[std::min<size_t>(s_pickAt, deck.side.size() - 1)]) ? L(L"Đưa vào Fusion", L"Move to Fusion") : L(L"Đưa vào Main", L"Move to Main"), false);
	else
		off(move, L(L"Chưa chọn lá nào", L"No card chosen"));
	if(SwapReady())
		Button(SWAP_DONE, 0, done, T::BTN_PRIMARY, changed ? L(L"Vào ván", L"Start duel") : L(L"Giữ nguyên, vào ván", L"Keep it, start duel"));
	else {
		const int over = static_cast<int>(deck.main.size() + deck.extra.size()) - static_cast<int>(before.main.size() + before.extra.size());
		off(done, over > 0 ? epro::format(L(L"Thừa {} lá", L"{} too many"), over) : over < 0 ? epro::format(L(L"Thiếu {} lá", L"{} missing"), -over) : std::wstring(L(L"Sai số lá", L"Wrong count")));
	}
}

} // namespace

void DrawSheet() {
	if(s_sheet == NONE)
		return;
	if(s_sheet == SIDING && Siding()) {
		s_hits.clear();
		if(mainGame->wMessage->isVisible()) // the server refused the deck
			s_swapSent = false;
		else
			DrawSiding();
		return;
	}
	if(!InDuel() || s_sheet == SIDING) {
		s_sheet = NONE;
		return;
	}
	if(s_sheet == REMIND && mainGame->dInfo.curMsg != MSG_SELECT_IDLECMD && mainGame->dInfo.curMsg != MSG_SELECT_BATTLECMD) {
		s_sheet = NONE; // answered elsewhere
		return;
	}
	s_hits.clear();
	switch(s_sheet) {
	case PAUSE: DrawPause(); break;
	case SETTINGS: DrawSettings(); break;
	case RECAP: DrawRecap(); break;
	case REMIND: DrawRemind(); break;
	default: break;
	}
}

std::vector<Target> Targets() {
	std::vector<Target> out;
	for(const auto& hit : s_hits) {
		if(hit.id != OUTSIDE && hit.id != SHEET_BOX)
			out.push_back({ std::string(ID_NAMES[hit.id]) + (hit.arg ? ":" + std::to_string(hit.arg) : ""), hit.box.getCenter(), hit.box });
	}
	return out;
}

} // namespace DuelQol
} // namespace ygo
