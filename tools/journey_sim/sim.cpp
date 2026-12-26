// Headless duel runner for Journey tests: the real ocgcore + the real card scripts, no UI.
//
//   journey_sim <scenario file>
//
// The scenario is a list of lines (written by journey_sim.py). A line with only "---" starts the next
// duel of a batch (every duel starts from scratch; the output of each is headed by "=== <n>").
//   cards <tsv>                      card database: id alias setcode type atk def level race attribute
//   row <same 9 numbers>             one more database row for this duel only (variants, rule cards)
//   scripts <dir>                    script search folder (repeatable, first hit wins)
//   variant <code> <base> <alias> <n> <mod> <value> ...   script of a modified card, generated here
//   rulecard <code> <env> <value> [data] [collected]    script of an environment rule card, generated here
//   seed <n>
//   lp <player> <lp> <start hand> <lp cap>
//   card <player> <code> <location> <position>
//   deck <player> <code> ...         cards of the main deck (face-down)
//   extra <player> <code> ...        cards of the Extra Deck
//   rule <player> <code>             environment rule card (outside the field)
//   lua <file>                       loaded before the cards (their scripts may use it)
//   answer <yes 0/1> <by hand 0/1>   "drive": how optional effects are answered, and whether a person does it (rule BREAK)
//   mode drive | random <max prompts> | bot <max turns> <max prompts> | puzzle <play-outs> [player]
//
// "drive": a test script puts its next action in the description of the driver card's effect (see
// prelude.lua); this program only carries it out. "random": every prompt gets a random legal answer.
// "puzzle": plays the duel again and again: the player (0) at random, the other does nothing it need not do. Each
// play-out the player won prints "LINE <what was done>"; the end is "SOLVED <won> <played>". With a line
// "script <step> ..." (steps as in LINE, without the "@place") the player does exactly that, once.
// "bot": both players play with the same simple heuristic AI (see Bot below) and the duel ends with a
// "RESULT" line. Output lines: "MSG <Debug.Message>", "ERR <script error>", "END <reason>".
#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <csignal>
#ifdef _WIN32
#include <atomic>
#include <chrono>
#include <thread>
#include <io.h>
#include <windows.h>
#else
#include <unistd.h>
#endif
#include <fstream>
#include <map>
#include <random>
#include <set>
#include <sstream>
#include <string>
#include <unordered_map>
#include <vector>
#include "ocgapi.h"
#include "ocgapi_constants.h"

