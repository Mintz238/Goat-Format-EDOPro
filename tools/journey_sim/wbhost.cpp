// PC duel host for WindBot-vs-WindBot tests: the real ocgcore + the real card scripts, speaking the EDOPro
// network protocol to two WindBot clients. It is a trimmed port of gframe/generic_duel.cpp (1 vs 1, no
// relay/tag/side/rematch), including the hidden-information filtering and the MSG_UPDATE_* refreshes the
// bots depend on, so a bot sees exactly what it sees in the app.
//
//   wbhost <scenario file>
//
// Scenario lines (same words as sim.cpp):  cards <tsv> | row <9 numbers> | scripts <dir> |
//   variant <code> <base> <alias> <n> <mod> <value>[:<grown>]... | rulecard <code> <env> <value> [<grown> [<data>...]] |
//   rule <client> <code> | lpc <client> <lp> <lp cap> [<start hand>] (per-side start LP, as in a Journey duel) |
//   seed <n> | port <n> | lp <n> | maxturns <n> | timeout <seconds a bot may think> | trace
//
// A "STATS" line before RESULT gives, per client: battle/effect damage taken, LP recovered, attacks declared,
// Flip monsters Normal Summoned face-up / Set, and on which turn each client's LP first dropped below half.
//
// Output lines (stdout): "ERR <lua error>", "RETRY ...", "RESULT winner=<client 0|1|-1> ..." (last line). Signs of trouble:
// "SLOW" (a bot thought long over one question), "TIRING" (a turn with very many questions or much thinking), "REPEAT" (the
// same question with the same answer many times in one turn), "CHAINS" (one card activated many times in one turn),
// "BREAK" (the core cut a loop, rule BREAK),
// "WIN seat=<n> why=<reason of the core: 1 LP, 2 deck-out, else a card>".
#include <algorithm>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <map>
#include <random>
#include <sstream>
#include <string>
#include <unordered_map>
#include <vector>
#include <winsock2.h>
#include <ws2tcpip.h>
#include "ocgapi.h"
#include "ocgapi_constants.h"

