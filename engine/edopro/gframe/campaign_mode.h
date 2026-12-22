#ifndef CAMPAIGN_MODE_H
#define CAMPAIGN_MODE_H

#include <cstdint>
#include <string>
#include <vector>
#include "cli_args.h"
#include "text_types.h"

namespace ygo {

struct CampaignLaunchConfig {
	bool active{ false };
	bool replay_only{ false };
	epro::path_string replay_path;
	std::string language{ "vi" };
	std::string player_name{ "Duelist" };
	epro::path_string player_deck;
	std::string bot_name{ "Anzu Mazaki" };
	epro::path_string bot_deck;
	std::string bot_ai{ "Default" };
	int bot_difficulty{ 1 };
	bool match_mode{ false };
	bool allow_forbidden{ false };
	epro::path_string duel_mat;
	epro::path_string replay_dir;
	epro::path_string result_out;
	bool auto_save_replay{ true };
	bool auto_standby{ false };       // take mandatory effects without asking, in any phase
	bool auto_place{ false };         // put cards in the first free zone from the left
	std::string ui_theme{ "classic" }; // lobby interface whose duel skin is used
	int fx_level{ 2 };                // 0 no duel effects, 1 light, 2 full (duel_fx.h)
	uint16_t port{ 17911 };
	// Goat Pro Journey (roguelike) options; all optional, defaults keep campaign behaviour.
	int player_lp{ 0 };               // > 0: human starts with this LP
	int bot_lp{ 0 };                  // > 0: bot starts with this LP
	uint32_t player_lp_cap{ 0 };      // > 0: recovery cannot raise the human's LP above this
	bool no_check_deck{ false };      // skip banlist, copy limit and deck size checks
	epro::path_string extra_cdb;      // per-run card database (enhanced cards)
	epro::path_string extra_script_dir; // per-run generated scripts, searched first
	// Environment buffs: rule cards (rows of extra_cdb) kept outside the field, and opening hand changes.
	std::vector<uint32_t> player_rule_cards;
	std::vector<uint32_t> bot_rule_cards;
	std::vector<uint32_t> system_rule_cards;
	int player_hand_bonus{ 0 };       // added to the human's opening hand, may be negative
	int bot_hand_bonus{ 0 };
	// Goat Pro debug APK only: adb debug bridge (see goat_debug.h).
	bool debug_bridge{ false };
	uint16_t debug_bridge_port{ 17990 };
	std::string debug_dir;            // cheat queue for goat_debug.lua
};

struct CampaignTelemetry {
	bool result_written{ false };
	bool duel_started{ false };
	bool bot_launched{ false };
	int player_game_wins{ 0 };
	int bot_game_wins{ 0 };
	int last_game_winner{ -1 };
	int final_player_lp{ 8000 };
	int final_bot_lp{ 8000 };
	int turns{ 0 };
	int damage_dealt{ 0 };
	int damage_taken{ 0 };
	int max_single_hit{ 0 };
	int64_t start_time_ms{ 0 };
	int duration_sec{ 0 };
	int monsters_summoned{ 0 };
	int spells_activated{ 0 };
	int traps_activated{ 0 };
	int monsters_destroyed{ 0 };
	int cards_drawn{ 0 };
	std::string saved_replay_path;
};

class CampaignMode {
public:
	static bool InitFromCli(const args_t& args);
	static bool IsActive();
	static bool IsReplayOnly();
	static const CampaignLaunchConfig& Config();
	static CampaignTelemetry& Telemetry();
	static const std::string& GetLanguage();
	static bool StartCampaignDuel();
	static void LaunchCampaignBot();
	static void RecordDuelStart();
	static void RecordGameWin(int local_winner, int player_lp, int bot_lp, int turn_count);
	static void RecordDamage(int local_player, int amount);
	static void RecordSummon(int local_player);
	static void RecordCardActivate(int local_player, uint32_t card_type);
	static void RecordDraw(int local_player, int count);
	static void RecordDestroy(int local_player, uint32_t card_type);
	static void WriteResult(const std::string& reason);
	static void FlushOnExit();
	static uint8_t GetCardTier(uint32_t code); // 0=C, 1=B, 2=A, 3=S, 4=SS, 5=SSS
	static bool IsJourneyMode();
	// Journey Robber mods: gold reported by the duel's script (Game::MessageHandler), written as gold_earned
	static void AddJourneyGold(int amount);
	// Journey growth reported by the scripts ("<code> <card> <slot> <atk> <def>"), written as grow
	static void AddJourneyGrow(const char* text);
};

}

#endif // CAMPAIGN_MODE_H