namespace {

constexpr uint32_t DRIVER = 999999999;
enum Action { A_DONE, A_RUN, A_PASS, A_BATTLE, A_USE, A_SUMMON, A_SPSUMMON, A_REPOS, A_MSET, A_SSET, A_CHAIN };

struct Card {
	uint32_t alias{}, type{}, level{}, attribute{}, lscale{}, rscale{};
	uint64_t race{};
	int32_t atk{}, def{};
	uint16_t setcodes[5]{};
};
std::unordered_map<uint32_t, Card> cards;   // from "cards" files, kept for the whole run
std::unordered_map<uint32_t, Card> overlay; // "row" lines of the current duel
std::set<std::string> loaded_tsv;
std::vector<std::string> script_dirs;
std::map<std::string, std::string> virtual_scripts; // generated per duel
std::mt19937 rng;
int errors = 0;
bool capturing = false;
bool say_yes = false, by_hand = false; // "answer" line
bool trace = false; // "trace 1" in the scenario: the bot tells what it does
std::string captured;

const Card* info(uint32_t code) {
	auto o = overlay.find(code);
	if(o != overlay.end())
		return &o->second;
	auto it = cards.find(code);
	return it == cards.end() ? nullptr : &it->second;
}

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
	const Card* found = info(code);
	if(!found)
		return;
	auto& c = *found;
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

bool load_file(OCG_Duel duel, const std::string& path, const char* name) {
	std::ifstream f(path, std::ios::binary);
	if(!f)
		return false;
	std::stringstream ss;
	ss << f.rdbuf();
	return load_text(duel, ss.str(), name);
}

int read_script(void*, OCG_Duel duel, const char* name) {
	auto v = virtual_scripts.find(name);
	if(v != virtual_scripts.end())
		return load_text(duel, v->second, name) ? 1 : 0;
	for(const auto& dir : script_dirs) {
		std::ifstream probe(dir + "/" + name, std::ios::binary);
		if(probe)
			return load_file(duel, dir + "/" + name, name) ? 1 : 0;
	}
	return 0;
}

void log_message(void*, const char* text, int type) {
	if(type == OCG_LOG_TYPE_ERROR) {
		++errors;
		std::printf("ERR %s\n", text);
	} else if(type == OCG_LOG_TYPE_FROM_SCRIPT) {
		if(capturing && text[0] == 'Q' && text[1] == ' ')
			captured = text + 2;
		else
			std::printf("MSG %s\n", text);
	}
}

struct Reader {
	const uint8_t* p;
	const uint8_t* end;
	template<typename T>
	T get() {
		T v{};
		if(p + sizeof(T) <= end)
			std::memcpy(&v, p, sizeof(T));
		p += sizeof(T);
		return v;
	}
	void skip(size_t n) { p += n; }
};

struct Entry {
	uint32_t code;
	uint64_t desc;
	int con, loc, seq;
};

void respond(OCG_Duel duel, const std::vector<uint8_t>& buf) {
	OCG_DuelSetResponse(duel, buf.data(), static_cast<uint32_t>(buf.size()));
}
void respond_int(OCG_Duel duel, int32_t v) {
	OCG_DuelSetResponse(duel, &v, sizeof(v));
}
template<typename T>
void put(std::vector<uint8_t>& buf, T v) {
	const auto* p = reinterpret_cast<const uint8_t*>(&v);
	buf.insert(buf.end(), p, p + sizeof(T));
}
uint32_t pick(size_t n) {
	return n ? static_cast<uint32_t>(rng() % n) : 0;
}
void respond_cards(OCG_Duel duel, const std::vector<uint32_t>& idx) {
	std::vector<uint8_t> out;
	put<int32_t>(out, 0);
	put<uint32_t>(out, static_cast<uint32_t>(idx.size()));
	for(auto i : idx)
		put<uint32_t>(out, i);
	respond(duel, out);
}
// the first `count` indices, or `count` random ones
void choose_cards(OCG_Duel duel, uint32_t total, uint32_t count, bool random) {
	std::vector<uint32_t> idx(total);
	for(uint32_t i = 0; i < total; ++i)
		idx[i] = i;
	if(random)
		for(uint32_t i = 0; i + 1 < total; ++i)
			std::swap(idx[i], idx[i + pick(total - i)]);
	idx.resize(std::min(count, total));
	respond_cards(duel, idx);
}

// ------------------------------------------------------------------ the bot
//
// Both sides use the same rules, so a balance test compares like with like. They are not meant to be
// strong, only sensible: develop the board, use the cards, attack when it pays.
constexpr const char* BOT_LUA = R"LUA(
B={}
function B.q()
	local t={}
	for p=0,1 do
		local g=Duel.GetFieldGroup(p,LOCATION_MZONE,0)
		local c=g:GetFirst()
		while c do
			t[#t+1]=string.format("M %d %d %d %d %d %d %d",p,c:GetSequence(),c:GetOriginalCode(),math.max(c:GetAttack(),0),math.max(c:GetDefense(),0),c:GetPosition(),c:IsFaceup() and 1 or 0)
			c=g:GetNext()
		end
		t[#t+1]=string.format("S %d %d %d %d",p,Duel.GetFieldGroupCount(p,LOCATION_SZONE,0),Duel.GetFieldGroupCount(p,LOCATION_HAND,0),Duel.GetLP(p))
	end
	Debug.Message("Q "..table.concat(t,";"))
end
)LUA";

struct Mon {
	int con, seq;
	uint32_t code;
	int atk, def, pos;
	bool up;
};
struct Snapshot {
	std::vector<Mon> mon[2];
	int st[2]{}, hand[2]{}, lp[2]{ 0, 0 };
} snap;

void refresh(OCG_Duel duel) {
	capturing = true;
	captured.clear();
	static const char code[] = "B.q()";
	OCG_LoadScript(duel, code, sizeof(code) - 1, "q");
	capturing = false;
	snap = Snapshot();
	std::stringstream all(captured);
	std::string item;
	while(std::getline(all, item, ';')) {
		std::istringstream in(item);
		std::string kind;
		in >> kind;
		if(kind == "M") {
			Mon m{};
			int up;
			in >> m.con >> m.seq >> m.code >> m.atk >> m.def >> m.pos >> up;
			m.up = up != 0;
			snap.mon[m.con & 1].push_back(m);
		} else if(kind == "S") {
			int p;
			in >> p;
			in >> snap.st[p & 1] >> snap.hand[p & 1] >> snap.lp[p & 1];
		}
	}
}

const Mon* mon_at(int con, int seq) {
	for(const auto& m : snap.mon[con & 1])
		if(m.seq == seq)
			return &m;
	return nullptr;
}

bool is_monster(const Card* c) { return c && (c->type & 0x1); }
bool is_spell(const Card* c) { return c && (c->type & 0x2); }
bool is_trap(const Card* c) { return c && (c->type & 0x4); }

int base_atk(const Card* c) { return c->atk < 0 ? 1500 : c->atk; }

struct Pick {
	uint32_t code;
	int con, loc, seq;
};

// how much a card is worth to its owner (monsters by ATK, Spell/Trap cards a flat amount)
int card_value(const Pick& p) {
	const Card* c = info(p.code);
	if(!c)
		return 0;
	if(is_monster(c)) {
		if(p.loc == LOCATION_MZONE)
			if(const Mon* m = mon_at(p.con, p.seq))
				return m->atk;
		return base_atk(c);
	}
	return 700;
}

// how well `atk` does against the monster `m` of the other side (negative: it loses)
int attack_score(int atk, const Mon& m) {
	const bool defence = (m.pos & (POS_FACEUP_DEFENSE | POS_FACEDOWN_DEFENSE)) != 0;
	if(!m.up) {
		const int guess = defence ? 1500 : 1200;
		return atk > guess + 200 ? 400 + atk - guess : -200;
	}
	if(!defence)
		return atk > m.atk ? 2000 + (atk - m.atk) + m.atk / 2 : (atk == m.atk ? -100 : -1000 - (m.atk - atk));
	return atk > m.def ? 1500 + m.def / 2 : (atk == m.def ? -50 : -300 - (m.def - atk));
}

struct BotTurn {
	int turn = 0;
	int actions = 0;
	int chain_depth = 0;
	std::map<uint64_t, int> used;
	std::set<int> refused;      // attackers that were not allowed to attack (once per turn)
	int attacker_atk = 0;
	int attacker_seq = -1;
	bool forced_attack = false;
	uint64_t hint = 0;          // last "select message" hint
};

bool wipe_card(uint32_t code) {
	return code == 12580477 || code == 53129443 || code == 19613556 || code == 18144506 || code == 69162969;
}

} // namespace

struct Setup {
	uint8_t player;
	uint32_t code, loc, pos;
	bool deck_slot;
};

// "puzzle" mode: what the player did in this play-out, and how the duel ended
int puzzle_side = 0, puzzle_left = 0, puzzle_won = 0, puzzle_played = 0;
std::string puzzle_line;
std::vector<std::string> puzzle_script; // the steps still to be played
bool scripted = false;
// is `what:code` the next step? then it is done
bool next_step(const char* what, uint32_t code = 0) {
	if(puzzle_script.empty())
		return false;
	std::string want = what;
	if(code)
		want += ":" + std::to_string(code);
	if(puzzle_script.front() != want)
		return false;
	puzzle_script.erase(puzzle_script.begin());
	return true;
}
void did(const char* what, uint32_t code = 0, int con = -1, int loc = 0, int seq = 0) {
	char buf[96];
	if(con >= 0)
		std::snprintf(buf, sizeof(buf), " %s:%u@%d.%d.%d", what, code, con, loc, seq);
	else
		std::snprintf(buf, sizeof(buf), code ? " %s:%u" : " %s", what, code);
	puzzle_line += buf;
}

int run_duel(const std::vector<std::string>& lines) {
	std::vector<Setup> setup;
	std::vector<std::string> lua_files;
	OCG_Player players[2] = { { 8000, 0, 1, 0 }, { 8000, 0, 1, 0 } };
	uint32_t seed = 1, max_prompts = 600, max_turns = 25;
	say_yes = by_hand = false;
	bool random = false, bot = false, puzzle = false;
	errors = 0;
	puzzle_line.clear();
	puzzle_script.clear();
	scripted = false;
	overlay.clear();
	virtual_scripts.clear();
	for(const auto& line : lines) {
		std::istringstream in(line);
		std::string key;
		in >> key;
		if(key == "cards") {
			std::string path;
			std::getline(in >> std::ws, path);
			if(loaded_tsv.insert(path).second) {
				std::ifstream tsv(path);
				std::string row;
				while(std::getline(tsv, row)) {
					std::istringstream r(row);
					uint32_t id;
					Card c = parse_row(r, id);
					cards[id] = c;
				}
			}
		} else if(key == "trace") {
			trace = true;
		} else if(key == "row") {
			uint32_t id;
			Card c = parse_row(in, id);
			overlay[id] = c;
		} else if(key == "variant") {
			uint32_t code, base, alias, n;
			in >> code >> base >> alias >> n;
			std::string mods;
			for(uint32_t i = 0; i < n; ++i) {
				std::string name;
				long v;
				in >> name >> v;
				std::string grown; // "devour:500 60" = what the modifier has collected so far
				if(auto at = name.find(':'); at != std::string::npos) {
					grown = "," + name.substr(at + 1);
					name.resize(at);
				}
				mods += std::string(i ? "," : "") + "{\"" + name + "\"," + std::to_string(v) + grown + "}";
			}
			virtual_scripts["c" + std::to_string(code) + ".lua"] = "local s,id=GetID()\nDuel.LoadScript(\"journey_mods.lua\")\nJourney.Variant(s," +
				std::to_string(base) + ",{" + mods + "}," + std::to_string(alias) + ")\n";
		} else if(key == "rulecard") {
			uint32_t code;
			std::string env;
			long v;
			in >> code >> env >> v;
			std::string rest, one; // data and what a growing sigil has collected, as Lua values: {1} 640
			while(in >> one)
				rest += "," + one;
			virtual_scripts["c" + std::to_string(code) + ".lua"] = "local s,id=GetID()\nDuel.LoadScript(\"journey_env.lua\")\nJourneyEnv.Rule(s,\"" +
				env + "\"," + std::to_string(v) + rest + ")\n";
		} else if(key == "scripts") {
			std::string path;
			std::getline(in >> std::ws, path);
			if(std::find(script_dirs.begin(), script_dirs.end(), path) == script_dirs.end())
				script_dirs.push_back(path);
		} else if(key == "script") {
			std::string step;
			while(in >> step)
				puzzle_script.push_back(step);
			scripted = true;
		} else if(key == "answer") {
			in >> say_yes >> by_hand;
		} else if(key == "seed") {
			in >> seed;
		} else if(key == "lp") {
			int p;
			in >> p;
			in >> players[p].startingLP >> players[p].startingDrawCount >> players[p].lpCap;
		} else if(key == "card" || key == "rule") {
			int p;
			Setup c{};
			if(key == "card")
				in >> p >> c.code >> c.loc >> c.pos;
			else {
				in >> p >> c.code;
				c.pos = POS_FACEDOWN_DEFENSE;
			}
			c.player = static_cast<uint8_t>(p);
			setup.push_back(c);
		} else if(key == "deck" || key == "extra") {
			int p;
			in >> p;
			uint32_t code;
			while(in >> code) {
				Setup c{};
				c.player = static_cast<uint8_t>(p);
				c.code = code;
				c.loc = key == "deck" ? LOCATION_DECK : LOCATION_EXTRA;
				c.pos = POS_FACEDOWN_DEFENSE;
				setup.push_back(c);
			}
		} else if(key == "lua") {
			std::string path;
			std::getline(in >> std::ws, path);
			lua_files.push_back(path);
		} else if(key == "mode") {
			std::string m;
			in >> m;
			random = m == "random";
			bot = m == "bot";
			puzzle = m == "puzzle";
			if(puzzle) {
				int n = 0;
				puzzle_side = 0;
				in >> n >> puzzle_side;
				if(!puzzle_played)
					puzzle_left = n;
				max_prompts = 400;
			} else if(random)
				in >> max_prompts;
			else if(bot) {
				in >> max_turns >> max_prompts;
			} else
				max_prompts = 2000;
		}
	}
	seed += puzzle ? puzzle_played : 0;
	rng.seed(seed);

	OCG_DuelOptions options{};
	options.seed[0] = seed + 1;
	options.seed[1] = 0x9e3779b97f4a7c15ull;
	options.seed[2] = seed * 7919ull + 3;
	options.seed[3] = 12345;
	options.flags = DUEL_MODE_GOAT;
	options.team1 = players[0];
	options.team2 = players[1];
	options.cardReader = read_card;
	options.scriptReader = read_script;
	options.logHandler = log_message;
	OCG_Duel duel = nullptr;
	if(OCG_CreateDuel(&duel, &options) != OCG_DUEL_CREATION_SUCCESS) {
		std::printf("END create-failed\n");
		return 2;
	}
	for(const char* name : { "constant.lua", "utility.lua" })
		if(!read_script(nullptr, duel, name)) {
			std::printf("END missing-%s\n", name);
			OCG_DestroyDuel(duel);
			return 2;
		}
	for(const auto& file : lua_files)
		if(!load_file(duel, file, "scenario.lua")) {
			std::printf("END bad-lua %s\n", file.c_str());
			OCG_DestroyDuel(duel);
			return 2;
		}
	if(bot)
		load_text(duel, BOT_LUA, "bot.lua");
	int used[2][2] = {};
	for(const auto& c : setup) {
		OCG_NewCardInfo card{};
		card.team = c.player;
		card.con = c.player;
		card.code = c.code;
		card.loc = c.loc;
		card.pos = c.pos;
		if(c.loc == LOCATION_MZONE || c.loc == LOCATION_SZONE) {
			// seq is given by the number of cards already put in that zone
			card.seq = used[c.player][c.loc == LOCATION_SZONE]++;
		}
		OCG_DuelNewCard(duel, &card);
	}
	OCG_DuelAnswerByHand(duel, by_hand ? 1 : 0);
	OCG_StartDuel(duel);

	const char* reason = "prompt-limit";
	uint32_t prompts = 0, chain_wanted = 0, turns = 0;
	int winner = -1;
	std::vector<uint8_t> last;
	int retries = 0;
	bool running = true;
	BotTurn bt;
	while(running) {
		const int status = OCG_DuelProcess(duel);
		uint32_t length = 0;
		auto* raw = static_cast<const uint8_t*>(OCG_DuelGetMessage(duel, &length));
		std::vector<uint8_t> data(raw, raw + length);
		bool retry = false;
		for(size_t at = 0; at + 4 <= data.size();) {
			uint32_t size;
			std::memcpy(&size, data.data() + at, 4);
			at += 4;
			if(at + size > data.size() || size == 0)
				break;
			const uint8_t type = data[at];
			if(type == MSG_RETRY)
				retry = true;
			else if(type == MSG_WIN) {
				reason = "win";
				winner = size > 1 ? data[at + 1] : -1;
				running = false;
			} else if(type == MSG_NEW_TURN) {
				++turns;
				bt.turn = turns;
				bt.actions = 0;
				bt.used.clear();
				bt.refused.clear();
			} else if(type == MSG_CHAINING) {
				++bt.chain_depth;
			} else if(type == MSG_CHAIN_END) {
				bt.chain_depth = 0;
			} else if(type == MSG_HINT && size >= 11 && data[at + 1] == 204) { // HINT_JOURNEY: a sigil or modifier fired
				uint64_t desc = 0;
				std::memcpy(&desc, &data[at + 3], 8);
				std::printf("HINT204 %d %llu\n", static_cast<int>(data[at + 2]), static_cast<unsigned long long>(desc));
			} else if(type == MSG_HINT && size >= 11 && data[at + 1] == HINT_BREAK) { // rule BREAK cut a loop
				uint64_t desc = 0;
				std::memcpy(&desc, &data[at + 3], 8);
				std::printf("BREAK %d %u %u\n", static_cast<int>(data[at + 2]), static_cast<uint32_t>(desc), static_cast<uint32_t>(desc >> 32));
			} else if(type == MSG_HINT && size >= 11 && data[at + 1] == HINT_SELECTMSG) {
				std::memcpy(&bt.hint, &data[at + 3], 8);
			} else if((type >= MSG_SELECT_BATTLECMD && type <= MSG_SELECT_UNSELECT_CARD) ||  type == MSG_ANNOUNCE_RACE || type == MSG_ANNOUNCE_ATTRIB || type == MSG_ANNOUNCE_CARD || type == MSG_ANNOUNCE_NUMBER)
				last.assign(data.begin() + at, data.begin() + at + size);
			at += size;
		}
		if(!running)
			break;
		if(status == OCG_DUEL_STATUS_END) {
			reason = "duel-ended";
			break;
		}
		if(status != OCG_DUEL_STATUS_AWAITING)
			continue;
		if(retry) {
			if(trace && !last.empty())
				std::printf("TR retry: prompt type %d hint %llu min/max see below\n", static_cast<int>(last[0]), static_cast<unsigned long long>(bt.hint));
			if(++retries > 40) {
				reason = "retry-loop";
				break;
			}
		}
		if(++prompts > max_prompts)
			break;
		if(last.empty()) {
			reason = "no-prompt";
			break;
		}
		if(bot && turns > max_turns) {
			reason = "turn-limit";
			break;
		}
		Reader r{ last.data(), last.data() + last.size() };
		const uint8_t type = r.get<uint8_t>();
		const uint8_t player = r.get<uint8_t>();
		const uint64_t hint = bt.hint;
		bt.hint = 0;
		if(puzzle)
			random = player == puzzle_side;
		switch(type) {
		case MSG_SELECT_IDLECMD: {
			std::vector<Entry> lists[6];
			for(int kind = 0; kind < 5; ++kind) {
				const auto n = r.get<uint32_t>();
				for(uint32_t i = 0; i < n; ++i) {
					Entry e{};
					e.code = r.get<uint32_t>();
					e.con = r.get<uint8_t>();
					e.loc = r.get<uint8_t>();
					e.seq = kind == 2 ? r.get<uint8_t>() : static_cast<int>(r.get<uint32_t>());
					lists[kind].push_back(e);
				}
			}
			const auto n = r.get<uint32_t>();
			for(uint32_t i = 0; i < n; ++i) {
				Entry e{};
				e.code = r.get<uint32_t>();
				e.con = r.get<uint8_t>();
				e.loc = r.get<uint8_t>();
				e.seq = static_cast<int>(r.get<uint32_t>());
				e.desc = r.get<uint64_t>();
				r.skip(1);
				lists[5].push_back(e);
			}
			const bool bp = r.get<uint8_t>() != 0;
			const bool ep = r.get<uint8_t>() != 0;
			if(bot) {
				refresh(duel);
				const int me = player, foe = 1 - player;
				int foe_best = 0;
				for(const auto& m : snap.mon[foe])
					foe_best = std::max(foe_best, m.up ? std::max(m.atk, (m.pos & POS_FACEUP_DEFENSE) ? m.def / 2 : 0) : 1200);
				const int my_count = static_cast<int>(snap.mon[me].size());
				const int foe_count = static_cast<int>(snap.mon[foe].size());
				double best = 0;
				int best_kind = -1, best_index = -1;
				const auto consider = [&](int kind, size_t i, double score) {
					score += (rng() % 1000) / 1000.0 * 4; // ties are broken at random
					if(score > best) {
						best = score;
						best_kind = kind;
						best_index = static_cast<int>(i);
					}
				};
				const bool busy = bt.actions >= 40;
				for(int kind = 0; kind < 5 && !busy; ++kind) {
					for(size_t i = 0; i < lists[kind].size(); ++i) {
						const Entry& e = lists[kind][i];
						const Card* c = info(e.code);
						if(!c)
							continue;
						const int atk = base_atk(c);
						const int level = c->level;
						const int need = level >= 7 ? 2 : level >= 5 ? 1 : 0;
						if(kind == 0 && e.loc == LOCATION_MZONE) { // flip a Set monster
							if(c->type & 0x200000)
								consider(kind, i, 75);
							else if(foe_count == 0 || atk > foe_best)
								consider(kind, i, 55);
						} else if(kind == 0) { // Normal Summon / Tribute Summon
							int loss = 0;
							if(need) {
								std::vector<int> mine;
								for(const auto& m : snap.mon[me])
									mine.push_back(m.atk);
								std::sort(mine.begin(), mine.end());
								for(int k = 0; k < need && k < static_cast<int>(mine.size()); ++k)
									loss += mine[k];
							}
							if(atk - loss > 0 && (atk >= 1000 || foe_count == 0 || !(c->def > atk)))
								consider(kind, i, 50 + std::min(29, (atk - loss) / 80));
						} else if(kind == 1) {
							consider(kind, i, 75);
						} else if(kind == 2) { // change position
							const Mon* m = mon_at(me, e.seq);
							if(!m || !m->up)
								continue;
							const bool in_attack = (m->pos & POS_FACEUP_ATTACK) != 0;
							if(in_attack && foe_best > m->atk + 100 && m->def > m->atk)
								consider(kind, i, 40);
							else if(!in_attack && (foe_count == 0 || m->atk > foe_best))
								consider(kind, i, 45);
						} else if(kind == 3) { // Set a monster
							if(c->type & 0x200000)
								consider(kind, i, 65);
							else if(atk < 1200 && c->def >= atk)
								consider(kind, i, 49);
							else if(need)
								consider(kind, i, 10);
						} else if(kind == 4) { // Set a Spell/Trap
							const bool activatable = std::any_of(lists[5].begin(), lists[5].end(), [&](const Entry& a) { return a.code == e.code && a.loc == e.loc; });
							if(is_trap(c) || (c->type & 0x10000))
								consider(kind, i, 55);
							else if(!activatable && snap.st[me] < 3)
								consider(kind, i, 20);
						}
					}
				}
				for(size_t i = 0; i < lists[5].size() && !busy; ++i) {
					const Entry& e = lists[5][i];
					const Card* c = info(e.code);
					if(!c)
						continue;
					const uint64_t key = (static_cast<uint64_t>(e.code) << 20) ^ (e.desc << 4) ^ e.loc;
					if(bt.used[key] >= 2)
						continue;
					if(wipe_card(e.code)) { // only when it hurts the other side more
						const bool monsters = e.code == 12580477 || e.code == 53129443 || e.code == 69162969;
						if(monsters ? foe_count <= my_count : snap.st[foe] <= snap.st[me])
							continue;
					}
					double score = is_monster(c) ? 70 : is_spell(c) ? 80 : 45;
					consider(5, i, score);
				}
				if(trace) {
					std::printf("TR t%u p%d idle hand=%d mons=%d/%d st=%d foe_best=%d bp=%d lists=%zu,%zu,%zu,%zu,%zu,%zu ->", turns, me, snap.hand[me], my_count, foe_count, snap.st[me], foe_best, bp,
					            lists[0].size(), lists[1].size(), lists[2].size(), lists[3].size(), lists[4].size(), lists[5].size());
					if(best_kind >= 0)
						std::printf(" kind %d card %u\n", best_kind, best_kind == 5 ? lists[5][best_index].code : lists[best_kind][best_index].code);
					else
						std::printf(" none\n");
				}
				if(best_kind >= 0) {
					++bt.actions;
					if(best_kind == 5) {
						const Entry& e = lists[5][best_index];
						bt.used[(static_cast<uint64_t>(e.code) << 20) ^ (e.desc << 4) ^ e.loc]++;
					}
					respond_int(duel, (best_index << 16) | best_kind);
				} else if(bp) {
					respond_int(duel, 6);
				} else if(ep) {
					respond_int(duel, 7);
				} else {
					reason = "no-idle-option";
					running = false;
				}
				break;
			}
			if(random) {
				std::vector<int32_t> options_;
				for(int kind = 0; kind < 6; ++kind)
					for(size_t i = 0; i < lists[kind].size(); ++i)
						for(int w = 0; w < (kind == 5 ? 4 : 2); ++w)
							options_.push_back(static_cast<int32_t>((i << 16) | kind));
				if(bp) {
					options_.push_back(6);
					options_.push_back(6);
					options_.push_back(6);
				}
				if(ep)
					options_.push_back(7);
				int32_t answer = options_.empty() ? 7 : options_[pick(options_.size())];
				if(puzzle) {
					static const char* const names[] = { "summon", "spsummon", "turn", "setm", "sets", "use", "battle", "end" };
					if(scripted) {
						answer = -1;
						for(int kind = 0; kind < 6 && answer < 0; ++kind)
							for(size_t i = 0; i < lists[kind].size() && answer < 0; ++i)
								if(next_step(names[kind], lists[kind][i].code))
									answer = static_cast<int32_t>((i << 16) | kind);
						if(answer < 0 && bp && next_step("battle"))
							answer = 6;
						if(answer < 0) {
							reason = puzzle_script.empty() ? "script-over" : "script-stuck";
							running = false;
							break;
						}
					}
					const int kind = answer & 0xffff;
					if(kind < 6) {
						const Entry& e = lists[kind][answer >> 16];
						did(names[kind], e.code);
					} else
						did(names[kind]);
				}
				respond_int(duel, answer);
				break;
			}
			int action = -1;
			uint32_t target = 0;
			chain_wanted = 0;
			for(const auto& e : lists[5]) {
				if(e.code != DRIVER)
					continue;
				const int a = static_cast<int>(e.desc & 15);
				if(a == A_CHAIN)
					chain_wanted = static_cast<uint32_t>(e.desc >> 4);
				else {
					action = a;
					target = static_cast<uint32_t>(e.desc >> 4);
				}
			}
			const auto advance = [&]() {
				static const char code[] = "T.advance()";
				OCG_LoadScript(duel, code, static_cast<uint32_t>(sizeof(code) - 1), "advance");
			};
			const auto find = [&](int kind) -> int {
				for(size_t i = 0; i < lists[kind].size(); ++i)
					if(lists[kind][i].code == target)
						return static_cast<int>(i);
				return -1;
			};
			if(action == -1) {
				if(player == 1 && ep) { // the opponent has nothing planned: end the turn
					respond_int(duel, 7);
					break;
				}
				reason = "driver-missing";
				running = false;
				break;
			}
			if(action == A_DONE) {
				reason = "done";
				running = false;
				break;
			}
			if(action == A_RUN) {
				for(size_t i = 0; i < lists[5].size(); ++i)
					if(lists[5][i].code == DRIVER && (lists[5][i].desc & 15) == A_RUN)
						respond_int(duel, static_cast<int32_t>((i << 16) | 5));
				break;
			}
			if(action == A_PASS || action == A_BATTLE) {
				if((action == A_PASS && !ep) || (action == A_BATTLE && !bp)) {
					std::printf("ERR cannot %s now\n", action == A_PASS ? "pass" : "battle");
					reason = "bad-action";
					running = false;
					break;
				}
				advance();
				respond_int(duel, action == A_PASS ? 7 : 6);
				break;
			}
			static const int list_of[] = { 0, 0, 0, 0, 5, 0, 1, 2, 3, 4 };
			const int kind = list_of[action];
			const int i = find(kind);
			if(i < 0) {
				std::printf("ERR action %d on card %u is not offered\n", action, target);
				++errors;
				advance();
				for(size_t k = 0; k < lists[5].size(); ++k)
					if(lists[5][k].code == DRIVER && (lists[5][k].desc & 15) == A_RUN)
						respond_int(duel, static_cast<int32_t>((k << 16) | 5));
				reason = "not-offered";
				running = false;
				break;
			}
			advance();
			respond_int(duel, (i << 16) | kind);
			break;
		}
		case MSG_SELECT_BATTLECMD: {
			const auto nact = r.get<uint32_t>();
			std::vector<uint32_t> quick;
			for(uint32_t i = 0; i < nact; ++i) {
				quick.push_back(r.get<uint32_t>());
				r.skip(15);
			}
			const auto natk = r.get<uint32_t>();
			std::vector<Entry> attackers;
			std::vector<bool> direct;
			for(uint32_t i = 0; i < natk; ++i) {
				Entry e{};
				e.code = r.get<uint32_t>();
				e.con = r.get<uint8_t>();
				e.loc = r.get<uint8_t>();
				e.seq = r.get<uint8_t>();
				direct.push_back(r.get<uint8_t>() != 0);
				attackers.push_back(e);
			}
			const bool m2 = r.get<uint8_t>() != 0;
			const bool ep = r.get<uint8_t>() != 0;
			const int32_t leave = m2 ? 2 : 3;
			if(bot) {
				refresh(duel);
				const int foe = 1 - player;
				int best = -1;
				// an effect can force an attack (no way out of the Battle Phase): then the least bad one
				const bool forced_attack = !m2 && !ep && natk > 0;
				bt.forced_attack = forced_attack;
				double best_score = forced_attack ? -1e9 : 0;
				for(uint32_t i = 0; i < natk; ++i) {
					if(bt.refused.count(attackers[i].seq) && !forced_attack)
						continue;
					const Mon* m = mon_at(player, attackers[i].seq);
					if(!m)
						continue;
					double score = -1e9;
					if(direct[i] || snap.mon[foe].empty())
						score = 5000 + m->atk;
					for(const auto& t : snap.mon[foe])
						score = std::max<double>(score, attack_score(m->atk, t));
					score += (rng() % 100) / 100.0;
					if(score > best_score) {
						best_score = score;
						best = static_cast<int>(i);
					}
				}
				if(trace) {
					std::printf("TR t%u p%d battle attackers=%u foe_mons=%zu ->", turns, static_cast<int>(player), natk, snap.mon[foe].size());
					for(uint32_t i = 0; i < natk; ++i)
						if(const Mon* m = mon_at(player, attackers[i].seq))
							std::printf(" [seq%d atk%d direct%d refused%d]", attackers[i].seq, m->atk, static_cast<int>(direct[i]), static_cast<int>(bt.refused.count(attackers[i].seq)));
					std::printf(" pick=%d\n", best);
				}
				if(best >= 0) {
					const Mon* m = mon_at(player, attackers[best].seq);
					bt.attacker_atk = m->atk;
					bt.attacker_seq = attackers[best].seq;
					bt.refused.insert(attackers[best].seq); // one attack each, unless the core offers it again
					respond_int(duel, (best << 16) | 1);
				} else
					respond_int(duel, leave);
				break;
			}
			if(random) {
				std::vector<int32_t> options_;
				for(uint32_t i = 0; i < natk; ++i)
					for(int w = 0; w < 4; ++w)
						options_.push_back(static_cast<int32_t>((i << 16) | 1));
				for(uint32_t i = 0; i < nact; ++i)
					options_.push_back(static_cast<int32_t>(i << 16));
				if(m2)
					options_.push_back(2);
				if(ep)
					options_.push_back(3);
				int32_t answer = options_.empty() ? leave : options_[pick(options_.size())];
				if(puzzle && scripted) {
					answer = -1;
					for(uint32_t i = 0; i < natk && answer < 0; ++i)
						if(next_step("attack", attackers[i].code))
							answer = static_cast<int32_t>((i << 16) | 1);
					for(uint32_t i = 0; i < nact && answer < 0; ++i)
						if(next_step("quick", quick[i]))
							answer = static_cast<int32_t>(i << 16);
					if(answer < 0 && m2 && next_step("main2"))
						answer = 2;
					if(answer < 0) {
						reason = puzzle_script.empty() ? "script-over" : "script-stuck";
						running = false;
						break;
					}
				}
				if(puzzle) {
					if((answer & 0xffff) == 1)
						did("attack", attackers[answer >> 16].code);
					else if((answer & 0xffff) == 0)
						did("quick", quick[answer >> 16]);
					else
						did((answer & 0xffff) == 2 ? "main2" : "end");
				}
				respond_int(duel, answer);
				break;
			}
			// driven battles: every attacker declares once, then leave the Battle Phase
			respond_int(duel, natk ? 1 : leave);
			break;
		}
		case MSG_SELECT_CHAIN: {
			r.skip(1);
			const bool forced = r.get<uint8_t>() != 0;
			r.skip(8);
			const auto n = r.get<uint32_t>();
			int32_t choice = -1;
			std::vector<Entry> entries;
			for(uint32_t i = 0; i < n; ++i) {
				Entry e{};
				e.code = r.get<uint32_t>();
				e.con = r.get<uint8_t>();
				e.loc = r.get<uint8_t>();
				e.seq = static_cast<int>(r.get<uint32_t>());
				r.skip(4);
				e.desc = r.get<uint64_t>();
				r.skip(1);
				entries.push_back(e);
				if(chain_wanted && e.code == chain_wanted && choice < 0)
					choice = static_cast<int32_t>(i);
			}
			if(bot) {
				choice = -1;
				if(forced)
					choice = n ? 0 : -1;
				else if(bt.chain_depth < 6)
					for(uint32_t i = 0; i < n && choice < 0; ++i) {
						const Card* c = info(entries[i].code);
						const bool trap_like = !c || is_trap(c) || (c->type & 0x10000);
						if(rng() % 100 < (trap_like ? 70u : 90u))
							choice = static_cast<int32_t>(i);
					}
				respond_int(duel, choice);
				break;
			}
			if(choice >= 0)
				chain_wanted = 0;
			else if(random)
				choice = forced ? static_cast<int32_t>(pick(n)) : (n && pick(2) ? static_cast<int32_t>(pick(n)) : -1);
			else
				choice = forced || (say_yes && n && entries[0].code != DRIVER) ? 0 : -1;
			if(puzzle && random && scripted) {
				choice = forced ? 0 : -1;
				for(uint32_t i = 0; i < n; ++i)
					if(next_step("chain", entries[i].code)) {
						choice = static_cast<int32_t>(i);
						break;
					}
			}
			if(puzzle && random && choice >= 0)
				did("chain", entries[choice].code);
			respond_int(duel, choice);
			break;
		}
		case MSG_SELECT_EFFECTYN:
		case MSG_SELECT_YESNO: {
			// driven: only "attack directly?" (string 31) is accepted
			const bool direct = type == MSG_SELECT_YESNO && r.get<uint64_t>() == 31;
			if(bot)
				respond_int(duel, direct || rng() % 100 < 85 ? 1 : 0);
			else {
				int32_t answer = random ? static_cast<int32_t>(pick(2)) : (direct || say_yes ? 1 : 0);
				if(puzzle && random && scripted)
					answer = next_step("yes") || (!next_step("no") && direct) ? 1 : 0;
				if(puzzle && random)
					did(answer ? "yes" : "no");
				respond_int(duel, answer);
			}
			break;
		}
		case MSG_SELECT_OPTION: {
			const auto n = r.get<uint8_t>();
			int32_t answer = random || bot ? static_cast<int32_t>(pick(n)) : 0;
			if(puzzle && random && scripted)
				answer = next_step("option2") ? 1 : next_step("option3") ? 2 : (next_step("option1"), 0);
			if(puzzle && random)
				did(answer == 0 ? "option1" : answer == 1 ? "option2" : "option3");
			respond_int(duel, answer);
			break;
		}
		case MSG_SELECT_CARD:
		case MSG_SELECT_TRIBUTE: {
			const bool cancelable = r.get<uint8_t>() != 0;
			const auto min = r.get<uint32_t>();
			const auto max = r.get<uint32_t>();
			const auto n = r.get<uint32_t>();
			if(bot) {
				std::vector<Pick> picks;
				std::vector<int> weight;
				for(uint32_t i = 0; i < n; ++i) {
					Pick p{};
					p.code = r.get<uint32_t>();
					p.con = r.get<uint8_t>();
					p.loc = r.get<uint8_t>();
					p.seq = static_cast<int>(r.get<uint32_t>());
					if(type == MSG_SELECT_TRIBUTE)
						weight.push_back(r.get<uint8_t>());
					else
						r.skip(4);
					picks.push_back(p);
				}
				if(type == MSG_SELECT_CARD && hint == 549 && bt.attacker_seq >= 0) { // the target of an attack
					int best = -1, best_score = -1000000;
					for(uint32_t i = 0; i < n; ++i) {
						const Mon* m = mon_at(picks[i].con, picks[i].seq);
						const int s = m ? attack_score(bt.attacker_atk, *m) : 0;
						if(s > best_score) {
							best_score = s;
							best = static_cast<int>(i);
						}
					}
					if(cancelable && best_score < 0 && !bt.forced_attack) {
						respond_int(duel, -1);
						break;
					}
					respond_cards(duel, { static_cast<uint32_t>(best < 0 ? 0 : best) });
					break;
				}
				bool cost = type == MSG_SELECT_TRIBUTE || hint == 500 || hint == 501 || hint == 531 || hint == 511 || hint == 512 || hint == 513 || hint == 533;
				bool harm_foe = false, mine = true, theirs = true;
				for(const auto& p : picks) {
					mine = mine && p.con == player;
					theirs = theirs && p.con != player;
				}
				if(!cost && mine && (hint == 502 || hint == 503 || hint == 504 || hint == 505 || hint == 507) &&
				   std::any_of(picks.begin(), picks.end(), [](const Pick& p) { return p.loc == LOCATION_MZONE || p.loc == LOCATION_SZONE || p.loc == LOCATION_HAND; }))
					cost = true; // sending one's own cards away from the field or hand
				if(!cost && theirs)
					harm_foe = true;
				std::vector<uint32_t> order(n);
				for(uint32_t i = 0; i < n; ++i)
					order[i] = i;
				const bool worst_first = cost;
				std::vector<int> value(n);
				for(uint32_t i = 0; i < n; ++i)
					value[i] = card_value(picks[i]) * 4 + static_cast<int>(rng() % 3000) / 10;
				std::sort(order.begin(), order.end(), [&](uint32_t a, uint32_t b) { return worst_first ? value[a] < value[b] : value[a] > value[b]; });
				std::vector<uint32_t> chosen;
				if(type == MSG_SELECT_TRIBUTE) {
					uint32_t got = 0;
					for(auto i : order) {
						if(got >= min)
							break;
						chosen.push_back(i);
						got += weight[i];
					}
				} else {
					uint32_t count = min;
					if(!cost && max > min && (harm_foe || hint == 506 || hint == 509 || hint == 508 || hint == 527))
						count = max;
					if(count == 0 && !cost && n)
						count = 1;
					count = std::min(count, n);
					for(uint32_t i = 0; i < count; ++i)
						chosen.push_back(order[i]);
				}
				respond_cards(duel, chosen);
				break;
			}
			uint32_t count = min;
			if(random && max > min)
				count = min + pick(max - min + 1);
			if(count == 0 && n)
				count = 1;
			if(puzzle && random) {
				std::vector<uint32_t> idx(n);
				std::vector<Pick> picks;
				for(uint32_t i = 0; i < n; ++i) {
					Pick p{};
					p.code = r.get<uint32_t>();
					p.con = r.get<uint8_t>();
					p.loc = r.get<uint8_t>();
					p.seq = static_cast<int>(r.get<uint32_t>());
					r.skip(type == MSG_SELECT_TRIBUTE ? 1 : 4);
					picks.push_back(p);
					idx[i] = i;
				}
				for(uint32_t i = 0; i + 1 < n; ++i)
					std::swap(idx[i], idx[i + pick(n - i)]);
				idx.resize(std::min(count, n));
				if(scripted) {
					std::vector<uint32_t> wanted;
					for(uint32_t k = 0; k < max && !puzzle_script.empty(); ++k)
						for(uint32_t i = 0; i < n; ++i)
							if(std::find(wanted.begin(), wanted.end(), i) == wanted.end() && next_step("pick", picks[i].code)) {
								wanted.push_back(i);
								break;
							}
					if(wanted.size() >= min && !wanted.empty())
						idx = wanted;
				}
				for(auto i : idx)
					did("pick", picks[i].code, picks[i].con, picks[i].loc, picks[i].seq);
				respond_cards(duel, idx);
				break;
			}
			choose_cards(duel, n, count, random);
			break;
		}
		case MSG_SELECT_UNSELECT_CARD: {
			const bool finishable = r.get<uint8_t>() != 0;
			r.skip(1 + 8);
			const auto n = r.get<uint32_t>();
			if(puzzle && random && n) {
				uint32_t at = pick(n);
				bool stop = finishable && pick(2);
				std::vector<uint32_t> codes;
				for(uint32_t i = 0; i < n; ++i) {
					codes.push_back(r.get<uint32_t>());
					r.skip(10);
				}
				if(scripted) {
					stop = finishable;
					at = 0;
					for(uint32_t i = 0; i < n; ++i)
						if(next_step("pick", codes[i])) {
							stop = false;
							at = i;
							break;
						}
				}
				if(stop) {
					respond_int(duel, -1);
					break;
				}
				did("pick", codes[at]);
				std::vector<uint8_t> out;
				put<int32_t>(out, 1);
				put<int32_t>(out, static_cast<int32_t>(at));
				respond(duel, out);
				break;
			}
			if(finishable || n == 0) {
				respond_int(duel, -1);
				break;
			}
			std::vector<uint8_t> out;
			put<int32_t>(out, 1);
			put<int32_t>(out, random || bot ? static_cast<int32_t>(pick(n)) : 0);
			respond(duel, out);
			break;
		}
		case MSG_SELECT_PLACE:
		case MSG_SELECT_DISFIELD: {
			const auto count = r.get<uint8_t>();
			uint32_t flag = r.get<uint32_t>();
			std::vector<uint8_t> out;
			for(int i = 0; i < (count ? count : 1); ++i) {
				bool found = false;
				for(int bit = 0; bit < 32 && !found; ++bit) {
					if(flag & (1u << bit))
						continue;
					const int side = bit >= 16 ? 1 : 0;
					const int rest = bit - side * 16;
					const int loc = rest >= 8 ? LOCATION_SZONE : LOCATION_MZONE;
					const int seq = rest >= 8 ? rest - 8 : rest;
					if((loc == LOCATION_MZONE && seq > 6) || seq > 7)
						continue;
					out.push_back(static_cast<uint8_t>(side ? 1 - player : player));
					out.push_back(static_cast<uint8_t>(loc));
					out.push_back(static_cast<uint8_t>(seq));
					flag |= 1u << bit;
					found = true;
				}
			}
			respond(duel, out);
			break;
		}
		case MSG_SELECT_POSITION: {
			const auto code = r.get<uint32_t>();
			const auto positions = r.get<uint8_t>();
			std::vector<int32_t> allowed;
			for(int32_t pos : { POS_FACEUP_ATTACK, POS_FACEUP_DEFENSE, POS_FACEDOWN_DEFENSE, POS_FACEDOWN_ATTACK })
				if(positions & pos)
					allowed.push_back(pos);
			if(bot && (positions & POS_FACEUP_ATTACK) && (positions & POS_FACEUP_DEFENSE)) {
				const Card* c = info(code);
				const bool attack = !c || c->atk >= c->def || c->atk >= 1500;
				respond_int(duel, attack ? POS_FACEUP_ATTACK : POS_FACEUP_DEFENSE);
				break;
			}
			const int32_t answer = allowed.empty() ? 1 : allowed[random && !scripted ? pick(allowed.size()) : 0];
			if(puzzle && random)
				did(answer == POS_FACEUP_ATTACK ? "atk" : answer == POS_FACEUP_DEFENSE ? "def" : "facedown");
			respond_int(duel, answer);
			break;
		}
		case MSG_SORT_CHAIN:
		case MSG_SORT_CARD:
			respond_int(duel, -1);
			break;
		case MSG_SELECT_SUM: {
			// the first set of cards whose values fit (max 0: "at least", with no card to spare)
			const bool at_least = r.get<uint8_t>() != 0;
			const int32_t target = static_cast<int32_t>(r.get<uint32_t>());
			const auto min = r.get<uint32_t>();
			const auto max = r.get<uint32_t>();
			const auto nmust = r.get<uint32_t>();
			int32_t base = 0;
			for(uint32_t i = 0; i < nmust; ++i) {
				r.skip(14);
				base += r.get<uint32_t>() & 0xffff;
			}
			const auto n = r.get<uint32_t>();
			std::vector<int32_t> values;
			for(uint32_t i = 0; i < n; ++i) {
				r.skip(14);
				values.push_back(static_cast<int32_t>(r.get<uint32_t>() & 0xffff));
			}
			bool found = false;
			for(uint32_t set = 1; set < (1u << (n > 16 ? 16 : n)) && !found; ++set) {
				int32_t sum = base, smallest = 0x7fffffff;
				std::vector<uint32_t> idx;
				for(uint32_t i = 0; i < n && i < 16; ++i)
					if(set & (1u << i)) {
						sum += values[i];
						smallest = values[i] < smallest ? values[i] : smallest;
						idx.push_back(i);
					}
				if(at_least ? (sum >= target && sum - smallest < target) : (sum == target && idx.size() >= min && idx.size() <= max)) {
					respond_cards(duel, idx);
					found = true;
				}
			}
			if(!found) {
				reason = "no-sum";
				running = false;
			}
			break;
		}
		case MSG_ANNOUNCE_RACE:
		case MSG_ANNOUNCE_ATTRIB: {
			// count, then the bit mask of what may be announced
			const auto count = r.get<uint8_t>();
			uint64_t mask = type == MSG_ANNOUNCE_RACE ? r.get<uint64_t>() : r.get<uint32_t>();
			std::vector<int> bits;
			for(int b = 0; b < 64; ++b)
				if(mask & (1ull << b))
					bits.push_back(b);
			uint64_t answer = 0;
			for(int k = 0; k < (count ? count : 1) && !bits.empty(); ++k) {
				const int at = static_cast<int>(pick(bits.size()));
				answer |= 1ull << bits[at];
				bits.erase(bits.begin() + at);
			}
			if(type == MSG_ANNOUNCE_RACE)
				respond(duel, [&] { std::vector<uint8_t> o; put<uint64_t>(o, answer); return o; }());
			else
				respond_int(duel, static_cast<int32_t>(answer));
			break;
		}
		case MSG_ANNOUNCE_NUMBER: {
			const auto count = r.get<uint8_t>();
			respond_int(duel, static_cast<int32_t>(pick(count)));
			break;
		}
		case MSG_ANNOUNCE_CARD: {
			// any card that is in a deck of this duel; the core asks again when it is not allowed
			std::vector<uint32_t> names;
			for(const auto& c : setup)
				if(c.loc == LOCATION_DECK || c.loc == LOCATION_EXTRA)
					names.push_back(c.code);
			respond_int(duel, names.empty() ? 0 : static_cast<int32_t>(names[pick(names.size())]));
			break;
		}
		case MSG_SELECT_COUNTER:
		default:
			reason = "unhandled-prompt";
			std::printf("MSG unhandled prompt %d\n", type);
			running = false;
			break;
		}
	}
	if(bot) {
		refresh(duel);
		if(winner < 0) // the turn limit: whoever has more LP leads
			winner = snap.lp[0] > snap.lp[1] ? 0 : snap.lp[1] > snap.lp[0] ? 1 : 2;
		std::printf("RESULT winner=%d how=%s turns=%u lp0=%d lp1=%d prompts=%u errors=%d\n", winner, reason, turns, snap.lp[0], snap.lp[1], prompts, errors);
	}
	if(puzzle) {
		++puzzle_played;
		--puzzle_left;
		if(winner == puzzle_side) {
			++puzzle_won;
			std::printf("LINE%s\n", puzzle_line.c_str());
		} else if(std::strcmp(reason, "win") != 0)
			std::printf("ERR play-out ended with %s:%s\n", reason, puzzle_line.c_str());
	} else
		std::printf("END %s errors=%d prompts=%u\n", reason, errors, prompts);
	OCG_DestroyDuel(duel);
	return 0;
}

// a duel that does not come back (a script loop) ends the run; the caller runs the rest again
static void hang_exit() {
	std::fflush(stdout);
	static const char text[] = "END hang\n";
#ifdef _WIN32
	_write(1, text, sizeof(text) - 1);
	_exit(3);
#else
	if(write(1, text, sizeof(text) - 1) < 0)
		_exit(4);
	_exit(3);
#endif
}

#ifdef _WIN32
// Windows has no SIGALRM: a watcher thread ends the process when the deadline passes
static std::atomic<long long> deadline_ms{0};
static long long now_ms() {
	return std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now().time_since_epoch()).count();
}
static void arm(int seconds) {
	deadline_ms = seconds ? now_ms() + seconds * 1000LL : 0;
}
static void start_watchdog() {
	std::thread([] {
		for(;;) {
			std::this_thread::sleep_for(std::chrono::milliseconds(200));
			long long d = deadline_ms.load();
			if(d && now_ms() > d)
				hang_exit();
		}
	}).detach();
}
#else
static void on_alarm(int) { hang_exit(); }
static void arm(int seconds) { alarm(seconds); }
static void start_watchdog() { std::signal(SIGALRM, on_alarm); }
#endif

int main(int argc, char** argv) {
	if(argc < 2)
		return 2;
	start_watchdog();
	std::ifstream scenario(argv[1]);
	if(!scenario)
		return 2;
	std::setvbuf(stdout, nullptr, _IOFBF, 1 << 16);
	std::vector<std::vector<std::string>> sections(1);
	std::string line;
	bool batch = false; // a first line "batch": every duel is headed by "=== <n>", even a single one
	while(std::getline(scenario, line)) {
		if(!line.empty() && line.back() == '\r')
			line.pop_back();
		if(line == "batch")
			batch = true;
		else if(line == "---")
			sections.emplace_back();
		else
			sections.back().push_back(line);
	}
	int status = 0;
	for(size_t i = 0; i < sections.size(); ++i) {
		if(batch || sections.size() > 1)
			std::printf("=== %zu\n", i);
		puzzle_left = puzzle_won = puzzle_played = 0;
		do {
			arm(60);
			status |= run_duel(sections[i]);
			arm(0);
		} while(puzzle_left > 0);
		if(puzzle_played)
			std::printf("SOLVED %d %d\n", puzzle_won, puzzle_played);
	}
	return status;
}