namespace {

// ------------------------------------------------------------------ card data / scripts (as sim.cpp)
struct Card {
	uint32_t alias{}, type{}, level{}, attribute{}, lscale{}, rscale{};
	uint64_t race{};
	int32_t atk{}, def{};
	uint16_t setcodes[5]{};
};
std::unordered_map<uint32_t, Card> cards;
std::vector<std::string> script_dirs;
std::map<std::string, std::string> virtual_scripts;
int script_errors = 0;
bool trace = false;

Card parse_row(std::istream& r, uint32_t& id) {
	uint64_t setcode;
	uint32_t level;
	Card c;
	r >> id >> c.alias >> setcode >> c.type >> c.atk >> c.def >> level >> c.race >> c.attribute;
	c.level = level & 0xff;
	c.lscale = (level >> 24) & 0xff;
	c.rscale = (level >> 16) & 0xff;
	for(int i = 0; i < 4; ++i)
		c.setcodes[i] = static_cast<uint16_t>(setcode >> (16 * i));
	return c;
}

void read_card(void*, uint32_t code, OCG_CardData* data) {
	std::memset(data, 0, sizeof(*data));
	auto it = cards.find(code);
	if(it == cards.end())
		return;
	auto& c = it->second;
	data->code = code;
	data->alias = c.alias;
	data->setcodes = const_cast<uint16_t*>(c.setcodes);
	data->type = c.type;
	data->level = c.level;
	data->attribute = c.attribute;
	data->race = c.race;
	data->attack = c.atk;
	data->defense = c.def;
	data->lscale = c.lscale;
	data->rscale = c.rscale;
}

bool load_text(OCG_Duel duel, const std::string& text, const char* name) {
	return OCG_LoadScript(duel, text.data(), static_cast<uint32_t>(text.size()), name) != 0;
}

int read_script(void*, OCG_Duel duel, const char* name) {
	auto v = virtual_scripts.find(name);
	if(v != virtual_scripts.end())
		return load_text(duel, v->second, name) ? 1 : 0;
	for(const auto& dir : script_dirs) {
		std::ifstream f(dir + "/" + name, std::ios::binary);
		if(f) {
			std::stringstream ss;
			ss << f.rdbuf();
			return load_text(duel, ss.str(), name) ? 1 : 0;
		}
	}
	return 0;
}

void log_message(void*, const char* text, int type) {
	if(type == OCG_LOG_TYPE_ERROR) {
		++script_errors;
		std::printf("ERR %s\n", text);
		std::fflush(stdout);
	} else if(trace)
		std::printf("MSG %s\n", text);
}

// ------------------------------------------------------------------ network
enum Ctos { CTOS_RESPONSE = 1, CTOS_UPDATE_DECK = 2, CTOS_HAND_RESULT = 3, CTOS_TP_RESULT = 4, CTOS_PLAYER_INFO = 0x10,
	CTOS_JOIN_GAME = 0x12, CTOS_HS_READY = 0x22 };
enum Stoc { STOC_GAME_MSG = 1, STOC_SELECT_HAND = 3, STOC_SELECT_TP = 4, STOC_JOIN_GAME = 0x12, STOC_TYPE_CHANGE = 0x13,
	STOC_DUEL_START = 0x15, STOC_DUEL_END = 0x16, STOC_HS_PLAYER_ENTER = 0x20 };

int recv_timeout_ms = 30000;

struct Client {
	SOCKET s = INVALID_SOCKET;
	std::vector<uint8_t> buf;
	std::vector<uint32_t> main, extra;
	bool ready = false, has_deck = false, joined = false;
	std::string name;
};
Client clients[2];

bool read_exact(Client& c, size_t n) {
	while(c.buf.size() < n) {
		uint8_t tmp[4096];
		fd_set fds;
		FD_ZERO(&fds);
		FD_SET(c.s, &fds);
		timeval tv{ recv_timeout_ms / 1000, (recv_timeout_ms % 1000) * 1000 };
		if(select(0, &fds, nullptr, nullptr, &tv) <= 0)
			return false; // the bot stopped answering
		int got = recv(c.s, reinterpret_cast<char*>(tmp), sizeof(tmp), 0);
		if(got <= 0)
			return false;
		c.buf.insert(c.buf.end(), tmp, tmp + got);
	}
	return true;
}

// one packet: payload[0] = message id
bool recv_packet(Client& c, std::vector<uint8_t>& payload) {
	if(!read_exact(c, 2))
		return false;
	const size_t len = c.buf[0] | (c.buf[1] << 8);
	if(!read_exact(c, 2 + len))
		return false;
	payload.assign(c.buf.begin() + 2, c.buf.begin() + 2 + len);
	c.buf.erase(c.buf.begin(), c.buf.begin() + 2 + len);
	return !payload.empty();
}

void send_raw(Client& c, uint8_t id, const uint8_t* data, size_t n) {
	std::vector<uint8_t> out(2 + 1 + n);
	const uint16_t len = static_cast<uint16_t>(1 + n);
	out[0] = len & 0xff;
	out[1] = len >> 8;
	out[2] = id;
	if(n)
		std::memcpy(&out[3], data, n);
	size_t sent = 0;
	while(sent < out.size()) {
		int r = send(c.s, reinterpret_cast<const char*>(out.data()) + sent, static_cast<int>(out.size() - sent), 0);
		if(r <= 0)
			return;
		sent += r;
	}
}

template<typename T>
void put(std::vector<uint8_t>& b, T v) {
	const auto* p = reinterpret_cast<const uint8_t*>(&v);
	b.insert(b.end(), p, p + sizeof(T));
}

// ------------------------------------------------------------------ core message helpers
struct Packet {
	uint8_t msg;
	std::vector<uint8_t> data;
};

struct Rd {
	const uint8_t* p;
	template<typename T>
	T get() {
		T v;
		std::memcpy(&v, p, sizeof(T));
		p += sizeof(T);
		return v;
	}
};
struct LocInfo {
	uint8_t con, loc;
	uint32_t seq, pos;
};
LocInfo read_loc(Rd& r) {
	LocInfo l;
	l.con = r.get<uint8_t>();
	l.loc = r.get<uint8_t>();
	l.seq = r.get<uint32_t>();
	l.pos = r.get<uint32_t>();
	return l;
}

// seat = core player (0 moves first); the client that sits there
int seat_client[2] = { 0, 1 };

void send_game(int seat, uint8_t msg, const std::vector<uint8_t>& data) {
	std::vector<uint8_t> b;
	b.push_back(msg);
	b.insert(b.end(), data.begin(), data.end());
	send_raw(clients[seat_client[seat]], STOC_GAME_MSG, b.data(), b.size());
}
void send_game(int seat, const Packet& p) { send_game(seat, p.msg, p.data); }
void send_all(const Packet& p) {
	send_game(0, p);
	send_game(1, p);
}
void send_all_but(const Packet& p, int except) { send_game(1 - except, p); }

// ------------------------------------------------------------------ query streams (core_utils.cpp)
struct Chunk {
	uint32_t flag;
	std::vector<uint8_t> data;
};
struct QCard {
	bool skipped = false;
	std::vector<Chunk> chunks;
	bool is_public = false, is_hidden = false, faceup = false;
	uint32_t flags = 0;
	const Chunk* find(uint32_t f) const {
		for(auto& c : chunks)
			if(c.flag == f)
				return &c;
		return nullptr;
	}
};

const uint32_t PRIVATE_QUERIES = QUERY_CODE | QUERY_ALIAS | QUERY_TYPE | QUERY_LEVEL | QUERY_RANK | QUERY_ATTRIBUTE | QUERY_RACE |
	QUERY_ATTACK | QUERY_DEFENSE | QUERY_BASE_ATTACK | QUERY_BASE_DEFENSE | QUERY_STATUS | QUERY_LSCALE | QUERY_RSCALE | QUERY_LINK;

// one card record: chunks until QUERY_END (or a lone zero size = empty slot)
bool parse_card(const uint8_t*& p, const uint8_t* end, QCard& q) {
	for(;;) {
		if(p + 2 > end)
			return false;
		uint16_t size;
		std::memcpy(&size, p, 2);
		p += 2;
		if(size == 0) {
			q.skipped = true;
			return true;
		}
		if(size < 4 || p + size > end)
			return false;
		uint32_t flag;
		std::memcpy(&flag, p, 4);
		Chunk c{ flag, std::vector<uint8_t>(p + 4, p + size) };
		p += size;
		q.flags |= flag;
		if(flag == QUERY_IS_PUBLIC && !c.data.empty())
			q.is_public = c.data[0] != 0;
		if(flag == QUERY_IS_HIDDEN && !c.data.empty())
			q.is_hidden = c.data[0] != 0;
		if(flag == QUERY_POSITION && c.data.size() >= 4) {
			uint32_t pos;
			std::memcpy(&pos, c.data.data(), 4);
			q.faceup = (pos & POS_FACEUP) != 0;
		}
		q.chunks.push_back(std::move(c));
		if(flag == QUERY_END)
			return true;
	}
}

void gen_card(std::vector<uint8_t>& out, const QCard& q, bool for_public, bool check_hidden) {
	if(q.skipped) {
		put<uint16_t>(out, 0);
		return;
	}
	const bool must_public = for_public || (check_hidden && (q.flags & QUERY_IS_HIDDEN) && q.is_hidden);
	const bool publicly_known = ((q.flags & QUERY_IS_PUBLIC) && q.is_public) || ((q.flags & QUERY_POSITION) && q.faceup);
	for(auto& c : q.chunks) {
		if(must_public && !publicly_known && (c.flag & PRIVATE_QUERIES))
			continue;
		if((c.flag == QUERY_REASON_CARD || c.flag == QUERY_EQUIP_CARD) && (c.data.size() < 2 || c.data[1] == 0))
			continue;
		put<uint16_t>(out, static_cast<uint16_t>(c.data.size() + 4));
		put<uint32_t>(out, c.flag);
		out.insert(out.end(), c.data.begin(), c.data.end());
	}
}

OCG_Duel duel = nullptr;
int lp[2] = { 8000, 8000 };

void refresh_location(int player, uint32_t flag, uint8_t location) {
	uint32_t len = 0;
	OCG_QueryInfo info{};
	info.flags = flag;
	info.con = static_cast<uint8_t>(player);
	info.loc = location;
	auto* raw = static_cast<const uint8_t*>(OCG_DuelQueryLocation(duel, &len, &info));
	if(len == 0 || !raw)
		return;
	uint32_t total;
	std::memcpy(&total, raw, 4);
	const uint8_t* p = raw + 4;
	const uint8_t* end = p + total;
	std::vector<QCard> list;
	while(p < end) {
		QCard q;
		if(!parse_card(p, end, q))
			break;
		list.push_back(std::move(q));
	}
	for(int pass = 0; pass < 2; ++pass) {
		const bool pub = pass == 1;
		std::vector<uint8_t> body;
		for(auto& q : list)
			gen_card(body, q, pub, !pub ? false : true);
		std::vector<uint8_t> out;
		out.push_back(static_cast<uint8_t>(player));
		out.push_back(location);
		put<uint32_t>(out, static_cast<uint32_t>(body.size()));
		out.insert(out.end(), body.begin(), body.end());
		send_game(pass == 0 ? player : 1 - player, MSG_UPDATE_DATA, out);
	}
}

void refresh_single(int player, uint8_t location, uint8_t sequence, uint32_t flag = 0x3f81fff) {
	uint32_t len = 0;
	OCG_QueryInfo info{};
	info.flags = flag;
	info.con = static_cast<uint8_t>(player);
	info.loc = location;
	info.seq = sequence;
	auto* raw = static_cast<const uint8_t*>(OCG_DuelQuery(duel, &len, &info));
	if(!raw || len == 0)
		return;
	const uint8_t* p = raw;
	QCard q;
	if(!parse_card(p, raw + len, q))
		return;
	for(int pass = 0; pass < 2; ++pass) {
		std::vector<uint8_t> out;
		out.push_back(static_cast<uint8_t>(player));
		out.push_back(location);
		out.push_back(sequence);
		gen_card(out, q, pass == 1, true);
		send_game(pass == 0 ? player : 1 - player, MSG_UPDATE_CARD, out);
	}
}

void refresh_mzone(int p, uint32_t f = 0x3981fff) { refresh_location(p, f, LOCATION_MZONE); }
void refresh_szone(int p, uint32_t f = 0x3f81fff) { refresh_location(p, f, LOCATION_SZONE); }
void refresh_hand(int p, uint32_t f = 0x3781fff) { refresh_location(p, f, LOCATION_HAND); }
void refresh_grave(int p, uint32_t f = 0x381fff) { refresh_location(p, f, LOCATION_GRAVE); }
void refresh_extra(int p, uint32_t f = 0x381fff) { refresh_location(p, f, LOCATION_EXTRA); }

// ------------------------------------------------------------------ message analysis
int turns = 0, retries = 0, max_turns = 80;
int winner_seat = -1;
std::string end_reason = "running";
int waiting_seat = -1;
std::vector<uint8_t> last_prompt, last_response;
uint8_t last_prompt_msg = 0;

void before_parsing(const Packet& pk) {
	switch(pk.msg) {
	case MSG_SELECT_BATTLECMD:
	case MSG_SELECT_IDLECMD:
		for(int i = 0; i < 2; ++i) {
			refresh_mzone(i);
			refresh_szone(i);
			refresh_hand(i);
		}
		break;
	case MSG_SELECT_CHAIN:
	case MSG_NEW_TURN:
		for(int i = 0; i < 2; ++i) {
			refresh_mzone(i);
			refresh_szone(i);
		}
		break;
	case MSG_FLIPSUMMONING: {
		Rd r{ pk.data.data() + 4 };
		auto l = read_loc(r);
		refresh_single(l.con, l.loc, static_cast<uint8_t>(l.seq));
		break;
	}
	default:
		break;
	}
}

// returns 0 continue, 1 wait for a response, 2 duel over
int sending(Packet pk) {
	auto* d = pk.data.data();
	Rd r{ d };
	uint8_t player;
	switch(pk.msg) {
	case MSG_RETRY:
		send_all(pk);
		++retries;
		end_reason = "retry";
		return 2;
	case MSG_HINT: {
		uint8_t type = r.get<uint8_t>();
		player = r.get<uint8_t>();
		switch(type) {
		case 1: case 2: case 3: case 5:
			send_game(player & 1, pk);
			break;
		case 4: case 6: case 7: case 8: case 9: case 11:
			send_all_but(pk, player & 1);
			break;
		case 10: case 201: case 202: case 203: case HINT_JOURNEY: case HINT_BREAK:
			send_all(pk);
			break;
		case 200:
			send_game(player & 1, pk);
			break;
		}
		return 0;
	}
	case MSG_SELECT_BATTLECMD:
	case MSG_SELECT_IDLECMD:
	case MSG_SELECT_EFFECTYN:
	case MSG_SELECT_YESNO:
	case MSG_SELECT_OPTION:
	case MSG_SELECT_CHAIN:
	case MSG_SELECT_PLACE:
	case MSG_SELECT_DISFIELD:
	case MSG_SELECT_POSITION:
	case MSG_SELECT_COUNTER:
	case MSG_SELECT_SUM:
	case MSG_SORT_CARD:
	case MSG_SORT_CHAIN:
	case MSG_ROCK_PAPER_SCISSORS:
	case MSG_ANNOUNCE_RACE:
	case MSG_ANNOUNCE_ATTRIB:
	case MSG_ANNOUNCE_CARD:
	case MSG_ANNOUNCE_NUMBER:
		player = r.get<uint8_t>();
		waiting_seat = player & 1;
		send_game(waiting_seat, pk);
		return 1;
	case MSG_SELECT_CARD: {
		player = r.get<uint8_t>();
		r.p += 9;
		uint32_t count = r.get<uint32_t>();
		for(uint32_t i = 0; i < count; ++i) {
			uint8_t* w = const_cast<uint8_t*>(r.p);
			r.get<uint32_t>();
			auto l = read_loc(r);
			if(l.con != player)
				std::memset(w, 0, 4);
		}
		waiting_seat = player & 1;
		send_game(waiting_seat, pk);
		return 1;
	}
	case MSG_SELECT_TRIBUTE: {
		player = r.get<uint8_t>();
		r.p += 9;
		uint32_t count = r.get<uint32_t>();
		for(uint32_t i = 0; i < count; ++i) {
			uint8_t* w = const_cast<uint8_t*>(r.p);
			r.get<uint32_t>();
			uint8_t con = r.get<uint8_t>();
			r.p += 6;
			if(con != player)
				std::memset(w, 0, 4);
		}
		waiting_seat = player & 1;
		send_game(waiting_seat, pk);
		return 1;
	}
	case MSG_SELECT_UNSELECT_CARD: {
		player = r.get<uint8_t>();
		r.p += 10;
		for(int round = 0; round < 2; ++round) {
			uint32_t count = r.get<uint32_t>();
			for(uint32_t i = 0; i < count; ++i) {
				uint8_t* w = const_cast<uint8_t*>(r.p);
				r.get<uint32_t>();
				auto l = read_loc(r);
				if(l.con != player)
					std::memset(w, 0, 4);
			}
		}
		waiting_seat = player & 1;
		send_game(waiting_seat, pk);
		return 1;
	}
	case MSG_WIN:
		player = r.get<uint8_t>();
		send_all(pk);
		winner_seat = player > 1 ? -1 : player;
		end_reason = "win";
		return 2;
	case MSG_CONFIRM_CARDS: {
		player = r.get<uint8_t>();
		uint32_t total = r.get<uint32_t>();
		if(total > 0) {
			r.get<uint32_t>();
			r.get<uint8_t>();
			uint8_t location = r.get<uint8_t>();
			if(location != LOCATION_DECK && location != LOCATION_EXTRA)
				send_all(pk);
			else
				send_game(player & 1, pk);
		} else
			send_all(pk);
		return 0;
	}
	case MSG_SHUFFLE_HAND:
	case MSG_SHUFFLE_EXTRA: {
		player = r.get<uint8_t>();
		uint32_t count = r.get<uint32_t>();
		send_game(player & 1, pk);
		auto* w = pk.data.data() + 5;
		for(uint32_t i = 0; i < count; ++i)
			std::memset(w + 4 * i, 0, 4);
		send_game(1 - (player & 1), pk);
		return 0;
	}
	case MSG_MOVE: {
		r.p += 4;
		read_loc(r);
		auto cur = read_loc(r);
		player = cur.con;
		send_game(player & 1, pk);
		if(!(cur.loc & (LOCATION_GRAVE + LOCATION_OVERLAY)) && ((cur.loc & (LOCATION_DECK + LOCATION_HAND)) || (cur.pos & POS_FACEDOWN)))
			std::memset(pk.data.data(), 0, 4);
		send_game(1 - (player & 1), pk);
		return 0;
	}
	case MSG_SET:
		std::memset(pk.data.data(), 0, 4);
		send_all(pk);
		return 0;
	case MSG_SPSUMMONING: {
		r.p += 4;
		auto cur = read_loc(r);
		if((cur.pos & POS_FACEDOWN) == 0)
			send_all(pk);
		else {
			send_game(cur.con & 1, pk);
			std::memset(pk.data.data(), 0, 4);
			send_game(1 - (cur.con & 1), pk);
		}
		return 0;
	}
	case MSG_DRAW: {
		player = r.get<uint8_t>();
		uint32_t count = r.get<uint32_t>();
		send_game(player & 1, pk);
		uint8_t* w = const_cast<uint8_t*>(r.p) + (pk.data.data() - d);
		for(uint32_t i = 0; i < count; ++i) {
			uint32_t pos;
			std::memcpy(&pos, w + 8 * i + 4, 4);
			if(!(pos & POS_FACEUP))
				std::memset(w + 8 * i, 0, 4);
		}
		send_game(1 - (player & 1), pk);
		return 0;
	}
	case MSG_MISSED_EFFECT:
		send_game(pk.data[0] & 1, pk);
		return 0;
	case MSG_MATCH_KILL:
		return 0;
	default:
		send_all(pk);
		return 0;
	}
}

void after_parsing(const Packet& pk) {
	Rd r{ pk.data.data() };
	switch(pk.msg) {
	case MSG_SHUFFLE_HAND:
	case MSG_DRAW:
		refresh_hand(r.get<uint8_t>(), 0x3781fff);
		break;
	case MSG_SHUFFLE_EXTRA:
		refresh_extra(r.get<uint8_t>());
		break;
	case MSG_SWAP_GRAVE_DECK:
		refresh_grave(r.get<uint8_t>());
		break;
	case MSG_SHUFFLE_SET_CARD: {
		uint8_t loc = r.get<uint8_t>();
		refresh_location(0, 0x3181fff, loc);
		refresh_location(1, 0x3181fff, loc);
		break;
	}
	case MSG_NEW_TURN:
		++turns;
		break;
	case MSG_DAMAGE_STEP_START:
	case MSG_DAMAGE_STEP_END:
	case MSG_SUMMONED:
	case MSG_SPSUMMONED:
	case MSG_FLIPSUMMONED:
	case MSG_NEW_PHASE:
	case MSG_CHAINED:
	case MSG_CHAIN_SOLVED:
	case MSG_CHAIN_END:
		refresh_mzone(0);
		refresh_mzone(1);
		if(pk.msg != MSG_DAMAGE_STEP_START && pk.msg != MSG_DAMAGE_STEP_END) {
			refresh_szone(0);
			refresh_szone(1);
		}
		if(pk.msg == MSG_NEW_PHASE || pk.msg == MSG_CHAINED || pk.msg == MSG_CHAIN_END) {
			refresh_hand(0);
			refresh_hand(1);
		}
		break;
	case MSG_MOVE: {
		r.p += 4;
		auto prev = read_loc(r);
		auto cur = read_loc(r);
		if(cur.loc != 0 && (cur.loc & 0x80) == 0 && (cur.loc != prev.loc || prev.con != cur.con))
			refresh_single(cur.con, cur.loc, static_cast<uint8_t>(cur.seq));
		break;
	}
	case MSG_POS_CHANGE: {
		const uint8_t* b = pk.data.data();
		if((b[7] & POS_FACEDOWN) && (b[8] & POS_FACEUP))
			refresh_single(b[4], b[5], b[6]);
		break;
	}
	case MSG_SWAP: {
		r.p += 4;
		auto prev = read_loc(r);
		r.p += 4;
		auto cur = read_loc(r);
		refresh_single(prev.con, prev.loc, static_cast<uint8_t>(prev.seq));
		refresh_single(cur.con, cur.loc, static_cast<uint8_t>(cur.seq));
		break;
	}
	case MSG_RELOAD_FIELD:
		refresh_extra(0);
		refresh_extra(1);
		break;
	case MSG_DAMAGE:
	case MSG_PAY_LPCOST: {
		uint8_t p = r.get<uint8_t>();
		lp[p & 1] = std::max(0, lp[p & 1] - static_cast<int>(r.get<uint32_t>()));
		break;
	}
	case MSG_RECOVER: {
		uint8_t p = r.get<uint8_t>();
		lp[p & 1] += static_cast<int>(r.get<uint32_t>());
		break;
	}
	case MSG_LPUPDATE: {
		uint8_t p = r.get<uint8_t>();
		lp[p & 1] = static_cast<int>(r.get<uint32_t>());
		break;
	}
	default:
		break;
	}
}

// ------------------------------------------------------------------ statistics (per seat; printed per client)
struct Stats {
	int bdmg = 0, edmg = 0, heal = 0, attacks = 0, flip_up = 0, flip_set = 0, half_turn = 0;
} st[2];
bool in_battle = false;
int start_lp_seat[2] = { 8000, 8000 };

void stats(const Packet& pk) {
	Rd r{ pk.data.data() };
	switch(pk.msg) {
	case MSG_BATTLE:
		in_battle = true;
		break;
	case MSG_DAMAGE_STEP_END:
	case MSG_CHAINING:
	case MSG_NEW_PHASE:
		in_battle = false;
		break;
	case MSG_DAMAGE: {
		uint8_t p = r.get<uint8_t>() & 1;
		int v = static_cast<int>(r.get<uint32_t>());
		(in_battle ? st[p].bdmg : st[p].edmg) += v;
		if(!st[p].half_turn && lp[p] * 2 < start_lp_seat[p])
			st[p].half_turn = turns;
		break;
	}
	case MSG_RECOVER: {
		uint8_t p = r.get<uint8_t>() & 1;
		st[p].heal += static_cast<int>(r.get<uint32_t>());
		break;
	}
	case MSG_ATTACK: {
		auto l = read_loc(r);
		st[l.con & 1].attacks++;
		break;
	}
	case MSG_SUMMONING:
	case MSG_SET: {
		uint32_t code = r.get<uint32_t>();
		auto l = read_loc(r);
		if(!(l.loc & LOCATION_MZONE))
			break;
		auto it = cards.find(code);
		if(it == cards.end() || !(it->second.type & TYPE_FLIP))
			break;
		(pk.msg == MSG_SET ? st[l.con & 1].flip_set : st[l.con & 1].flip_up)++;
		break;
	}
	default:
		break;
	}
}

// ------------------------------------------------------------------ signs of trouble (see the head of this file)
struct Turn {
	int prompts = 0, think = 0, max_chains = 0, max_repeat = 0;
	uint32_t chain_code = 0;
	std::map<std::pair<int, uint32_t>, int> chains;
	std::map<std::vector<uint8_t>, int> asked;
} turn_now;
int most_prompts = 0, most_think = 0, slowest = 0, win_why = -1, breaks = 0;

void close_turn() {
	Turn& t = turn_now;
	most_prompts = std::max(most_prompts, t.prompts);
	most_think = std::max(most_think, t.think);
	if(t.prompts > 200 || t.think > 10000)
		std::printf("TIRING turn=%d prompts=%d think=%dms\n", turns, t.prompts, t.think);
	if(t.max_chains > 12)
		std::printf("CHAINS turn=%d code=%u times=%d\n", turns, t.chain_code, t.max_chains);
	t = Turn();
}

void watch(const Packet& pk) {
	if(pk.msg == MSG_NEW_TURN)
		close_turn();
	else if(pk.msg == MSG_WIN && pk.data.size() >= 2) {
		win_why = pk.data[1];
		std::printf("WIN seat=%d why=%d\n", pk.data[0], pk.data[1]);
	} else if(pk.msg == MSG_HINT && pk.data[0] == HINT_BREAK) { // the core cut a loop
		uint64_t v;
		std::memcpy(&v, &pk.data[2], 8);
		std::printf("BREAK turn=%d code=%u ring=%u\n", turns, static_cast<uint32_t>(v), static_cast<uint32_t>(v >> 32));
		++breaks;
	} else if(pk.msg == MSG_CHAINING) {
		Rd r{ pk.data.data() };
		const uint32_t code = r.get<uint32_t>();
		read_loc(r);
		const int by = r.get<uint8_t>();
		const int n = ++turn_now.chains[{ by, code }];
		if(n > turn_now.max_chains) {
			turn_now.max_chains = n;
			turn_now.chain_code = code;
		}
	}
}

void answered(int ms) {
	turn_now.prompts++;
	turn_now.think += ms;
	slowest = std::max(slowest, ms);
	if(ms > 2500)
		std::printf("SLOW turn=%d seat=%d prompt=%d ms=%d\n", turns, waiting_seat, last_prompt_msg, ms);
	std::vector<uint8_t> key{ last_prompt_msg };
	key.insert(key.end(), last_prompt.begin(), last_prompt.end());
	key.insert(key.end(), last_response.begin(), last_response.end());
	const int n = ++turn_now.asked[key];
	turn_now.max_repeat = std::max(turn_now.max_repeat, n);
	if(n == 25 && last_prompt_msg != MSG_SELECT_CHAIN) {
		std::printf("REPEAT turn=%d seat=%d hex=", turns, waiting_seat);
		for(auto b : key)
			std::printf("%02x", b);
		std::printf("\n");
	}
}

int analyze(const Packet& pk) {
	before_parsing(pk);
	watch(pk);
	const int rv = sending(pk);
	after_parsing(pk);
	stats(pk);
	if(rv == 1) {
		last_prompt_msg = pk.msg;
		last_prompt = pk.data;
	}
	return rv;
}

// ------------------------------------------------------------------ setup
std::mt19937_64 rng;
uint32_t seed = 1;
int port = 17911, start_lp = 8000;
int lp_client[2] = { -1, -1 }, cap_client[2] = { 0, 0 }, hand_client[2] = { 5, 5 };
std::vector<std::pair<int, uint32_t>> rule_cards; // client, code

bool is_extra(uint32_t code) {
	auto it = cards.find(code);
	return it != cards.end() && (it->second.type & (TYPE_FUSION | TYPE_SYNCHRO | TYPE_XYZ | TYPE_LINK));
}

bool handshake(int idx, SOCKET listener) {
	Client& c = clients[idx];
	sockaddr_in addr{};
	int alen = sizeof(addr);
	c.s = accept(listener, reinterpret_cast<sockaddr*>(&addr), &alen);
	if(c.s == INVALID_SOCKET)
		return false;
	std::vector<uint8_t> pk;
	while(!(c.joined && c.has_deck && c.ready)) {
		if(!recv_packet(c, pk))
			return false;
		const uint8_t id = pk[0];
		if(id == CTOS_PLAYER_INFO) {
			c.name.clear();
			for(size_t i = 1; i + 1 < pk.size() && i < 41 && (pk[i] || pk[i + 1]); i += 2)
				c.name += static_cast<char>(pk[i]);
		} else if(id == CTOS_JOIN_GAME) {
			c.joined = true;
			std::vector<uint8_t> b;
			put<uint32_t>(b, 0);          // lflist
			b.push_back(0);               // rule
			b.push_back(0);               // mode
			b.push_back(5);               // duel rule
			b.push_back(0);               // no deck check
			b.push_back(0);               // no shuffle
			b.insert(b.end(), 3, 0);
			put<uint32_t>(b, start_lp);
			b.push_back(5);               // start hand
			b.push_back(1);               // draw count
			put<uint16_t>(b, 0);          // time limit
			put<uint32_t>(b, 0);          // duel flag high
			put<uint32_t>(b, 4043399681u); // handshake
			put<uint32_t>(b, 40 | 1 << 8 | 10 << 16);
			put<int32_t>(b, 1);           // team 1
			put<int32_t>(b, 1);           // team 2
			put<int32_t>(b, 1);           // best of
			put<uint32_t>(b, 0);          // duel flag low (the host passes its own flags to the core)
			put<int32_t>(b, 0);           // forbidden types
			put<int32_t>(b, 0);           // extra rules
			send_raw(c, STOC_JOIN_GAME, b.data(), b.size());
			uint8_t type = static_cast<uint8_t>(idx | (idx == 0 ? 0x10 : 0));
			send_raw(c, STOC_TYPE_CHANGE, &type, 1);
			for(int j = 0; j <= idx; ++j) {
				std::vector<uint8_t> e(41 * 2 / 2 * 2, 0);
				e.assign(40, 0);
				const std::string nm = j == 0 ? "A" : "B";
				e[0] = static_cast<uint8_t>(nm[0]);
				e.push_back(static_cast<uint8_t>(j));
				e.push_back(0);
				send_raw(c, STOC_HS_PLAYER_ENTER, e.data(), e.size());
			}
		} else if(id == CTOS_UPDATE_DECK) {
			int32_t mainc, sidec;
			std::memcpy(&mainc, &pk[1], 4);
			std::memcpy(&sidec, &pk[5], 4);
			c.main.clear();
			c.extra.clear();
			for(int32_t i = 0; i < mainc; ++i) {
				uint32_t code;
				std::memcpy(&code, &pk[9 + 4 * i], 4);
				(is_extra(code) ? c.extra : c.main).push_back(code);
			}
			c.has_deck = true;
		} else if(id == CTOS_HS_READY)
			c.ready = true;
	}
	return true;
}

int rps_winner(int a, int b) { // 0 tie, 1 a wins, 2 b wins
	if(a == b)
		return 0;
	return ((a == 1 && b == 3) || (a == 2 && b == 1) || (a == 3 && b == 2)) ? 1 : 2;
}

bool wait_for(Client& c, uint8_t id, uint8_t& value) {
	std::vector<uint8_t> pk;
	for(;;) {
		if(!recv_packet(c, pk))
			return false;
		if(pk[0] == id) {
			value = pk.size() > 1 ? pk[1] : 0;
			return true;
		}
	}
}

int fail(const char* why) {
	std::printf("RESULT winner=-1 reason=%s turns=%d lp0=%d lp1=%d retries=%d errors=%d\n", why, turns, lp[0], lp[1], retries, script_errors);
	std::fflush(stdout);
	return 1;
}

int run(const std::vector<std::string>& lines) {
	for(const auto& line : lines) {
		std::istringstream in(line);
		std::string key;
		in >> key;
		if(key == "cards") {
			std::string path;
			std::getline(in >> std::ws, path);
			std::ifstream tsv(path);
			std::string row;
			while(std::getline(tsv, row)) {
				std::istringstream rr(row);
				uint32_t id;
				Card c = parse_row(rr, id);
				cards[id] = c;
			}
		} else if(key == "row") {
			uint32_t id;
			Card c = parse_row(in, id);
			cards[id] = c;
		} else if(key == "scripts") {
			std::string path;
			std::getline(in >> std::ws, path);
			script_dirs.push_back(path);
		} else if(key == "variant") {
			uint32_t code, base, alias, n;
			in >> code >> base >> alias >> n;
			std::string mods;
			for(uint32_t i = 0; i < n; ++i) {
				std::string name;
				long v;
				in >> name >> v;
				std::string grown;
				if(in.peek() == ':') {
					long x;
					in.get();
					in >> x;
					grown = "," + std::to_string(x);
				}
				mods += std::string(i ? "," : "") + "{\"" + name + "\"," + std::to_string(v) + grown + "}";
			}
			virtual_scripts["c" + std::to_string(code) + ".lua"] = "local s,id=GetID()\nDuel.LoadScript(\"journey_mods.lua\")\nJourney.Variant(s," +
				std::to_string(base) + ",{" + mods + "}," + std::to_string(alias) + ")\n";
		} else if(key == "seed")
			in >> seed;
		else if(key == "port")
			in >> port;
		else if(key == "lp")
			in >> start_lp;
		else if(key == "lpc") {
			int c;
			in >> c;
			in >> lp_client[c & 1] >> cap_client[c & 1];
			if(!(in >> hand_client[c & 1]))
				hand_client[c & 1] = 5;
		} else if(key == "rulecard") {
			uint32_t code;
			std::string env;
			long v;
			in >> code >> env >> v;
			long grown = 0, x;
			in >> grown;
			std::string data;
			while(in >> x)
				data += (data.empty() ? "{" : ",") + std::to_string(x);
			virtual_scripts["c" + std::to_string(code) + ".lua"] = "local s,id=GetID()\nDuel.LoadScript(\"journey_env.lua\")\nJourneyEnv.Rule(s,\"" +
				env + "\"," + std::to_string(v) + "," + (data.empty() ? "nil" : data + "}") + "," + std::to_string(grown) + ")\n";
		} else if(key == "rule") {
			int c;
			uint32_t code;
			in >> c >> code;
			rule_cards.emplace_back(c & 1, code);
		}
		else if(key == "maxturns")
			in >> max_turns;
		else if(key == "timeout") {
			int s;
			in >> s;
			recv_timeout_ms = s * 1000;
		} else if(key == "trace")
			trace = true;
	}
	rng.seed(seed);
	lp[0] = lp[1] = start_lp;

	WSADATA wsa;
	WSAStartup(MAKEWORD(2, 2), &wsa);
	SOCKET listener = socket(AF_INET, SOCK_STREAM, 0);
	sockaddr_in addr{};
	addr.sin_family = AF_INET;
	addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	addr.sin_port = htons(static_cast<uint16_t>(port));
	int yes = 1;
	setsockopt(listener, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<char*>(&yes), sizeof(yes));
	if(bind(listener, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) != 0 || listen(listener, 2) != 0)
		return fail("bind-failed");
	std::printf("LISTEN %d\n", port);
	std::fflush(stdout);
	// the first bot to connect is client 0
	for(int i = 0; i < 2; ++i)
		if(!handshake(i, listener))
			return fail(i == 0 ? "bot0-handshake" : "bot1-handshake");
	closesocket(listener);

	// rock-paper-scissors, then the winner picks who starts
	for(int i = 0; i < 2; ++i)
		send_raw(clients[i], STOC_DUEL_START, nullptr, 0);
	int winner_client = -1;
	for(int round = 0; round < 20 && winner_client < 0; ++round) {
		uint8_t pick[2] = { 0, 0 };
		for(int i = 0; i < 2; ++i)
			send_raw(clients[i], STOC_SELECT_HAND, nullptr, 0);
		for(int i = 0; i < 2; ++i)
			if(!wait_for(clients[i], CTOS_HAND_RESULT, pick[i]))
				return fail(i == 0 ? "bot0-silent-rps" : "bot1-silent-rps");
		const int w = rps_winner(pick[0], pick[1]);
		if(w)
			winner_client = w - 1;
	}
	if(winner_client < 0)
		winner_client = 0;
	send_raw(clients[winner_client], STOC_SELECT_TP, nullptr, 0);
	uint8_t go_first = 1;
	if(!wait_for(clients[winner_client], CTOS_TP_RESULT, go_first))
		return fail("tp-silent");
	const int first_client = go_first ? winner_client : 1 - winner_client;
	seat_client[0] = first_client;
	seat_client[1] = 1 - first_client;

	OCG_DuelOptions options{};
	options.seed[0] = seed + 1;
	options.seed[1] = 0x9e3779b97f4a7c15ull;
	options.seed[2] = seed * 7919ull + 3;
	options.seed[3] = 12345;
	options.flags = DUEL_MODE_GOAT;
	for(int seat = 0; seat < 2; ++seat) {
		const int c = seat_client[seat];
		start_lp_seat[seat] = lp_client[c] >= 0 ? lp_client[c] : start_lp;
		lp[seat] = start_lp_seat[seat];
	}
	options.team1 = OCG_Player{ static_cast<uint32_t>(start_lp_seat[0]), static_cast<uint32_t>(hand_client[seat_client[0]]), 1, static_cast<uint32_t>(cap_client[seat_client[0]]) };
	options.team2 = OCG_Player{ static_cast<uint32_t>(start_lp_seat[1]), static_cast<uint32_t>(hand_client[seat_client[1]]), 1, static_cast<uint32_t>(cap_client[seat_client[1]]) };
	options.cardReader = read_card;
	options.scriptReader = read_script;
	options.logHandler = log_message;
	if(OCG_CreateDuel(&duel, &options) != OCG_DUEL_CREATION_SUCCESS)
		return fail("create-failed");
	for(const char* name : { "constant.lua", "utility.lua" })
		if(!read_script(nullptr, duel, name))
			return fail("missing-core-scripts");
	for(int seat = 0; seat < 2; ++seat) {
		Client& c = clients[seat_client[seat]];
		std::vector<uint32_t> deck = c.main;
		std::shuffle(deck.begin(), deck.end(), rng);
		OCG_NewCardInfo info{};
		info.team = info.con = static_cast<uint8_t>(seat);
		info.duelist = 0;
		info.pos = POS_FACEDOWN_DEFENSE;
		info.loc = LOCATION_DECK;
		for(int i = static_cast<int>(deck.size()) - 1; i >= 0; --i) {
			info.code = deck[i];
			OCG_DuelNewCard(duel, &info);
		}
		info.loc = LOCATION_EXTRA;
		for(int i = static_cast<int>(c.extra.size()) - 1; i >= 0; --i) {
			info.code = c.extra[i];
			OCG_DuelNewCard(duel, &info);
		}
		for(auto& rc : rule_cards) {
			if(rc.first != seat_client[seat])
				continue;
			OCG_NewCardInfo rule{};
			rule.team = rule.con = static_cast<uint8_t>(seat);
			rule.code = rc.second;
			rule.pos = POS_FACEDOWN_DEFENSE;
			OCG_DuelNewCard(duel, &rule);
		}
	}
	for(int seat = 0; seat < 2; ++seat) {
		std::vector<uint8_t> b;
		b.push_back(static_cast<uint8_t>(seat));
		put<uint32_t>(b, start_lp_seat[0]);
		put<uint32_t>(b, start_lp_seat[1]);
		put<uint16_t>(b, static_cast<uint16_t>(OCG_DuelQueryCount(duel, 0, LOCATION_DECK)));
		put<uint16_t>(b, static_cast<uint16_t>(OCG_DuelQueryCount(duel, 0, LOCATION_EXTRA)));
		put<uint16_t>(b, static_cast<uint16_t>(OCG_DuelQueryCount(duel, 1, LOCATION_DECK)));
		put<uint16_t>(b, static_cast<uint16_t>(OCG_DuelQueryCount(duel, 1, LOCATION_EXTRA)));
		send_game(seat, MSG_START, b);
	}
	refresh_extra(0);
	refresh_extra(1);
	OCG_StartDuel(duel);

	int prompts = 0, stop = 0;
	for(;;) {
		int eng;
		do {
			eng = OCG_DuelProcess(duel);
			uint32_t length = 0;
			auto* raw = static_cast<const uint8_t*>(OCG_DuelGetMessage(duel, &length));
			std::vector<uint8_t> data(raw, raw + length);
			for(size_t at = 0; at + 4 <= data.size();) {
				uint32_t size;
				std::memcpy(&size, &data[at], 4);
				at += 4;
				if(size == 0 || at + size > data.size())
					break;
				Packet pk{ data[at], std::vector<uint8_t>(data.begin() + at + 1, data.begin() + at + size) };
				at += size;
				if(trace)
					std::printf("CORE msg=%d len=%zu\n", pk.msg, pk.data.size());
				stop = analyze(pk);
				if(stop)
					break;
			}
			if(stop || eng == OCG_DUEL_STATUS_END)
				break;
		} while(true);
		if(stop == 2 || eng == OCG_DUEL_STATUS_END)
			break;
		if(turns > max_turns) {
			end_reason = "turn-limit";
			break;
		}
		if(++prompts > 20000) {
			end_reason = "prompt-limit";
			break;
		}
		// wait for the answer of the bot that was asked
		Client& c = clients[seat_client[waiting_seat]];
		std::vector<uint8_t> pk;
		bool got = false;
		const auto since = std::chrono::steady_clock::now();
		while(recv_packet(c, pk)) {
			if(pk[0] == CTOS_RESPONSE) {
				got = true;
				break;
			}
		}
		if(!got) {
			end_reason = std::string("bot") + std::to_string(seat_client[waiting_seat]) + "-silent";
			winner_seat = 1 - waiting_seat;
			std::printf("SILENT seat=%d prompt=%d hex=", waiting_seat, last_prompt_msg);
			for(auto b : last_prompt)
				std::printf("%02x", b);
			std::printf("\n");
			break;
		}
		last_response.assign(pk.begin() + 1, pk.end());
		answered(static_cast<int>(std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - since).count()));
		if(trace) {
			std::printf("RESP seat=%d prompt=%d hex=", waiting_seat, last_prompt_msg);
			for(auto b : last_response)
				std::printf("%02x", b);
			std::printf("\n");
		}
		OCG_DuelSetResponse(duel, last_response.data(), static_cast<uint32_t>(last_response.size()));
		stop = 0;
	}
	if(end_reason == "retry") {
		std::printf("RETRY seat=%d prompt=%d prompt_hex=", waiting_seat, last_prompt_msg);
		for(auto b : last_prompt)
			std::printf("%02x", b);
		std::printf(" response_hex=");
		for(auto b : last_response)
			std::printf("%02x", b);
		std::printf("\n");
	}
	close_turn();
	int winner_client_final = -1;
	if(winner_seat >= 0)
		winner_client_final = seat_client[winner_seat];
	else if(end_reason == "turn-limit" || end_reason == "prompt-limit") {
		if(lp[0] != lp[1])
			winner_client_final = seat_client[lp[0] > lp[1] ? 0 : 1];
	}
	for(int i = 0; i < 2; ++i)
		send_raw(clients[i], STOC_DUEL_END, nullptr, 0);
	for(int c = 0; c < 2; ++c) {
		const int seat = seat_client[0] == c ? 0 : 1;
		const Stats& x = st[seat];
		std::printf("STATS c%d bdmg=%d edmg=%d heal=%d attacks=%d flipup=%d flipset=%d half=%d\n", c, x.bdmg, x.edmg, x.heal, x.attacks,
			x.flip_up, x.flip_set, x.half_turn);
	}
	std::printf("RESULT winner=%d reason=%s turns=%d lp0=%d lp1=%d first=%d retries=%d errors=%d why=%d prompts=%d most_prompts=%d most_think=%d slowest=%d breaks=%d\n",
		winner_client_final, end_reason.c_str(), turns, lp[seat_client[0] == 0 ? 0 : 1], lp[seat_client[0] == 0 ? 1 : 0], first_client, retries,
		script_errors, win_why, prompts, most_prompts, most_think, slowest, breaks);
	std::fflush(stdout);
	OCG_DestroyDuel(duel);
	return 0;
}

} // namespace

int main(int argc, char** argv) {
	if(argc < 2)
		return 2;
	std::ifstream scenario(argv[1]);
	if(!scenario)
		return 2;
	std::vector<std::string> lines;
	std::string line;
	while(std::getline(scenario, line)) {
		if(!line.empty() && line.back() == '\r')
			line.pop_back();
		lines.push_back(line);
	}
	return run(lines);
}
