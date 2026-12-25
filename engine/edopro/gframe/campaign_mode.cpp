#include "campaign_mode.h"
#include "goat_debug.h"
#include <fstream>
#include <ctime>
#include <limits>
#include <chrono>
#include <unordered_map>
#include <map>
#include <array>
#include <mutex>
#include <cstdio>
#include <atomic>
#include <irrlicht.h>
#include <nlohmann/json.hpp>
#include "utils.h"
#include "logging.h"
#include "game.h"
#include "game_config.h"
#include "netserver.h"
#include "duelclient.h"
#include "deck_manager.h"
#include "windbot.h"
#include "Base64.h"
#include "fmt.h"

#if EDOPRO_WINDOWS
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <thread>
#elif EDOPRO_ANDROID
#include "porting.h"
#endif

namespace ygo {

static CampaignLaunchConfig g_cfg;
static CampaignTelemetry g_tel;
// may be added to from the duel host's thread
static std::atomic<int> g_journey_gold{ 0 };

void CampaignMode::AddJourneyGold(int amount) {
	if(amount > 0 && amount < 100000)
		g_journey_gold += amount;
}

// {code, card, slot} -> {atk, def}, summed over the duel
static std::mutex g_journey_grow_mutex;
static std::map<std::array<long long, 3>, std::array<long long, 2>> g_journey_grow;

void CampaignMode::AddJourneyGrow(const char* text) {
	long long code, card, slot, atk, def;
	if(std::sscanf(text, "%lld %lld %lld %lld %lld", &code, &card, &slot, &atk, &def) != 5)
		return;
	std::lock_guard<std::mutex> lock(g_journey_grow_mutex);
	auto& sum = g_journey_grow[{code, card, slot}];
	sum[0] += atk;
	sum[1] += def;
}
static nlohmann::json JourneyGrowJson() {
	auto out = nlohmann::json::array();
	std::lock_guard<std::mutex> lock(g_journey_grow_mutex);
	for(const auto& [key, sum] : g_journey_grow)
		out.push_back({ key[0], key[1], key[2], sum[0], sum[1] });
	return out;
}
bool CampaignMode::InitFromCli(const args_t& args) {
	g_cfg = CampaignLaunchConfig{};
	g_tel = CampaignTelemetry{};
	g_journey_gold = 0;
	{
		std::lock_guard<std::mutex> lock(g_journey_grow_mutex);
		g_journey_grow.clear();
	}

	if(args[LAUNCH_PARAM::LANGUAGE_OVERRIDE].enabled && !args[LAUNCH_PARAM::LANGUAGE_OVERRIDE].argument.empty()) {
		auto lang = Utils::ToUTF8IfNeeded(args[LAUNCH_PARAM::LANGUAGE_OVERRIDE].argument);
		if(lang == "en" || lang == "vi")
			g_cfg.language = lang;
	}

	// the lobby writes its interface before a duel or a replay starts (app/src/utils/duelLaunch.ts writeDuelUi)
	if(std::ifstream ui("./saves/duel_ui.json"); ui.is_open()) {
		try {
			nlohmann::json j;
			ui >> j;
			g_cfg.ui_theme = j.value("theme", "classic");
			g_cfg.fx_level = j.value("fx_level", 2);
		} catch(const std::exception& e) {
			ErrorLog("Bad duel_ui.json: {}", e.what());
		}
	}

	if(args[LAUNCH_PARAM::REPLAY_FILE].enabled && !args[LAUNCH_PARAM::REPLAY_FILE].argument.empty()) {
		g_cfg.replay_only = true;
		g_cfg.replay_path = epro::path_string(args[LAUNCH_PARAM::REPLAY_FILE].argument);
		return true;
	}

	if(!args[LAUNCH_PARAM::CAMPAIGN_LAUNCH].enabled || args[LAUNCH_PARAM::CAMPAIGN_LAUNCH].argument.empty())
		return false;

	// a path_string (not UTF-8): on Windows the folders above may hold letters outside the code page
	const epro::path_string json_path(args[LAUNCH_PARAM::CAMPAIGN_LAUNCH].argument);
	std::ifstream ifs(json_path.data());
	if(!ifs.is_open()) {
		ErrorLog("Failed to open campaign launch config: {}", Utils::ToUTF8IfNeeded(json_path));
		return false;
	}

	try {
		nlohmann::json j;
		ifs >> j;
		g_cfg.active = true;
		g_cfg.language = j.value("language", "vi");
		g_cfg.player_name = j.value("player_name", "Duelist");
		g_cfg.player_deck = Utils::ToPathString(j.value("player_deck", ""));
		g_cfg.bot_name = j.value("bot_name", "Anzu Mazaki");
		g_cfg.bot_deck = Utils::ToPathString(j.value("bot_deck", ""));
		g_cfg.bot_ai = j.value("bot_ai", "Default");
		g_cfg.bot_difficulty = j.value("bot_difficulty", 1);
		g_cfg.match_mode = j.value("match_mode", false);
		g_cfg.allow_forbidden = j.value("allow_forbidden", false);
		g_cfg.duel_mat = Utils::ToPathString(j.value("duel_mat", ""));
		g_cfg.replay_dir = Utils::ToPathString(j.value("replay_dir", ""));
		g_cfg.result_out = Utils::ToPathString(j.value("result_out", ""));
		g_cfg.auto_save_replay = j.value("auto_save_replay", true);
		g_cfg.auto_standby = j.value("auto_standby", false);
		g_cfg.auto_place = j.value("auto_place", false);
		g_cfg.port = static_cast<uint16_t>(j.value("port", 17911));
		g_cfg.player_lp = j.value("player_lp", 0);
		g_cfg.bot_lp = j.value("bot_lp", 0);
		g_cfg.player_lp_cap = j.value("player_lp_cap", 0u);
		g_cfg.no_check_deck = j.value("no_check_deck", false);
		g_cfg.extra_cdb = Utils::ToPathString(j.value("extra_cdb", ""));
		g_cfg.extra_script_dir = Utils::ToPathString(j.value("extra_script_dir", ""));
		if(!g_cfg.extra_script_dir.empty() && g_cfg.extra_script_dir.back() != EPRO_TEXT('/'))
			g_cfg.extra_script_dir.push_back(EPRO_TEXT('/'));
		g_cfg.player_rule_cards = j.value("player_rule_cards", std::vector<uint32_t>{});
		g_cfg.bot_rule_cards = j.value("bot_rule_cards", std::vector<uint32_t>{});
		g_cfg.system_rule_cards = j.value("system_rule_cards", std::vector<uint32_t>{});
		g_cfg.player_hand_bonus = j.value("player_hand_bonus", 0);
		g_cfg.bot_hand_bonus = j.value("bot_hand_bonus", 0);
		g_cfg.debug_bridge = j.value("debug_bridge", false);
		g_cfg.debug_bridge_port = static_cast<uint16_t>(j.value("debug_bridge_port", 17990));
		g_cfg.debug_dir = j.value("debug_dir", "");
		if(g_cfg.debug_bridge)
			GoatDebug::Start(g_cfg.debug_bridge_port, g_cfg.debug_dir);
		return true;
	} catch(const std::exception& e) {
		ErrorLog("Failed parsing campaign launch config: {}", e.what());
		g_cfg.active = false;
		return false;
	}
}

bool CampaignMode::IsActive() {
	return g_cfg.active;
}

bool CampaignMode::IsReplayOnly() {
	return g_cfg.replay_only;
}

const CampaignLaunchConfig& CampaignMode::Config() {
	return g_cfg;
}

CampaignTelemetry& CampaignMode::Telemetry() {
	return g_tel;
}

const std::string& CampaignMode::GetLanguage() {
	return g_cfg.language;
}

bool CampaignMode::StartCampaignDuel() {
	if(!g_cfg.active)
		return false;

	gGameConfig->nickname = BufferIO::DecodeUTF8(g_cfg.player_name);
	gGameConfig->gamename = L"GoatPro";
	// the lobby's settings; the in-duel checkboxes are created after this and read them
	gGameConfig->auto_standby = g_cfg.auto_standby;
	gGameConfig->auto_place = g_cfg.auto_place;
	gGameConfig->serverport = epro::to_wstring(g_cfg.port);
	mainGame->ebNickName->setText(gGameConfig->nickname.data());

	// Pick a free port starting at g_cfg.port
	uint16_t chosen_port = g_cfg.port;
	bool started = false;
	for(int offset = 0; offset < 20; ++offset) {
		if(NetServer::StartServer(static_cast<uint16_t>(g_cfg.port + offset))) {
			chosen_port = static_cast<uint16_t>(g_cfg.port + offset);
			started = true;
			break;
		}
	}
	if(!started) {
		ErrorLog("CampaignMode: Failed to start local NetServer");
		return false;
	}
	g_cfg.port = chosen_port;

	const uint32_t ip = 0x0100007F; // 127.0.0.1 in network byte order
	if(!DuelClient::StartClient({ &ip, epro::Address::INET }, g_cfg.port, 0, true)) {
		NetServer::StopServer();
		ErrorLog("CampaignMode: Failed to start local DuelClient");
		return false;
	}
	DuelClient::is_local_host = true;
	mainGame->HideElement(mainGame->wMainMenu);
	return true;
}

#if EDOPRO_WINDOWS
// Goat Pro Windows build: the same bot (WindBotAndroid built for win-x64) started with the same
// arguments, log files and exit line as android GoatWindBotRunner.runAndroid, so both platforms
// behave and report alike. The exe path comes from GOAT_WINDBOT_EXE (set by the Windows lobby).
static std::wstring QuoteWinArg(const std::wstring& arg) {
	std::wstring out = L"\"";
	size_t slashes = 0;
	for(wchar_t c : arg) {
		if(c == L'\\') {
			++slashes;
			continue;
		}
		if(c == L'"')
			out.append(slashes * 2 + 1, L'\\');
		else
			out.append(slashes, L'\\');
		slashes = 0;
		out.push_back(c);
	}
	out.append(slashes * 2, L'\\');
	out.push_back(L'"');
	return out;
}

static void LaunchWindowsBot(const WindBot& bot) {
	wchar_t exe_buf[MAX_PATH * 2]{};
	std::wstring exe = GetEnvironmentVariableW(L"GOAT_WINDBOT_EXE", exe_buf, MAX_PATH * 2) ? exe_buf : L"windbot_rt\\WindBotAndroid.exe";
	std::string db_path;
	for(const auto& db : WindBot::databases) {
		if(!db_path.empty())
			db_path.push_back('|');
		db_path += db.get<std::string>();
	}
	if(db_path.empty())
		db_path = Utils::ToUTF8IfNeeded(Utils::GetAbsolutePath(EPRO_TEXT("./cards_en.cdb"sv)));
	const auto asset_dir = Utils::ToUnicodeIfNeeded(Utils::GetAbsolutePath(EPRO_TEXT("./WindBot"sv)));
	std::wstring cmd = QuoteWinArg(exe);
	auto add = [&cmd](const std::wstring& a) { cmd += L' '; cmd += QuoteWinArg(a); };
	add(L"HostInfo=");
	add(L"Deck=" + bot.deck);
	add(L"Port=" + epro::to_wstring(g_cfg.port));
	add(L"Version=" + epro::to_wstring(CLIENT_VERSION));
	add(L"Name=" + bot.name);
	add(L"Difficulty=" + epro::to_wstring(g_cfg.bot_difficulty));
	add(L"Chat=false");
	add(L"Hand=0");
	add(L"Debug=true");
	add(L"DbPath=" + BufferIO::DecodeUTF8(db_path));
	add(L"AssetPath=" + asset_dir);
	if(!bot.deckfile.empty())
		add(L"DeckFile=" + bot.deckfile);

	// keep the run before this one: the lobby's log export shows both
	if(GetFileAttributesW(L"windbot_last.log") != INVALID_FILE_ATTRIBUTES) {
		DeleteFileW(L"windbot_prev.log");
		MoveFileW(L"windbot_last.log", L"windbot_prev.log");
	}
	SECURITY_ATTRIBUTES sa{ sizeof(sa), nullptr, TRUE };
	HANDLE log = CreateFileW(L"windbot_last.log", FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE, &sa, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
	if(log != INVALID_HANDLE_VALUE) {
		static constexpr char header[] = "=== Attempt (default-jit, trace=false) ===\r\n";
		DWORD written = 0;
		WriteFile(log, header, sizeof(header) - 1, &written, nullptr);
	}
	STARTUPINFOW si{ sizeof(si) };
	si.dwFlags = STARTF_USESHOWWINDOW | (log != INVALID_HANDLE_VALUE ? STARTF_USESTDHANDLES : 0);
	si.wShowWindow = SW_HIDE;
	si.hStdInput = nullptr;
	si.hStdOutput = log;
	si.hStdError = log;
	// The bot dies with the duel window (android: GoatWindBotRunner.stopAll on finish).
	static HANDLE job = [] {
		HANDLE j = CreateJobObjectW(nullptr, nullptr);
		JOBOBJECT_EXTENDED_LIMIT_INFORMATION info{};
		info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
		if(j)
			SetInformationJobObject(j, JobObjectExtendedLimitInformation, &info, sizeof(info));
		return j;
	}();
	PROCESS_INFORMATION pi{};
	if(!CreateProcessW(exe.data(), cmd.data(), nullptr, nullptr, log != INVALID_HANDLE_VALUE, CREATE_NO_WINDOW | CREATE_SUSPENDED,
					   nullptr, nullptr, &si, &pi)) {
		ErrorLog("CampaignMode: Failed to launch {} (error {})", Utils::ToUTF8IfNeeded(exe), GetLastError());
		if(log != INVALID_HANDLE_VALUE)
			CloseHandle(log);
		return;
	}
	if(job)
		AssignProcessToJobObject(job, pi.hProcess);
	ResumeThread(pi.hThread);
	CloseHandle(pi.hThread);
	// same closing line as the android runner: "[exit=<code> at HH:MM:SS]"
	std::thread([proc = pi.hProcess, log] {
		WaitForSingleObject(proc, INFINITE);
		DWORD code = 0;
		GetExitCodeProcess(proc, &code);
		CloseHandle(proc);
		if(log == INVALID_HANDLE_VALUE)
			return;
		SYSTEMTIME st;
		GetLocalTime(&st);
		const auto line = epro::format("[exit={} at {:02}:{:02}:{:02}]\r\n", static_cast<int>(code), st.wHour, st.wMinute, st.wSecond);
		DWORD written = 0;
		WriteFile(log, line.data(), static_cast<DWORD>(line.size()), &written, nullptr);
		CloseHandle(log);
	}).detach();
}
#endif

void CampaignMode::LaunchCampaignBot() {
	if(!g_cfg.active || g_tel.bot_launched)
		return;
	g_tel.bot_launched = true;

	WindBot bot;
	bot.name = BufferIO::DecodeUTF8(g_cfg.bot_name);
	bot.deck = BufferIO::DecodeUTF8(g_cfg.bot_ai);
	bot.deckfile = Utils::ToUnicodeIfNeeded(g_cfg.bot_deck);
	bot.difficulty = g_cfg.bot_difficulty;

#if !EDOPRO_ANDROID && !EDOPRO_IOS && !EDOPRO_HAIKU
	if(!WindBot::serialized) {
		WindBot::serialized = true;
		WindBot::serialized_databases = base64_encode<decltype(WindBot::serialized_databases)>(
			WindBot::databases.dump(-1, ' ', false, nlohmann::detail::error_handler_t::replace));
	}
#endif

#if EDOPRO_WINDOWS
	LaunchWindowsBot(bot);
#elif EDOPRO_ANDROID
	nlohmann::json param({
		{"HostInfo", ""},
		{"Deck", BufferIO::EncodeUTF8(bot.deck)},
		{"Port", epro::to_string(g_cfg.port)},
		{"Version", epro::to_string(CLIENT_VERSION)},
		{"Name", BufferIO::EncodeUTF8(bot.name)},
		{"Difficulty", epro::to_string(g_cfg.bot_difficulty)},
		{"Chat", "0"},
		{"Hand", "0"},
		{"DeckFile", Utils::ToUTF8IfNeeded(g_cfg.bot_deck)}
	});
	porting::launchWindbot(param.dump());
#endif
}

void CampaignMode::RecordDuelStart() {
	if(g_tel.start_time_ms == 0) {
		g_tel.start_time_ms = std::chrono::duration_cast<std::chrono::milliseconds>(
			std::chrono::steady_clock::now().time_since_epoch()).count();
	}
}

void CampaignMode::RecordGameWin(int local_winner, int player_lp, int bot_lp, int turn_count) {
	g_tel.last_game_winner = local_winner;
	g_tel.final_player_lp = player_lp;
	g_tel.final_bot_lp = bot_lp;
	if(turn_count > g_tel.turns)
		g_tel.turns = turn_count;
	if(local_winner == 0)
		g_tel.player_game_wins++;
	else if(local_winner == 1)
		g_tel.bot_game_wins++;
}

void CampaignMode::RecordDamage(int local_player, int amount) {
	if(amount <= 0)
		return;
	if(local_player == 1) {
		g_tel.damage_dealt = static_cast<int>(std::min<int64_t>(int64_t{ g_tel.damage_dealt } + amount, std::numeric_limits<int>::max()));
		if(amount > g_tel.max_single_hit)
			g_tel.max_single_hit = amount;
	} else if(local_player == 0) {
		g_tel.damage_taken = static_cast<int>(std::min<int64_t>(int64_t{ g_tel.damage_taken } + amount, std::numeric_limits<int>::max()));
	}
}

void CampaignMode::RecordSummon(int local_player) {
	if(local_player == 0)
		g_tel.monsters_summoned++;
}

void CampaignMode::RecordCardActivate(int local_player, uint32_t card_type) {
	if(local_player != 0)
		return;
	if(card_type & TYPE_SPELL)
		g_tel.spells_activated++;
	else if(card_type & TYPE_TRAP)
		g_tel.traps_activated++;
}

void CampaignMode::RecordDraw(int local_player, int count) {
	if(local_player == 0 && count > 0)
		g_tel.cards_drawn += count;
}

void CampaignMode::RecordDestroy(int local_player, uint32_t card_type) {
	if(local_player == 1 && (card_type & TYPE_MONSTER))
		g_tel.monsters_destroyed++;
}

void CampaignMode::WriteResult(const std::string& reason) {
	if(!g_cfg.active || g_tel.result_written || g_cfg.result_out.empty())
		return;
	g_tel.result_written = true;

	if(g_tel.start_time_ms > 0) {
		const auto now_ms = std::chrono::duration_cast<std::chrono::milliseconds>(
			std::chrono::steady_clock::now().time_since_epoch()).count();
		if(now_ms > g_tel.start_time_ms)
			g_tel.duration_sec = static_cast<int>((now_ms - g_tel.start_time_ms) / 1000);
	}

	std::string winner = "draw";
	if(reason == "surrender" || reason == "window_closed") {
		if(reason != "surrender" && (g_tel.player_game_wins > g_tel.bot_game_wins || (g_tel.player_game_wins == g_tel.bot_game_wins && g_tel.last_game_winner == 0)))
			winner = "player";
		else if(reason == "window_closed" && (g_tel.bot_game_wins > g_tel.player_game_wins || (g_tel.player_game_wins == g_tel.bot_game_wins && g_tel.last_game_winner == 1)))
			winner = "bot";
		else
			winner = "surrender";
	} else {
		if(g_tel.player_game_wins > g_tel.bot_game_wins)
			winner = "player";
		else if(g_tel.bot_game_wins > g_tel.player_game_wins)
			winner = "bot";
		else if(g_tel.last_game_winner == 0)
			winner = "player";
		else if(g_tel.last_game_winner == 1)
			winner = "bot";
	}

	nlohmann::json out = {
		{"winner", winner},
		{"reason", reason},
		{"player_wins", g_tel.player_game_wins},
		{"bot_wins", g_tel.bot_game_wins},
		{"player_lp", g_tel.final_player_lp},
		{"bot_lp", g_tel.final_bot_lp},
		{"turns", g_tel.turns},
		{"damage_dealt", g_tel.damage_dealt},
		{"damage_taken", g_tel.damage_taken},
		{"max_single_hit", g_tel.max_single_hit},
		{"duration_sec", g_tel.duration_sec},
		{"monsters_summoned", g_tel.monsters_summoned},
		{"spells_activated", g_tel.spells_activated},
		{"traps_activated", g_tel.traps_activated},
		{"monsters_destroyed", g_tel.monsters_destroyed},
		{"cards_drawn", g_tel.cards_drawn},
		{"gold_earned", g_journey_gold.load()},
		{"grow", JourneyGrowJson()},
		{"replay_file", g_tel.saved_replay_path},
		// the player may have toggled them from the pause menu: the lobby keeps the new values
		{"auto_standby", static_cast<bool>(gGameConfig->auto_standby)},
		{"auto_place", static_cast<bool>(gGameConfig->auto_place)}
	};

	std::ofstream ofs(g_cfg.result_out.data());
	if(ofs.is_open()) {
		ofs << out.dump(2);
	}
}

void CampaignMode::FlushOnExit() {
	if(g_cfg.active && !g_tel.result_written) {
		WriteResult("window_closed");
	}
}

bool CampaignMode::IsJourneyMode() {
	return g_cfg.active && !g_cfg.extra_cdb.empty();
}

uint8_t CampaignMode::GetCardTier(uint32_t code) {
	static bool loaded = false;
	static std::unordered_map<uint32_t, uint8_t> tiers;
	if(!loaded) {
		loaded = true;
		std::ifstream ifs("./rarity_tiers.txt");
		uint32_t cid = 0;
		int t = 0;
		while(ifs >> cid >> t) {
			if(t >= 0 && t <= 5)
				tiers[cid] = static_cast<uint8_t>(t);
		}
	}
	auto it = tiers.find(code);
	return (it != tiers.end()) ? it->second : 0;
}

}
