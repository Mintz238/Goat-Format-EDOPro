#include "campaign_mode.h"
#include "goat_debug.h"
#include <fstream>
#include <ctime>
#include <chrono>
#include <unordered_map>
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
bool CampaignMode::InitFromCli(const args_t& args) {
	g_cfg = CampaignLaunchConfig{};
	g_tel = CampaignTelemetry{};
	g_journey_gold = 0;

	if(args[LAUNCH_PARAM::LANGUAGE_OVERRIDE].enabled && !args[LAUNCH_PARAM::LANGUAGE_OVERRIDE].argument.empty()) {
		auto lang = Utils::ToUTF8IfNeeded(args[LAUNCH_PARAM::LANGUAGE_OVERRIDE].argument);
		if(lang == "en" || lang == "vi")
			g_cfg.language = lang;
	}

	if(args[LAUNCH_PARAM::REPLAY_FILE].enabled && !args[LAUNCH_PARAM::REPLAY_FILE].argument.empty()) {
		g_cfg.replay_only = true;
		g_cfg.replay_path = epro::path_string(args[LAUNCH_PARAM::REPLAY_FILE].argument);
		return true;
	}

	if(!args[LAUNCH_PARAM::CAMPAIGN_LAUNCH].enabled || args[LAUNCH_PARAM::CAMPAIGN_LAUNCH].argument.empty())
		return false;

	auto json_path = Utils::ToUTF8IfNeeded(args[LAUNCH_PARAM::CAMPAIGN_LAUNCH].argument);
	std::ifstream ifs(json_path);
	if(!ifs.is_open()) {
		ErrorLog("Failed to open campaign launch config: {}", json_path);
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
	// the lobby's setting; the in-duel checkboxes are created after this and read it
	gGameConfig->auto_standby = g_cfg.auto_standby;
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
	auto args = Utils::ToPathString(epro::format(
		L"WindBot.exe HostInfo=\"\" Deck=\"{}\" Port={} Version={} name=\"{}\" Difficulty={} Chat=false Hand=0 DbPaths={} DeckFile=\"{}\" AssetPath=./WindBot",
		bot.deck, g_cfg.port, CLIENT_VERSION, bot.name, g_cfg.bot_difficulty, WindBot::serialized_databases, bot.deckfile));
	STARTUPINFO si{ sizeof(si) };
	si.dwFlags = STARTF_USESHOWWINDOW;
	si.wShowWindow = SW_HIDE;
	PROCESS_INFORMATION pi;
	if(CreateProcess(EPRO_TEXT("./WindBot/WindBot.exe"), &args[0], nullptr, nullptr, false, 0, nullptr, nullptr, &si, &pi)) {
		CloseHandle(pi.hProcess);
		CloseHandle(pi.hThread);
	} else {
		ErrorLog("CampaignMode: Failed to launch ./WindBot/WindBot.exe");
	}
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
		g_tel.damage_dealt += amount;
		if(amount > g_tel.max_single_hit)
			g_tel.max_single_hit = amount;
	} else if(local_player == 0) {
		g_tel.damage_taken += amount;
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
		{"replay_file", g_tel.saved_replay_path},
		// the player may have toggled it from the pause menu: the lobby keeps the new value
		{"auto_standby", static_cast<bool>(gGameConfig->auto_standby)}
	};

	auto out_path = Utils::ToUTF8IfNeeded(g_cfg.result_out);
	std::ofstream ofs(out_path);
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
