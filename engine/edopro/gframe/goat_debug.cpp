// Goat Pro debug bridge (debug APK only). See goat_debug.h.
#include "goat_debug.h"
#include <atomic>
#include <cctype>
#include <sstream>
#include <stdexcept>
#include <chrono>
#include <cstdio>
#include <cstring>
#include <deque>
#include <future>
#include <memory>
#include <mutex>
#include <thread>
#include <nlohmann/json.hpp>
#include <irrlicht.h>
#include "game.h"
#include "utils.h"
#include "client_card.h"
#include "client_field.h"
#include "data_manager.h"
#include "duelclient.h"
#include "duel_qol.h"
#include "duel_scene.h"
#include "dllinterface.h"
#include "materials.h"
#include "menu_handler.h"
#include "bufferio.h"
#include "fmt.h"
#include "ocgapi_constants.h"
#include "CGUIImageButton/CGUIImageButton.h"
#ifndef _WIN32
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/time.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <unistd.h>
#else
#include <winsock2.h>
#include <direct.h>
#endif
#ifdef __ANDROID__
#include <android/log.h>
#endif

namespace ygo {
namespace GoatDebug {

namespace {

using json = nlohmann::json;

std::atomic<bool> g_enabled{ false };
std::atomic<int> g_phase{ 0 };
std::atomic<int> g_turn{ 0 };
std::string g_dir;

std::mutex g_log_mutex;
std::deque<std::string> g_log;
uint64_t g_log_seq = 0; // number of lines ever logged
constexpr size_t LOG_MAX = 4000;

// shot command: frames still to grab, one every g_shot_step frames, written out together at the end
int g_shot_left = 0, g_shot_step = 1, g_shot_wait = 0;
std::vector<irr::video::IImage*> g_shots;

struct Request {
	std::string cmd;
	std::promise<std::string> reply;
};
std::mutex g_req_mutex;
std::deque<std::shared_ptr<Request>> g_requests;

// Simulated input, played one event per frame (main thread only).
struct InputStep {
	int wait_frames;
	irr::SEvent ev;
	bool device{ false }; // the whole way of a real finger instead of the GUI first
};
std::deque<InputStep> g_input;

std::string U8(epro::wstringview s) {
	return BufferIO::EncodeUTF8(s);
}

std::string CardName(uint32_t code) {
	if(code == 0)
		return "(hidden)";
	return U8(gDataManager->GetName(code));
}

const char* Who(int local_player) {
	return local_player == 0 ? "you" : "opp";
}

const char* LocName(uint32_t loc) {
	switch(loc & 0xff) {
	case 0: return "-";
	case LOCATION_DECK: return "deck";
	case LOCATION_HAND: return "hand";
	case LOCATION_MZONE: return "mzone";
	case LOCATION_SZONE: return "szone";
	case LOCATION_GRAVE: return "grave";
	case LOCATION_REMOVED: return "banished";
	case LOCATION_EXTRA: return "extra";
	case LOCATION_OVERLAY: return "overlay";
	default: return "other";
	}
}

const char* PosName(uint32_t pos) {
	switch(pos) {
	case POS_FACEUP_ATTACK: return "atk";
	case POS_FACEDOWN_ATTACK: return "fd_atk";
	case POS_FACEUP_DEFENSE: return "def";
	case POS_FACEDOWN_DEFENSE: return "set";
	default: return (pos & POS_FACEUP) ? "faceup" : (pos & POS_FACEDOWN) ? "facedown" : "-";
	}
}

const char* PhaseName(int phase) {
	switch(phase) {
	case 0x01: return "draw";
	case 0x02: return "standby";
	case 0x04: return "main1";
	case 0x08: return "battle_start";
	case 0x10: return "battle_step";
	case 0x20: return "damage";
	case 0x40: return "damage_cal";
	case 0x80: return "battle";
	case 0x100: return "main2";
	case 0x200: return "end";
	default: return "-";
	}
}

std::string MsgName(uint8_t msg) {
	switch(msg) {
#define M(x) case MSG_##x: return #x;
	M(RETRY) M(HINT) M(WAITING) M(START) M(WIN) M(SELECT_BATTLECMD) M(SELECT_IDLECMD)
	M(SELECT_EFFECTYN) M(SELECT_YESNO) M(SELECT_OPTION) M(SELECT_CARD) M(SELECT_CHAIN)
	M(SELECT_PLACE) M(SELECT_POSITION) M(SELECT_TRIBUTE) M(SORT_CHAIN) M(SELECT_COUNTER)
	M(SELECT_SUM) M(SELECT_DISFIELD) M(SORT_CARD) M(SELECT_UNSELECT_CARD) M(CONFIRM_CARDS)
	M(ANNOUNCE_RACE) M(ANNOUNCE_ATTRIB) M(ANNOUNCE_CARD) M(ANNOUNCE_NUMBER)
	M(ROCK_PAPER_SCISSORS) M(NEW_TURN) M(NEW_PHASE) M(MOVE) M(SUMMONING) M(SPSUMMONING)
	M(FLIPSUMMONING) M(CHAINING) M(CHAIN_SOLVED) M(CHAIN_END) M(DRAW) M(DAMAGE) M(RECOVER)
	M(LPUPDATE) M(PAY_LPCOST) M(ATTACK) M(BATTLE) M(RELOAD_FIELD) M(UPDATE_DATA) M(UPDATE_CARD)
#undef M
	default: return epro::format("MSG_{}", msg);
	}
}

bool IsPrompt(uint8_t msg) {
	switch(msg) {
	case MSG_SELECT_BATTLECMD: case MSG_SELECT_IDLECMD: case MSG_SELECT_EFFECTYN:
	case MSG_SELECT_YESNO: case MSG_SELECT_OPTION: case MSG_SELECT_CARD: case MSG_SELECT_CHAIN:
	case MSG_SELECT_PLACE: case MSG_SELECT_POSITION: case MSG_SELECT_TRIBUTE: case MSG_SORT_CHAIN:
	case MSG_SELECT_COUNTER: case MSG_SELECT_SUM: case MSG_SELECT_DISFIELD: case MSG_SORT_CARD:
	case MSG_SELECT_UNSELECT_CARD: case MSG_ANNOUNCE_RACE: case MSG_ANNOUNCE_ATTRIB:
	case MSG_ANNOUNCE_CARD: case MSG_ANNOUNCE_NUMBER: case MSG_ROCK_PAPER_SCISSORS:
		return true;
	default:
		return false;
	}
}

bool Shown(irr::gui::IGUIElement* e) {
	return e && e->isTrulyVisible();
}

// True while the client shows a prompt that you have not answered yet
// (duel prompts, plus go first/second before the duel).
bool Awaiting() {
	if(Shown(mainGame->wFTSelect))
		return true;
	return mainGame->dInfo.isInDuel && IsPrompt(mainGame->dInfo.curMsg) && !DuelClient::answered.load();
}

json Dialogs() {
	json d = json::array();
	auto add = [&](const char* name, irr::gui::IGUIElement* e) {
		if(Shown(e))
			d.push_back(name);
	};
	if(DuelScene::CoinShown())
		d.push_back("coin");
	if(DuelScene::TossShown())
		d.push_back("toss");
	add("first_second", mainGame->wFTSelect);
	add("message", mainGame->wMessage);
	add("ac_message", mainGame->wACMessage);
	add("yes_no", mainGame->wQuery);
	add("options", mainGame->wOptions);
	add("position", mainGame->wPosSelect);
	add("card_select", mainGame->wCardSelect);
	add("card_display", mainGame->wCardDisplay);
	add("announce_number", mainGame->wANNumber);
	add("pick", mainGame->wPick);
	add("announce_card", mainGame->wANCard);
	add("announce_attribute", mainGame->wANAttribute);
	add("announce_race", mainGame->wANRace);
	add("command_menu", mainGame->wCmdMenu);
	return d;
}

// ---------- GUI ids ----------

const char* IdName(int id) {
	switch(id) {
#define B(x) case x: return #x;
	B(BUTTON_FIRST) B(BUTTON_SECOND) B(BUTTON_YES) B(BUTTON_NO)
	B(BUTTON_POS_AU) B(BUTTON_POS_AD) B(BUTTON_POS_DU) B(BUTTON_POS_DD)
	B(BUTTON_OPTION_PREV) B(BUTTON_OPTION_NEXT) B(BUTTON_OPTION_OK)
	B(BUTTON_OPTION_0) B(BUTTON_OPTION_1) B(BUTTON_OPTION_2) B(BUTTON_OPTION_3) B(BUTTON_OPTION_4)
	B(BUTTON_CARD_0) B(BUTTON_CARD_1) B(BUTTON_CARD_2) B(BUTTON_CARD_3) B(BUTTON_CARD_4)
	B(BUTTON_CARD_SEL_OK) B(BUTTON_CMD_ACTIVATE) B(BUTTON_CMD_SUMMON) B(BUTTON_CMD_SPSUMMON)
	B(BUTTON_CMD_MSET) B(BUTTON_CMD_SSET) B(BUTTON_CMD_REPOS) B(BUTTON_CMD_ATTACK)
	B(BUTTON_CMD_SHOWLIST) B(BUTTON_CMD_SHUFFLE) B(BUTTON_CMD_RESET) B(BUTTON_ANNUMBER_OK)
	B(BUTTON_BP) B(BUTTON_M2) B(BUTTON_EP) B(BUTTON_LEAVE_GAME) B(BUTTON_PAUSE_MENU) B(BUTTON_CMD_CLOSE)
	B(BUTTON_CHAIN_IGNORE) B(BUTTON_CHAIN_ALWAYS) B(BUTTON_CHAIN_WHENAVAIL)
	B(BUTTON_CANCEL_OR_FINISH) B(BUTTON_CLEAR_LOG)
	B(BUTTON_DISPLAY_0) B(BUTTON_DISPLAY_1) B(BUTTON_DISPLAY_2) B(BUTTON_DISPLAY_3) B(BUTTON_DISPLAY_4)
	B(BUTTON_CARD_DISP_OK) B(BUTTON_PICK_ANSWER)
#undef B
	default: return nullptr;
	}
}

int IdFromName(const std::string& s) {
	if(!s.empty() && (std::isdigit(static_cast<unsigned char>(s[0])) || s[0] == '-'))
		return std::stoi(s);
	for(int id = 0; id < 4096; ++id) {
		const char* n = IdName(id);
		if(n && (s == n || ("BUTTON_" + s) == n))
			return id;
	}
	throw std::runtime_error("unknown element name " + s);
}

irr::gui::IGUIElement* FindVisible(irr::gui::IGUIElement* e, int id) {
	if(!e || !e->isVisible())
		return nullptr;
	if(e->getID() == id && e != mainGame->env->getRootGUIElement())
		return e;
	for(auto* child : e->getChildren())
		if(auto* found = FindVisible(child, id))
			return found;
	return nullptr;
}

irr::gui::IGUIElement* FindOrThrow(const std::string& name) {
	const int id = IdFromName(name);
	auto* e = FindVisible(mainGame->env->getRootGUIElement(), id);
	if(!e)
		throw std::runtime_error(epro::format("no visible element with id {}", id));
	return e;
}

void PostGui(irr::gui::IGUIElement* e, irr::gui::EGUI_EVENT_TYPE type) {
	irr::SEvent ev{};
	ev.EventType = irr::EET_GUI_EVENT;
	ev.GUIEvent.Caller = e;
	ev.GUIEvent.Element = nullptr;
	ev.GUIEvent.EventType = type;
	// Straight to the game's receiver: postEventFromUser does not reach it on Android.
	DuelQol::Quiet(true);
	if(auto* receiver = mainGame->device->getEventReceiver())
		receiver->OnEvent(ev);
	DuelQol::Quiet(false);
}

void QueueTap(int x, int y) {
	auto mouse = [x, y](irr::EMOUSE_INPUT_EVENT type, uint32_t buttons) {
		irr::SEvent ev{};
		ev.EventType = irr::EET_MOUSE_INPUT_EVENT;
		ev.MouseInput.X = x;
		ev.MouseInput.Y = y;
		ev.MouseInput.Event = type;
		ev.MouseInput.ButtonStates = buttons;
		return ev;
	};
	g_input.push_back({ 0, mouse(irr::EMIE_MOUSE_MOVED, 0) });
	g_input.push_back({ 2, mouse(irr::EMIE_LMOUSE_PRESSED_DOWN, irr::EMBSM_LEFT) });
	g_input.push_back({ 6, mouse(irr::EMIE_LMOUSE_LEFT_UP, 0) });
}

void QueueDrag(int x, int y, int x2, int y2) {
	auto mouse = [](irr::EMOUSE_INPUT_EVENT type, int x, int y, uint32_t buttons) {
		irr::SEvent ev{};
		ev.EventType = irr::EET_MOUSE_INPUT_EVENT;
		ev.MouseInput.X = x;
		ev.MouseInput.Y = y;
		ev.MouseInput.Event = type;
		ev.MouseInput.ButtonStates = buttons;
		return ev;
	};
	g_input.push_back({ 0, mouse(irr::EMIE_MOUSE_MOVED, x, y, 0), true });
	g_input.push_back({ 2, mouse(irr::EMIE_LMOUSE_PRESSED_DOWN, x, y, irr::EMBSM_LEFT), true });
	for(int i = 1; i <= 10; ++i)
		g_input.push_back({ 2, mouse(irr::EMIE_MOUSE_MOVED, x + (x2 - x) * i / 10, y + (y2 - y) * i / 10, irr::EMBSM_LEFT), true });
	g_input.push_back({ 2, mouse(irr::EMIE_LMOUSE_LEFT_UP, x2, y2, 0), true });
}

// ---------- message parsing ----------

// Bounds-checked little-endian reader over one duel message.
struct Reader {
	const uint8_t* p;
	const uint8_t* end;
	template<typename T>
	bool Read(T& out) {
		if(static_cast<size_t>(end - p) < sizeof(T))
			return false;
		std::memcpy(&out, p, sizeof(T));
		p += sizeof(T);
		return true;
	}
	struct Loc {
		uint8_t con, loc;
		uint32_t seq, pos;
	};
	bool ReadLoc(Loc& l) {
		return Read(l.con) && Read(l.loc) && Read(l.seq) && Read(l.pos);
	}
};

std::string LocText(const Reader::Loc& l) {
	if(l.loc == 0)
		return "-";
	return epro::format("{} {} {}", Who(mainGame->LocalPlayer(l.con)), LocName(l.loc), l.seq);
}

std::string FieldCardName(const Reader::Loc& l) {
	auto* pcard = mainGame->dField.GetCard(mainGame->LocalPlayer(l.con), l.loc, l.seq);
	return pcard ? CardName(pcard->code) : std::string("?");
}

// "{55144522}" -> "Pot of Greed [55144522]" (used by the Lua helpers).
std::string ExpandCodes(const std::string& in) {
	std::string out;
	for(size_t i = 0; i < in.size(); ++i) {
		if(in[i] == '{') {
			size_t j = i + 1;
			while(j < in.size() && std::isdigit(static_cast<unsigned char>(in[j])))
				++j;
			if(j > i + 1 && j < in.size() && in[j] == '}') {
				const auto code = static_cast<uint32_t>(std::stoul(in.substr(i + 1, j - i - 1)));
				out += epro::format("{} [{}]", CardName(code), code);
				i = j;
				continue;
			}
		}
		out.push_back(in[i]);
	}
	return out;
}

// ---------- state ----------

irr::core::vector2di Project(const irr::core::vector3df& pos) {
	return mainGame->smgr->getSceneCollisionManager()->getScreenCoordinatesFrom3DPosition(pos, mainGame->camera);
}

irr::core::vector2di QuadCenter(const Materials::QuadVertex& q) {
	irr::core::vector3df c{};
	for(int i = 0; i < 4; ++i)
		c += q[i].Pos;
	return Project(c / 4.0f);
}

bool TapPoint(ClientCard* pcard, irr::core::vector2di& out) {
	if(pcard->location == LOCATION_HAND) {
		const auto& r = pcard->hand_collision;
		if(r.getArea() > 0) {
			out = r.getCenter();
			return true;
		}
		return false;
	}
	out = Project(pcard->curPos);
	return out.X > -1000 && out.Y > -1000;
}

json CardJson(ClientCard* pcard, bool with_tap) {
	json j;
	j["code"] = pcard->code;
	j["name"] = CardName(pcard->code);
	if(pcard->code >= 1900000000u && pcard->alias)
		j["variant_of"] = pcard->alias;
	j["loc"] = LocName(pcard->location);
	j["seq"] = pcard->sequence;
	j["pos"] = PosName(pcard->position);
	if(pcard->code && (pcard->type & TYPE_MONSTER)) {
		j["atk"] = pcard->attack;
		j["def"] = pcard->defense;
		j["base_atk"] = pcard->base_attack;
		j["base_def"] = pcard->base_defense;
		j["level"] = pcard->level;
	}
	if(pcard->code)
		j["type"] = pcard->type;
	if(pcard->is_selectable)
		j["selectable"] = true;
	if(pcard->is_selected)
		j["selected"] = true;
	if(pcard->cmdFlag)
		j["cmd"] = pcard->cmdFlag; // COMMAND_* bits the card offers right now
	if(!pcard->overlayed.empty())
		j["materials"] = pcard->overlayed.size();
	if(pcard->equipTarget)
		j["equipped_to"] = CardName(pcard->equipTarget->code);
	if(!pcard->counters.empty()) {
		json c = json::object();
		for(const auto& [type, count] : pcard->counters)
			c[std::to_string(type)] = count;
		j["counters"] = c;
	}
	if(with_tap) {
		irr::core::vector2di t;
		if(TapPoint(pcard, t))
			j["tap"] = { t.X, t.Y };
	}
	return j;
}

json CardList(const std::vector<ClientCard*>& list, bool with_tap) {
	json arr = json::array();
	for(auto* pcard : list)
		if(pcard)
			arr.push_back(CardJson(pcard, with_tap));
	return arr;
}

json StatusJson() {
	const auto& di = mainGame->dInfo;
	json j;
	j["in_duel"] = di.isInDuel;
	j["started"] = di.isStarted;
	j["turn"] = di.turn;
	j["phase"] = PhaseName(g_phase.load());
	j["msg"] = MsgName(di.curMsg);
	j["awaiting"] = Awaiting();
	j["dialogs"] = Dialogs();
	j["lp"] = { di.lp[0], di.lp[1] };
	j["input_queue"] = g_input.size();
	return j;
}

json StateJson() {
	auto& f = mainGame->dField;
	json j = StatusJson();
	json players = json::array();
	for(int p = 0; p < 2; ++p) {
		json pj;
		pj["who"] = Who(p);
		pj["lp"] = mainGame->dInfo.lp[p];
		pj["deck"] = f.deck[p].size();
		pj["hand"] = CardList(f.hand[p], true);
		pj["mzone"] = CardList(f.mzone[p], true);
		pj["szone"] = CardList(f.szone[p], true);
		pj["grave"] = CardList(f.grave[p], false);
		pj["banished"] = CardList(f.remove[p], false);
		if(p == 0)
			pj["extra"] = CardList(f.extra[p], false);
		else
			pj["extra"] = f.extra[p].size();
		// the field vertices (matManager.getDeck() & co.) exist only once the duel has laid out its field:
		// before that (rock-paper-scissors, first/second) they are unset pointers
		if(mainGame->dInfo.isStarted) {
			json piles;
			auto pile = [&](const char* name, const std::vector<ClientCard*>& list, const Materials::QuadVertex& quad) {
				auto c = list.empty() ? QuadCenter(quad) : Project(list.back()->curPos);
				piles[name] = { c.X, c.Y };
			};
			pile("deck", f.deck[p], matManager.getDeck()[p]);
			pile("grave", f.grave[p], matManager.getGrave()[p]);
			pile("banished", f.remove[p], matManager.getRemove()[p]);
			pile("extra", f.extra[p], matManager.getExtra()[p]);
			pj["pile_tap"] = piles;
		}
		players.push_back(pj);
	}
	j["players"] = players;
	json chains = json::array();
	for(const auto& ch : f.chains)
		chains.push_back({ { "code", ch.code }, { "name", CardName(ch.code) }, { "who", Who(ch.controler) }, { "solved", ch.solved } });
	j["chain"] = chains;
	if(f.attacker)
		j["attacker"] = CardName(f.attacker->code);
	if(f.attack_target)
		j["attack_target"] = CardName(f.attack_target->code);
	return j;
}

void WalkGui(irr::gui::IGUIElement* e, json& out) {
	if(!e || !e->isVisible())
		return;
	using namespace irr::gui;
	const auto type = e->getType();
	std::string text = e->getText() ? U8(e->getText()) : std::string();
	bool wanted = false;
	switch(type) {
	case EGUIET_BUTTON:
	case EGUIET_CHECK_BOX:
	case EGUIET_COMBO_BOX:
	case EGUIET_EDIT_BOX:
	case EGUIET_LIST_BOX:
	case EGUIET_SCROLL_BAR:
		wanted = true;
		break;
	default:
		wanted = !text.empty();
		break;
	}
	if(wanted) {
		const auto r = e->getAbsoluteClippingRect();
		if(r.getArea() > 0) {
			json j;
			j["type"] = e->getTypeName();
			j["id"] = e->getID();
			if(const char* n = IdName(e->getID()))
				j["name"] = n;
			if(!text.empty())
				j["text"] = text;
			if(!e->isEnabled())
				j["disabled"] = true;
			j["rect"] = { r.UpperLeftCorner.X, r.UpperLeftCorner.Y, r.LowerRightCorner.X, r.LowerRightCorner.Y };
			j["tap"] = { r.getCenter().X, r.getCenter().Y };
			const auto full = e->getAbsolutePosition(); // larger than rect: part of it is cut off
			if(full != r)
				j["full"] = { full.UpperLeftCorner.X, full.UpperLeftCorner.Y, full.LowerRightCorner.X, full.LowerRightCorner.Y };
			if(auto* top = mainGame->env->getRootGUIElement()->getElementFromPoint(r.getCenter())) {
				bool own = false;
				for(auto* q = top; q && !own; q = q->getParent())
					own = q == e;
				if(!own) {
					const char* n = IdName(top->getID());
					j["under"] = n ? std::string(n) : std::string(top->getTypeName()) + "#" + std::to_string(top->getID());
				}
			}
			// the card panel is painted by hand over the widgets below it
			if(mainGame->cardInfoBg && mainGame->wInfos->isVisible() && !j.count("under")) {
				bool own = false;
				for(auto* q = e; q && !own; q = q->getParent())
					own = q == mainGame->wInfos;
				auto shared = mainGame->cardInfoBg->getAbsolutePosition();
				shared.clipAgainst(r);
				if(!own && shared.isValid() && shared.getArea() * 4 > r.getArea())
					j["under"] = "the card panel";
			}
			if(type == EGUIET_LIST_BOX) {
				auto* lb = static_cast<IGUIListBox*>(e);
				j["items"] = lb->getItemCount();
				j["selected_index"] = lb->getSelected();
				if(lb->getItemCount() <= 40) {
					json items = json::array();
					for(irr::u32 i = 0; i < lb->getItemCount(); ++i)
						items.push_back(U8(lb->getListItem(i)));
					j["item_texts"] = items;
				}
			} else if(type == EGUIET_COMBO_BOX) {
				auto* cb = static_cast<IGUIComboBox*>(e);
				j["selected_index"] = cb->getSelected();
				json items = json::array();
				for(irr::u32 i = 0; i < cb->getItemCount(); ++i)
					items.push_back(U8(cb->getItem(i)));
				j["item_texts"] = items;
			} else if(type == EGUIET_CHECK_BOX) {
				j["checked"] = static_cast<IGUICheckBox*>(e)->isChecked();
			} else if(type == EGUIET_SCROLL_BAR) {
				auto* sb = static_cast<IGUIScrollBar*>(e);
				j["value"] = sb->getPos();
				j["max"] = sb->getMax();
			}
			out.push_back(j);
		}
	}
	for(auto* child : e->getChildren())
		WalkGui(child, out);
}

json UiJson() {
	auto& f = mainGame->dField;
	json j = StatusJson();
	const auto size = mainGame->driver->getScreenSize();
	j["screen"] = { size.Width, size.Height };
	if(mainGame->stHintMsg && mainGame->stHintMsg->isVisible())
		j["hint"] = U8(mainGame->stHintMsg->getText());
	json elems = json::array();
	WalkGui(mainGame->env->getRootGUIElement(), elems);
	j["elements"] = elems;
	json own = json::array(); // buttons drawn by duel_qol
	for(const auto& target : DuelQol::Targets())
		own.push_back({ { "name", target.name }, { "tap", { target.at.X, target.at.Y } },
			{ "rect", { target.box.UpperLeftCorner.X, target.box.UpperLeftCorner.Y, target.box.LowerRightCorner.X, target.box.LowerRightCorner.Y } } });
	j["qol"] = own;
	// Card selection dialog: which card each of the 5 picture buttons shows.
	if(mainGame->wCardSelect && mainGame->wCardSelect->isVisible()) {
		json sel = json::array();
		const size_t offset = mainGame->scrCardList->isVisible() ? mainGame->scrCardList->getPos() / 10 : 0;
		for(int i = 0; i < 5; ++i) {
			auto* btn = mainGame->btnCardSelect[i];
			if(!btn || !btn->isVisible())
				continue;
			const size_t idx = offset + i;
			if(idx >= f.selectable_cards.size())
				continue;
			auto r = btn->getAbsoluteClippingRect();
			auto cj = CardJson(f.selectable_cards[idx], false);
			cj["tap"] = { r.getCenter().X, r.getCenter().Y };
			cj["index"] = idx;
			sel.push_back(cj);
		}
		j["select_title"] = U8(mainGame->wCardSelect->getText());
		j["select_cards"] = sel;
		j["select_total"] = f.selectable_cards.size();
		j["select_scroll_offset"] = offset;
	}
	// Field cards that can be picked by tapping them (selection on the field).
	{
		json picks = json::array();
		for(int p = 0; p < 2; ++p) {
			for(auto* list : { &f.hand[p], &f.mzone[p], &f.szone[p] })
				for(auto* pcard : *list)
					if(pcard && pcard->is_selectable)
						picks.push_back(CardJson(pcard, true));
		}
		if(!picks.empty())
			j["field_selectable"] = picks;
	}
	// Zones offered by SELECT_PLACE / SELECT_DISFIELD.
	if(f.selectable_field) {
		json zones = json::array();
		for(int p = 0; p < 2; ++p) {
			for(int seq = 0; seq < 7; ++seq) {
				const uint32_t bit = 1u << (p * 16 + seq);
				if(f.selectable_field & bit) {
					auto c = QuadCenter(matManager.vFieldMzone[p][seq]);
					zones.push_back({ { "who", Who(p) }, { "zone", "mzone" }, { "seq", seq }, { "tap", { c.X, c.Y } } });
				}
			}
			for(int seq = 0; seq < 8; ++seq) {
				const uint32_t bit = 1u << (p * 16 + 8 + seq);
				if(f.selectable_field & bit) {
					auto c = QuadCenter(matManager.getSzone()[p][seq]);
					zones.push_back({ { "who", Who(p) }, { "zone", "szone" }, { "seq", seq }, { "tap", { c.X, c.Y } } });
				}
			}
		}
		j["zones"] = zones;
	}
	if(!f.select_options.empty() && (Shown(mainGame->wOptions) || mainGame->dInfo.curMsg == MSG_SELECT_OPTION)) {
		json opts = json::array();
		for(auto desc : f.select_options)
			opts.push_back(U8(gDataManager->GetDesc(desc, mainGame->dInfo.compat_mode)));
		j["options"] = opts;
	}
	j["select_min"] = f.select_min;
	j["select_max"] = f.select_max;
	return j;
}

json LogJson(size_t n) {
	std::lock_guard<std::mutex> lock(g_log_mutex);
	json j;
	j["seq"] = g_log_seq;
	json lines = json::array();
	const size_t start = g_log.size() > n ? g_log.size() - n : 0;
	for(size_t i = start; i < g_log.size(); ++i)
		lines.push_back(g_log[i]);
	j["lines"] = lines;
	return j;
}

json CardInfoJson(uint32_t code) {
	json j;
	j["code"] = code;
	auto* data = gDataManager->GetCardData(code);
	if(!data) {
		j["error"] = "unknown card";
		return j;
	}
	j["name"] = CardName(code);
	j["alias"] = data->alias;
	j["type"] = data->type;
	j["atk"] = data->attack;
	j["def"] = data->defense;
	j["level"] = data->level;
	j["text"] = U8(gDataManager->GetText(code));
	return j;
}

// ---------- actions ----------

void SendInt(int32_t value) {
	DuelClient::SetResponseI(value);
	DuelClient::SendResponse();
}

json RunLua(const std::string& code) {
	if(g_dir.empty())
		throw std::runtime_error("no debug_dir configured");
	// Core player index of "you": the client maps core -> local with LocalPlayer.
	const int me = mainGame->LocalPlayer(0);
	const std::string path = g_dir + "/cheat.lua";
	FILE* fp = std::fopen(path.data(), "ab");
	if(!fp)
		throw std::runtime_error("cannot write " + path);
	const auto chunk = epro::format("ME,OPP={},{}\ndo\n{}\nend\n", me, 1 - me, code);
	std::fwrite(chunk.data(), 1, chunk.size(), fp);
	std::fclose(fp);
	json j;
	j["queued"] = true;
	if(Awaiting() && mainGame->dInfo.curMsg == MSG_SELECT_IDLECMD) {
		// Debug idle refresh (ocgcore patch): the engine adjusts, runs the queue
		// in goat_debug.lua, then offers the Main Phase commands again.
		SendInt(9);
		j["applied"] = "now";
	} else {
		j["applied"] = "at the engine's next adjust (not in your Main Phase prompt)";
	}
	Log("lua> " + code);
	return j;
}

std::string Handle(const std::string& line) {
	std::string cmd = line, arg;
	if(auto sp = line.find(' '); sp != std::string::npos) {
		cmd = line.substr(0, sp);
		arg = line.substr(sp + 1);
	}
	auto split2 = [&](std::string& a, std::string& b) {
		auto sp = arg.find(' ');
		if(sp == std::string::npos)
			throw std::runtime_error("expected two arguments");
		a = arg.substr(0, sp);
		b = arg.substr(sp + 1);
	};
	json j;
	try {
		if(cmd == "ping") {
			std::lock_guard<epro::mutex> lock(mainGame->gMutex);
			j = StatusJson();
			j["ok"] = true;
		} else if(cmd == "state") {
			std::lock_guard<epro::mutex> lock(mainGame->gMutex);
			j = StateJson();
		} else if(cmd == "ui") {
			std::lock_guard<epro::mutex> lock(mainGame->gMutex);
			j = UiJson();
		} else if(cmd == "log") {
			j = LogJson(arg.empty() ? 60 : std::stoul(arg));
		} else if(cmd == "card") {
			j = CardInfoJson(static_cast<uint32_t>(std::stoul(arg)));
		} else if(cmd == "tap") {
			std::string a, b;
			split2(a, b);
			QueueTap(std::stoi(a), std::stoi(b));
			j["ok"] = true;
		} else if(cmd == "drag") { // drag x y x2 y2: a finger that pushes something along
			std::istringstream in(arg);
			int x = 0, y = 0, x2 = 0, y2 = 0;
			in >> x >> y >> x2 >> y2;
			QueueDrag(x, y, x2, y2);
			j["ok"] = true;
		} else if(cmd == "hover") { // the pointer rests there: what a held finger or a mouse shows
			std::string a, b;
			split2(a, b);
			irr::SEvent ev{};
			ev.EventType = irr::EET_MOUSE_INPUT_EVENT;
			ev.MouseInput.Event = irr::EMIE_MOUSE_MOVED;
			ev.MouseInput.X = std::stoi(a);
			ev.MouseInput.Y = std::stoi(b);
			g_input.push_back({ 0, ev });
			j["ok"] = true;
		} else if(cmd == "button") {
			auto* e = FindOrThrow(arg);
			if(!e->isEnabled())
				throw std::runtime_error("button is disabled");
			PostGui(e, irr::gui::EGET_BUTTON_CLICKED);
			j["ok"] = true;
		} else if(cmd == "check") {
			std::string a, b;
			split2(a, b);
			auto* e = static_cast<irr::gui::IGUICheckBox*>(FindOrThrow(a));
			e->setChecked(b == "1");
			PostGui(e, irr::gui::EGET_CHECKBOX_CHANGED);
			j["ok"] = true;
		} else if(cmd == "listbox") {
			std::string a, b;
			split2(a, b);
			auto* e = static_cast<irr::gui::IGUIListBox*>(FindOrThrow(a));
			e->setSelected(std::stoi(b));
			PostGui(e, irr::gui::EGET_LISTBOX_CHANGED);
			PostGui(e, irr::gui::EGET_LISTBOX_SELECTED_AGAIN);
			j["ok"] = true;
		} else if(cmd == "combo") {
			std::string a, b;
			split2(a, b);
			auto* e = static_cast<irr::gui::IGUIComboBox*>(FindOrThrow(a));
			e->setSelected(std::stoi(b));
			PostGui(e, irr::gui::EGET_COMBO_BOX_CHANGED);
			j["ok"] = true;
		} else if(cmd == "text") {
			std::string a, b;
			split2(a, b);
			auto* e = FindOrThrow(a);
			e->setText(BufferIO::DecodeUTF8(b).data());
			PostGui(e, irr::gui::EGET_EDITBOX_CHANGED);
			j["ok"] = true;
		} else if(cmd == "respond") {
			if(!Awaiting())
				throw std::runtime_error("no prompt is waiting for an answer");
			SendInt(static_cast<int32_t>(std::stol(arg)));
			j["ok"] = true;
		} else if(cmd == "respondhex") {
			if(!Awaiting())
				throw std::runtime_error("no prompt is waiting for an answer");
			std::vector<uint8_t> bytes;
			for(size_t i = 0; i + 1 < arg.size(); i += 2)
				bytes.push_back(static_cast<uint8_t>(std::stoul(arg.substr(i, 2), nullptr, 16)));
			DuelClient::SetResponseB(bytes.data(), bytes.size());
			DuelClient::SendResponse();
			j["ok"] = true;
		} else if(cmd == "lua") {
			j = RunLua(arg);
		} else if(cmd == "coin") { // plays the toss again over the duel, to look at it
			std::lock_guard<epro::mutex> lock(mainGame->gMutex);
			if(arg == "heads" || arg == "tails")
				DuelScene::CoinToss(arg == "heads", mainGame->dInfo.opponames.empty() ? std::wstring{} : mainGame->dInfo.opponames.front());
			else if(arg == "first" || arg == "second")
				DuelScene::CoinVerdict(arg == "first");
			else
				DuelScene::CoinEnd();
			j["ok"] = true;
		} else if(cmd == "toss") { // the box of an effect, to look at it
			std::lock_guard<epro::mutex> lock(mainGame->gMutex);
			std::vector<std::string> words;
			for(size_t pos = 0; pos < arg.size();) {
				const auto end = std::min(arg.find(' ', pos), arg.size());
				words.push_back(arg.substr(pos, end - pos));
				pos = end + 1;
			}
			if(words.size() < 2)
				throw std::runtime_error("toss coin|dice <results> [mine|foe] [heads|tails|-] [name]; toss ask <name>");
			if(words[0] == "ask")
				DuelScene::AskToss(BufferIO::DecodeUTF8(words[1]));
			else {
				std::vector<uint8_t> results;
				for(char c : words[1]) {
					if(c >= '0' && c <= '9')
						results.push_back(static_cast<uint8_t>(c - '0'));
				}
				std::string name;
				for(size_t i = 4; i < words.size(); i++)
					name += (name.empty() ? "" : " ") + words[i];
				DuelScene::TossPieces(words[0] == "dice", results, words.size() < 3 || words[2] != "foe", BufferIO::DecodeUTF8(name),
					words.size() < 4 || words[3] == "-" ? -1 : words[3] == "heads");
			}
			j["ok"] = true;
		} else if(cmd == "shot") {
			if(!arg.empty()) {
				std::string a, b;
				split2(a, b);
				g_shot_left = std::max(1, std::min(60, std::stoi(a)));
				g_shot_step = std::max(1, std::stoi(b));
				g_shot_wait = 0;
			}
			j["left"] = g_shot_left;
			j["dir"] = g_dir;
			j["ok"] = true;
		} else {
			j["error"] = "unknown command; see goat_debug.h";
		}
	} catch(const std::exception& e) {
		j["error"] = e.what();
	}
	return j.dump(-1, ' ', false, json::error_handler_t::replace);
}

#ifdef _WIN32
// Windows debug build (tools/build_windows.py --debug): the same bridge over Winsock.
using sock_t = SOCKET;
static void CloseSock(sock_t s) { closesocket(s); }
static bool BadSock(sock_t s) { return s == INVALID_SOCKET; }
#else
using sock_t = int;
static void CloseSock(sock_t s) { close(s); }
static bool BadSock(sock_t s) { return s < 0; }
#endif

void ServerLoop(uint16_t port) {
#ifdef _WIN32
	WSADATA wsa; // reference counted; the bridge starts before the client's own WSAStartup
	WSAStartup(MAKEWORD(2, 2), &wsa);
#endif
	sock_t srv = socket(AF_INET, SOCK_STREAM, 0);
	if(BadSock(srv)) {
		Log("debug bridge: socket() failed");
		return;
	}
#ifndef _WIN32
	int one = 1;
	setsockopt(srv, SOL_SOCKET, SO_REUSEADDR, &one, sizeof(one));
#endif
	sockaddr_in addr{};
	addr.sin_family = AF_INET;
	addr.sin_port = htons(port);
	addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	if(bind(srv, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) < 0 || listen(srv, 4) < 0) {
		Log(epro::format("debug bridge: cannot listen on port {}", port));
		CloseSock(srv);
		return;
	}
	Log(epro::format("debug bridge listening on 127.0.0.1:{}", port));
	for(;;) {
		sock_t cli = accept(srv, nullptr, nullptr);
		if(BadSock(cli))
			continue;
#ifdef _WIN32
		DWORD tv = 3000;
		setsockopt(cli, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&tv), sizeof(tv));
#else
		timeval tv{ 3, 0 };
		setsockopt(cli, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
#endif
		std::string line;
		char ch;
		while(line.size() < 65536 && recv(cli, &ch, 1, 0) == 1 && ch != '\n')
			if(ch != '\r')
				line.push_back(ch);
		auto req = std::make_shared<Request>();
		req->cmd = line;
		auto fut = req->reply.get_future();
		{
			std::lock_guard<std::mutex> lock(g_req_mutex);
			g_requests.push_back(req);
		}
		std::string out;
		if(fut.wait_for(std::chrono::seconds(5)) == std::future_status::ready)
			out = fut.get();
		else
			out = R"({"error":"timeout: main loop did not answer"})";
		out.push_back('\n');
		size_t sent = 0;
		while(sent < out.size()) {
			auto n = send(cli, out.data() + sent, static_cast<int>(out.size() - sent), 0);
			if(n <= 0)
				break;
			sent += static_cast<size_t>(n);
		}
		CloseSock(cli);
	}
}

} // namespace

void Start(uint16_t port, const std::string& dir) {
	if(g_enabled.exchange(true))
		return;
	g_dir = dir;
	while(!g_dir.empty() && g_dir.back() == '/')
		g_dir.pop_back();
	if(!g_dir.empty()) {
#ifdef _WIN32
		_mkdir(g_dir.data());
#else
		mkdir(g_dir.data(), 0770);
#endif
		std::remove((g_dir + "/cheat.lua").data()); // stale queue from an earlier duel
	}
	std::thread(ServerLoop, port).detach();
}

bool Enabled() {
	return g_enabled.load();
}

void Capture(irr::video::IVideoDriver* driver) {
	if(!g_enabled || g_shot_left <= 0 || g_shot_wait-- > 0)
		return;
	g_shot_wait = g_shot_step - 1;
	if(auto* img = driver->createScreenShot())
		g_shots.push_back(img);
	if(g_shot_left > 1) {
		--g_shot_left;
		return;
	}
	for(size_t i = 0; i < g_shots.size(); ++i) {
		char name[32];
		snprintf(name, sizeof(name), "/shot_%02d.png", static_cast<int>(i));
		const auto path = Utils::ToPathString(g_dir + name);
		driver->writeImageToFile(g_shots[i], { path.data(), static_cast<irr::u32>(path.size()) });
		g_shots[i]->drop();
	}
	g_shots.clear();
	g_shot_left = 0;
}

void Tick() {
	if(!g_enabled.load())
		return;
	std::deque<std::shared_ptr<Request>> pending;
	{
		std::lock_guard<std::mutex> lock(g_req_mutex);
		pending.swap(g_requests);
	}
	for(auto& req : pending)
		req->reply.set_value(Handle(req->cmd));
	if(!g_input.empty()) {
		auto& step = g_input.front();
		if(step.wait_frames > 0) {
			--step.wait_frames;
		} else {
			auto ev = step.ev;
			const bool device = step.device;
			g_input.pop_front();
			// the sheets over the duel, then the GUI (buttons, lists), then the game's receiver (cards on the field)
			if(device)
				mainGame->device->postEventFromUser(ev);
			else if(!DuelQol::OnEvent(ev) && !mainGame->env->postEventFromUser(ev)) {
				if(auto* receiver = mainGame->device->getEventReceiver())
					receiver->OnEvent(ev);
			}
		}
	}
}

void Log(const std::string& line) {
	if(!g_enabled.load())
		return;
#ifdef __ANDROID__
	__android_log_print(ANDROID_LOG_INFO, "GoatDebug", "%s", line.data());
#endif
	std::lock_guard<std::mutex> lock(g_log_mutex);
	g_log.push_back(line);
	++g_log_seq;
	while(g_log.size() > LOG_MAX)
		g_log.pop_front();
}

void CoreMessage(const std::string& line) {
	if(!g_enabled.load())
		return;
	Log("[core] " + ExpandCodes(line));
}

void SetupDuel(const Duel* pduel) {
	if(!g_enabled.load() || !pduel)
		return;
	const auto init = epro::format("GOAT_DEBUG_CHEAT_FILE=[[{}/cheat.lua]]", g_dir);
	pduel->LoadScript(init.data(), static_cast<uint32_t>(init.size()), "goat_debug_init.lua");
	if(!mainGame->LoadScript(pduel, "goat_debug.lua"))
		Log("debug bridge: goat_debug.lua not found, lua command disabled");
}

void OnMessage(uint8_t msg, const uint8_t* buf, uint32_t len) {
	if(!g_enabled.load() || mainGame->dInfo.compat_mode)
		return;
	Reader r{ buf, buf + len };
	auto P = [](uint8_t p) { return Who(mainGame->LocalPlayer(p)); };
	switch(msg) {
	case MSG_NEW_TURN: {
		uint8_t p;
		if(r.Read(p))
			Log(epro::format("==== TURN {} ({}) ====", ++g_turn, P(p)));
		break;
	}
	case MSG_NEW_PHASE: {
		uint16_t phase;
		if(r.Read(phase)) {
			g_phase = phase;
			Log(epro::format("-- {}", PhaseName(phase)));
		}
		break;
	}
	case MSG_DRAW: {
		uint8_t p;
		uint32_t count;
		if(!r.Read(p) || !r.Read(count))
			break;
		std::string names;
		for(uint32_t i = 0; i < count; ++i) {
			uint32_t code, pos;
			if(!r.Read(code) || !r.Read(pos))
				break;
			names += (i ? ", " : "") + CardName(code & 0x7fffffff);
		}
		Log(epro::format("{} draw {}: {}", P(p), count, names));
		break;
	}
	case MSG_MOVE: {
		uint32_t code, reason;
		Reader::Loc from, to;
		if(r.Read(code) && r.ReadLoc(from) && r.ReadLoc(to) && r.Read(reason))
			Log(epro::format("move {} [{}]: {} -> {} (reason 0x{:x})", CardName(code), code, LocText(from), LocText(to), reason));
		break;
	}
	case MSG_POS_CHANGE: {
		uint32_t code;
		uint8_t con, loc, seq, prev, cur;
		if(r.Read(code) && r.Read(con) && r.Read(loc) && r.Read(seq) && r.Read(prev) && r.Read(cur))
			Log(epro::format("position {}: {} -> {}", CardName(code), PosName(prev), PosName(cur)));
		break;
	}
	case MSG_SUMMONING:
	case MSG_SPSUMMONING:
	case MSG_FLIPSUMMONING: {
		uint32_t code;
		Reader::Loc at;
		const char* kind = msg == MSG_SUMMONING ? "summon" : msg == MSG_SPSUMMONING ? "special summon" : "flip summon";
		if(r.Read(code) && r.ReadLoc(at))
			Log(epro::format("{} {} [{}] at {}", kind, CardName(code), code, LocText(at)));
		break;
	}
	case MSG_SET: {
		uint32_t code;
		Reader::Loc at;
		if(r.Read(code) && r.ReadLoc(at))
			Log(epro::format("set {} at {}", CardName(code), LocText(at)));
		break;
	}
	case MSG_CHAINING: {
		uint32_t code;
		Reader::Loc at;
		uint8_t cc;
		if(r.Read(code) && r.ReadLoc(at) && r.Read(cc))
			Log(epro::format("activate {} [{}] by {} from {}", CardName(code), code, P(cc), LocText(at)));
		break;
	}
	case MSG_CHAIN_SOLVED:
		Log("chain link resolved");
		break;
	case MSG_CHAIN_END:
		Log("chain ended");
		break;
	case MSG_CHAIN_NEGATED:
		Log("chain link: activation NEGATED");
		break;
	case MSG_CHAIN_DISABLED:
		Log("chain link: effect NEGATED");
		break;
	case MSG_DAMAGE:
	case MSG_RECOVER:
	case MSG_PAY_LPCOST:
	case MSG_LPUPDATE: {
		uint8_t p;
		uint32_t v;
		const char* kind = msg == MSG_DAMAGE ? "takes damage" : msg == MSG_RECOVER ? "gains LP" : msg == MSG_PAY_LPCOST ? "pays LP" : "LP set to";
		if(r.Read(p) && r.Read(v))
			Log(epro::format("{} {} {}", P(p), kind, v));
		break;
	}
	case MSG_ATTACK: {
		Reader::Loc a, t;
		if(r.ReadLoc(a) && r.ReadLoc(t))
			Log(epro::format("attack: {} -> {}", FieldCardName(a), t.loc ? FieldCardName(t) : std::string("direct")));
		break;
	}
	case MSG_BATTLE:
		Log("battle damage calculation");
		break;
	case MSG_EQUIP:
		Log("equip");
		break;
	case MSG_SHUFFLE_HAND:
	case MSG_SHUFFLE_DECK:
		break;
	case MSG_TOSS_COIN:
	case MSG_TOSS_DICE: {
		uint8_t p, count;
		if(r.Read(p) && r.Read(count)) {
			std::string res;
			for(uint8_t i = 0; i < count; ++i) {
				uint8_t v;
				if(!r.Read(v))
					break;
				res += epro::format("{} ", v);
			}
			Log(epro::format("{} {}: {}", P(p), msg == MSG_TOSS_COIN ? "coin" : "dice", res));
		}
		break;
	}
	case MSG_WIN: {
		uint8_t p, type;
		if(r.Read(p) && r.Read(type))
			Log(epro::format("==== WIN: {} (reason {}) ====", p < 2 ? P(p) : "draw", type));
		break;
	}
	case MSG_RETRY:
		Log("!! RETRY: the engine rejected the last response");
		break;
	default:
		if(IsPrompt(msg))
			Log(epro::format("? waiting for you: {}", MsgName(msg)));
		break;
	}
}

}
}
