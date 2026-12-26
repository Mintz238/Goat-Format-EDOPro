// Classic Goat Pro for Windows: the Windows counterpart of android/.../GoatLobbyActivity.java.
//
// It shows the SAME lobby (app/dist) in WebView2 and runs the SAME duel engine (built from
// android/deps/edopro), the SAME WindBot (engine/windbot/net8/WindBotAndroid.csproj) and the SAME
// data (goat_data.zip, packed by tools/prepare_android_assets.py). Everything that decides how a duel
// looks lives in shared code (app/src/utils/duelLaunch.ts, the engine, the bot, the data): this file
// only provides the platform primitives, like the Java activity does on Android.
//
// Folder layout next to this exe (tools/build_windows.py):
//   app/lobby/            the lobby build (app/dist)
//   app/goat_data.zip     the APK's data archive, extracted to %LOCALAPPDATA%\ClassicGoatPro\GoatPro
//   app/GoatDuel.exe      the duel engine
//   app/windbot/          WindBotAndroid.exe (+ trimmed .NET runtime)
//   app/build_id.txt      changes with every build: re-extracts goat_data.zip (like apk_version_code.txt)

#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <winsock2.h>
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <winhttp.h>
#include <bcrypt.h>
#include <wrl.h>
#include <WebView2.h>
#include <WebView2EnvironmentOptions.h>
#include <sqlite3.h>
#include <nlohmann/json.hpp>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <ctime>
#include <filesystem>
#include <fstream>
#include <functional>
#include <map>
#include <mutex>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

#ifndef GOAT_VERSION_NAME
#define GOAT_VERSION_NAME "0.0.0"
#endif
#ifndef GOAT_VERSION_CODE
#define GOAT_VERSION_CODE 1
#endif
#ifndef GOAT_CONTENT_VERSION
#define GOAT_CONTENT_VERSION 1
#endif
#ifndef GOAT_CHANNEL
#define GOAT_CHANNEL "main"
#endif
/** Branch and build number: what was made for another build has to be made again (GoatUpdater.BUILD_KEY). */
static const std::string kBuildKey = std::string(GOAT_CHANNEL) + "-" + std::to_string(GOAT_VERSION_CODE);
#ifndef GOAT_REPO
#define GOAT_REPO "Mintz238/Goat-Format-EDOPro"
#endif

namespace fs = std::filesystem;
using json = nlohmann::json;
using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;

static constexpr UINT WM_APP_RUN = WM_APP + 1;
// the duel engine inside this window, both ways: gframe/utils_gui.cpp has the same numbers
static constexpr UINT HOST_DUEL_SHOWN = WM_APP + 10;  // wParam: the duel's window
static constexpr UINT HOST_FULLSCREEN = WM_APP + 11;  // the other way round
static constexpr UINT HOST_DUEL_LEAVES = WM_APP + 12;
static constexpr UINT HOST_ASK_ITSELF = WM_APP + 13;  // the duel cannot ask before it is left
static constexpr UINT DUEL_ASK_TO_LEAVE = WM_APP + 20;
static constexpr UINT DUEL_CLOSE = WM_APP + 21;
static constexpr UINT DUEL_FULLSCREEN = WM_APP + 22;  // wParam: what this window is now
static constexpr wchar_t kWindowClass[] = L"ClassicGoatProLobby";
static constexpr wchar_t kLobbyHost[] = L"lobby.goat";
static const std::string kReleasesPage = std::string("https://github.com/") + GOAT_REPO + "/releases";

static HWND g_hwnd = nullptr;
static ComPtr<ICoreWebView2Environment> g_env;
static ComPtr<ICoreWebView2Controller> g_controller;
static ComPtr<ICoreWebView2> g_webview;
static fs::path g_appDir, g_resDir, g_dataRoot, g_goatDir, g_savesDir, g_replaysDir;
static bool g_debug = false;
static bool g_fullscreen = false;
static WINDOWPLACEMENT g_normalPlacement{ sizeof(WINDOWPLACEMENT) };
static bool g_assetsReady = false;
static std::wstring g_lobbyFolder;
static HANDLE g_job = nullptr;
static std::atomic<bool> g_updateCancelled{ false };
static std::atomic<bool> g_updateRunning{ false };
static std::atomic<bool> g_duelRunning{ false };
static std::atomic<HWND> g_duelWnd{ nullptr };  // the duel's window, a child of g_hwnd
static std::atomic<ULONGLONG> g_duelStartedAt{ 0 };

// ---------------------------------------------------------------- strings, files

static std::wstring W(const std::string& s) {
	if(s.empty())
		return {};
	int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0);
	std::wstring out(n, L'\0');
	MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), out.data(), n);
	return out;
}

static std::string U8(const std::wstring& s) {
	if(s.empty())
		return {};
	int n = WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0, nullptr, nullptr);
	std::string out(n, '\0');
	WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), out.data(), n, nullptr, nullptr);
	return out;
}

static fs::path P(const std::string& utf8) { return fs::path(W(utf8)); }
/** '/' separated UTF-8, the form the lobby and duel_launch.json use (like File.getAbsolutePath on android) */
static std::string S(const fs::path& p) { return U8(p.generic_wstring()); }

static bool ReadFileBytes(const fs::path& p, std::string& out) {
	std::ifstream f(p, std::ios::binary);
	if(!f)
		return false;
	std::ostringstream ss;
	ss << f.rdbuf();
	out = ss.str();
	return true;
}

static std::string ReadFileUtf8(const fs::path& p) {
	std::string s;
	ReadFileBytes(p, s);
	return s;
}

static bool WriteFileUtf8(const fs::path& p, const std::string& content) {
	std::error_code ec;
	if(p.has_parent_path())
		fs::create_directories(p.parent_path(), ec);
	std::ofstream f(p, std::ios::binary | std::ios::trunc);
	if(!f)
		return false;
	f.write(content.data(), (std::streamsize)content.size());
	f.close();  // a full disk shows here at the latest
	return (bool)f;
}

static std::string Trim(std::string s) {
	auto ws = [](unsigned char c) { return std::isspace(c) != 0; };
	while(!s.empty() && ws(s.back()))
		s.pop_back();
	size_t i = 0;
	while(i < s.size() && ws(s[i]))
		++i;
	return s.substr(i);
}

static std::string Lower(std::string s) {
	std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) { return (char)std::tolower(c); });
	return s;
}

static void DeleteRecursive(const fs::path& p) {
	std::error_code ec;
	fs::remove_all(p, ec);
}

/** Paths the page may touch: only inside the app data folder (android: files/GoatPro). */
static bool UnderGoatDir(const fs::path& p) {
	std::error_code ec;
	auto c = Lower(S(fs::weakly_canonical(p, ec)));
	auto g = Lower(S(fs::weakly_canonical(g_goatDir, ec)));
	if(c.size() < g.size() || c.compare(0, g.size(), g) != 0)
		return false;
	return c.size() == g.size() || c[g.size()] == '/';
}

static std::string QuoteArg(const std::string& arg) {
	std::string out = "\"";
	size_t slashes = 0;
	for(char c : arg) {
		if(c == '\\') {
			++slashes;
			continue;
		}
		if(c == '"')
			out.append(slashes * 2 + 1, '\\');
		else
			out.append(slashes, '\\');
		slashes = 0;
		out.push_back(c);
	}
	out.append(slashes * 2, '\\');
	out.push_back('"');
	return out;
}

/** android.net.Uri.encode: everything but unreserved characters is %-encoded (UTF-8). */
static std::string UriEncode(const std::string& s) {
	static const char* hex = "0123456789ABCDEF";
	std::string out;
	for(unsigned char c : s) {
		if(std::isalnum(c) || std::strchr("_-!.~'()*", c))
			out.push_back((char)c);
		else {
			out.push_back('%');
			out.push_back(hex[c >> 4]);
			out.push_back(hex[c & 15]);
		}
	}
	return out;
}

static std::string UriDecode(const std::string& s) {
	std::string out;
	for(size_t i = 0; i < s.size(); ++i) {
		if(s[i] == '%' && i + 2 < s.size() && std::isxdigit((unsigned char)s[i + 1]) && std::isxdigit((unsigned char)s[i + 2])) {
			out.push_back((char)std::stoi(s.substr(i + 1, 2), nullptr, 16));
			i += 2;
		} else if(s[i] == '+') {
			out.push_back(' ');
		} else {
			out.push_back(s[i]);
		}
	}
	return out;
}

static int64_t NowMs() {
	return std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count();
}

static int64_t FileTimeMs(const fs::path& p) {
	WIN32_FILE_ATTRIBUTE_DATA d;
	if(!GetFileAttributesExW(p.c_str(), GetFileExInfoStandard, &d))
		return 0;
	ULARGE_INTEGER t;
	t.LowPart = d.ftLastWriteTime.dwLowDateTime;
	t.HighPart = d.ftLastWriteTime.dwHighDateTime;
	return (int64_t)(t.QuadPart / 10000ULL) - 11644473600000LL;
}

// ---------------------------------------------------------------- UI thread, messages to the page

static void RunOnUi(std::function<void()> fn) {
	PostMessageW(g_hwnd, WM_APP_RUN, 0, (LPARAM) new std::function<void()>(std::move(fn)));
}

static void PostJson(const std::string& text) {
	RunOnUi([text] {
		if(g_webview)
			g_webview->PostWebMessageAsJson(W(text).c_str());
	});
}

/** Messages of Windows come in the code page of the PC: json's own dump() would throw there, in the middle of an error. */
static std::string Dump(const json& j) { return j.dump(-1, ' ', false, json::error_handler_t::replace); }

/** reply to request id with a JSON value (already serialized) */
static void Reply(int64_t id, const std::string& valueJson) {
	PostJson("{\"id\":" + std::to_string(id) + ",\"r\":" + valueJson + "}");
}

static void ReplyError(int64_t id, const std::string& msg) {
	PostJson("{\"id\":" + std::to_string(id) + ",\"e\":" + Dump(msg) + "}");
}

static void Emit(const std::string& ev, const std::string& dataJson) {
	PostJson("{\"ev\":" + json(ev).dump() + ",\"d\":" + dataJson + "}");
}

// ---------------------------------------------------------------- update branches (GoatUpdater.switchSaves)

/** Letters, digits, - and _ only: the name becomes part of a path and of a web address. */
static std::string SafeChannel(const std::string& channel) {
	std::string clean;
	for(char c : channel)
		if(std::isalnum((unsigned char)c) || c == '-' || c == '_')
			clean.push_back(c);
	return clean.empty() ? "main" : clean;
}

static void MoveSaves(const std::string& from, const std::string& to) {
	const fs::path saves = g_goatDir / L"saves", aside = g_goatDir / P("saves_" + from), own = g_goatDir / P("saves_" + to);
	if(fs::exists(saves) && !fs::exists(aside))
		fs::rename(saves, aside);
	if(!fs::exists(saves) && fs::exists(own))
		fs::rename(own, saves);
}

/** Every update branch has a save of its own. The game always uses saves/; when this build belongs to another branch
 *  than the present saves, they are put aside as saves_(branch) and this branch's own come back (or a new, empty
 *  folder). Only renames; save_channel.txt says "from>to" meanwhile, so a crash in between is picked up here. */
static void SwitchSaves() {
	const fs::path marker = g_goatDir / L"save_channel.txt";
	std::string owner = Trim(ReadFileUtf8(marker));
	if(owner == GOAT_CHANNEL)
		return;
	if(auto cut = owner.find('>'); cut != std::string::npos) { // a switch that did not finish
		const auto to = SafeChannel(owner.substr(cut + 1));
		MoveSaves(SafeChannel(owner.substr(0, cut)), to);
		owner = to;
	}
	owner = SafeChannel(owner); // no marker: saves from before there were branches
	if(owner != GOAT_CHANNEL) {
		const fs::path aside = g_goatDir / P("saves_" + owner);
		if(fs::exists(aside))
			fs::rename(aside, g_goatDir / P("saves_" + owner + "_old" + std::to_string(NowMs())));
		if(!WriteFileUtf8(marker, owner + ">" + GOAT_CHANNEL + "\n"))
			throw std::runtime_error("cannot write save_channel.txt");
		MoveSaves(owner, GOAT_CHANNEL);
	}
	WriteFileUtf8(marker, std::string(GOAT_CHANNEL) + "\n");
}

/** Branches that were merged into main (channels.json "joined"): their players go on in main with their profiles. */
static const char* const kJoinedChannels[] = { "AI_modify" };
/** Three slots of main, and room for the three of a joined branch. */
static constexpr int kMaxSlots = 6;

static fs::path ProfileFile(const fs::path& dir, int slot) {
	return dir / P("profile_" + std::to_string(slot) + ".json");
}

/** Moves the profiles in saves_(from) to free slots of saves/, never over one that is there. Only renames, the profile
 *  itself last: after a crash the next start goes on where this one stopped. The lobby corrects the slot number inside. */
static void JoinSaves(const std::string& from) {
	const fs::path src = g_goatDir / P("saves_" + from), dst = g_goatDir / L"saves";
	if(!fs::exists(src))
		return;
	fs::create_directories(dst);
	bool left = false;
	for(int s = 1; s <= kMaxSlots; ++s) {
		if(!fs::exists(ProfileFile(src, s)))
			continue;
		int to = fs::exists(ProfileFile(dst, s)) ? 0 : s;
		for(int t = 1; !to && t <= kMaxSlots; ++t)
			if(!fs::exists(ProfileFile(dst, t)))
				to = t;
		if(!to) {
			left = true;
			continue;
		}
		for(const char* kind : { "journey_pending_slot", "journey_result_slot" }) { // a Journey duel that was not booked yet
			const fs::path file = src / P(kind + std::to_string(s) + ".json");
			if(fs::exists(file))
				fs::rename(file, dst / P(kind + std::to_string(to) + ".json"));
		}
		fs::rename(ProfileFile(src, s), ProfileFile(dst, to));
	}
	std::vector<fs::path> replays;
	if(fs::exists(src / L"replays"))
		for(auto& e : fs::directory_iterator(src / L"replays"))
			replays.push_back(e.path());
	fs::create_directories(dst / L"replays");
	for(auto& f : replays) {
		fs::path to = dst / L"replays" / f.filename();
		if(fs::exists(to))
			to = dst / L"replays" / (P(from + "_").wstring() + f.filename().wstring());
		if(!fs::exists(to))
			fs::rename(f, to);
	}
	if(left)
		return; // no free slot: they stay here until there is one
	fs::path done = g_goatDir / P("saves_" + from + "_joined");
	if(fs::exists(done))
		done = g_goatDir / P("saves_" + from + "_joined" + std::to_string(NowMs()));
	fs::rename(src, done);
}

// ---------------------------------------------------------------- version / install info (GoatUpdater.getInstalledInfo)

static json InstalledInfo() {
	int localContentVer = GOAT_CONTENT_VERSION;
	try {
		auto cv = Trim(ReadFileUtf8(g_goatDir / L"content_version.txt"));
		if(!cv.empty()) {
			int parsed = std::stoi(cv);
			if(parsed > localContentVer)
				localContentVer = parsed;
		}
	} catch(...) {
	}
	std::string displayVer = GOAT_VERSION_NAME;
	if(localContentVer > GOAT_CONTENT_VERSION) {
		auto n = Trim(ReadFileUtf8(g_goatDir / L"content_version_name.txt"));
		if(!n.empty())
			displayVer = n;
	}
	return json{
		{ "platform", "windows" },
		{ "repo", GOAT_REPO },
		{ "releasesUrl", kReleasesPage },
		{ "channel", GOAT_CHANNEL },
		{ "appVersionCode", GOAT_VERSION_CODE },
		{ "appVersionName", GOAT_VERSION_NAME },
		{ "contentVersion", localContentVer },
		{ "displayVersion", displayVer },
		{ "canInstallPackages", true },
	};
}

// ---------------------------------------------------------------- system.conf (GoatLobbyActivity.syncDisplayScaleConfig)

static std::string Base64(const uint8_t* data, size_t len) {
	static const char* tbl = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	std::string out;
	for(size_t i = 0; i < len; i += 3) {
		uint32_t v = data[i] << 16;
		if(i + 1 < len)
			v |= data[i + 1] << 8;
		if(i + 2 < len)
			v |= data[i + 2];
		out.push_back(tbl[(v >> 18) & 63]);
		out.push_back(tbl[(v >> 12) & 63]);
		out.push_back(i + 1 < len ? tbl[(v >> 6) & 63] : '=');
		out.push_back(i + 2 < len ? tbl[v & 63] : '=');
	}
	return out;
}

static void UpsertSystemConf(const fs::path& confFile, const std::vector<std::pair<std::string, std::string>>& keys) {
	std::vector<std::string> lines;
	{
		std::string raw = ReadFileUtf8(confFile);
		raw.erase(std::remove(raw.begin(), raw.end(), '\r'), raw.end());
		std::string line;
		std::istringstream ss(raw);
		while(std::getline(ss, line))
			lines.push_back(line);
	}
	for(const auto& [key, value] : keys) {
		bool found = false;
		for(auto& l : lines) {
			auto t = Trim(l);
			if(t.rfind(key, 0) == 0 && (t.size() == key.size() || t[key.size()] == ' ' || t[key.size()] == '=')) {
				l = key + " = " + value;
				found = true;
			}
		}
		if(!found)
			lines.push_back(key + " = " + value);
	}
	std::string out;
	for(auto& l : lines)
		out += l + "\n";
	WriteFileUtf8(confFile, out);
}

/**
 * Same dpi formula as android (GoatLobbyActivity.syncDisplayScaleConfig and the EDOPRO_ANDROID block in
 * Game::Initialize), applied to the lobby window: the duel opens where the lobby was, at the same size
 * (windowStruct) and in fullscreen when the lobby is, so it looks like the APK on a screen of that size.
 */
static void SyncDisplayScaleConfig() {
	RECT rc{};
	GetClientRect(g_hwnd, &rc);
	int w = std::max<int>(rc.right - rc.left, 640), h = std::max<int>(rc.bottom - rc.top, 400);
	int longSide = std::max(w, h), shortSide = std::min(w, h);
	float wRatio = longSide / 1024.0f, hRatio = shortSide / 640.0f;
	float idealScale = std::min(hRatio * 1.22f, wRatio * 1.04f);
	idealScale = std::max(0.90f, std::min(3.20f, idealScale));
	char dpi[32];
	snprintf(dpi, sizeof(dpi), "%.6f", idealScale);
	WINDOWPLACEMENT wp{ sizeof(wp) };
	if(g_fullscreen)
		wp = g_normalPlacement;
	else
		GetWindowPlacement(g_hwnd, &wp);
	if(wp.showCmd != SW_SHOWMAXIMIZED)
		wp.showCmd = SW_SHOWNORMAL;
	wp.flags = 0;
	std::vector<std::pair<std::string, std::string>> keys = {
		{ "dpi_scale", dpi },
		{ "textfont", "fonts/text_vi.ttf 16" },
		{ "windowStruct", Base64(reinterpret_cast<const uint8_t*>(&wp), sizeof(wp)) },
		{ "fullscreen", g_fullscreen ? "1" : "0" },
	};
	UpsertSystemConf(g_goatDir / L"config" / L"system.conf", keys);
}

// ---------------------------------------------------------------- processes

static bool StartProcess(const fs::path& exe, const std::string& args, const fs::path& cwd, PROCESS_INFORMATION& pi, DWORD flags = 0, bool hidden = false) {
	std::wstring cmd = W(QuoteArg(U8(exe.wstring())) + (args.empty() ? "" : " " + args));
	STARTUPINFOW si{ sizeof(si) };
	if(hidden) {
		si.dwFlags = STARTF_USESHOWWINDOW;
		si.wShowWindow = SW_HIDE;
	}
	if(!CreateProcessW(exe.c_str(), cmd.data(), nullptr, nullptr, FALSE, flags | CREATE_SUSPENDED, nullptr,
					   cwd.empty() ? nullptr : cwd.c_str(), &si, &pi))
		return false;
	if(g_job)
		AssignProcessToJobObject(g_job, pi.hProcess);
	ResumeThread(pi.hThread);
	CloseHandle(pi.hThread);
	pi.hThread = nullptr;
	return true;
}

/** Zip extraction with Windows' own bsdtar (Windows 10 1803+). It reads its arguments in the PC's code page, so a folder
 *  like C:\\Users\\Nguyễn cannot be named there: the zip comes in through stdin and the target is the working folder. */
static bool ExtractZip(const fs::path& zip, const fs::path& dest) {
	std::error_code ec;
	fs::create_directories(dest, ec);
	wchar_t sys[MAX_PATH];
	GetSystemDirectoryW(sys, MAX_PATH);
	const fs::path tar = fs::path(sys) / L"tar.exe";
	SECURITY_ATTRIBUTES inherit{ sizeof(inherit), nullptr, TRUE };
	HANDLE in = CreateFileW(zip.c_str(), GENERIC_READ, FILE_SHARE_READ, &inherit, OPEN_EXISTING, FILE_FLAG_SEQUENTIAL_SCAN, nullptr);
	if(in == INVALID_HANDLE_VALUE)
		return false;
	HANDLE nul = CreateFileW(L"NUL", GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &inherit, OPEN_EXISTING, 0, nullptr);
	std::wstring cmd = L"\"" + tar.wstring() + L"\" -xf -";
	STARTUPINFOW si{ sizeof(si) };
	si.dwFlags = STARTF_USESTDHANDLES;
	si.hStdInput = in;
	si.hStdOutput = si.hStdError = nul;
	PROCESS_INFORMATION pi{};
	DWORD code = 1;
	if(CreateProcessW(tar.c_str(), cmd.data(), nullptr, nullptr, TRUE, CREATE_NO_WINDOW, nullptr, dest.c_str(), &si, &pi)) {
		if(g_job)
			AssignProcessToJobObject(g_job, pi.hProcess);
		WaitForSingleObject(pi.hProcess, INFINITE);
		GetExitCodeProcess(pi.hProcess, &code);
		CloseHandle(pi.hThread);
		CloseHandle(pi.hProcess);
	}
	CloseHandle(in);
	CloseHandle(nul);
	return code == 0;
}

static int FindFreePort(int preferred) {
	auto tryPort = [](int port) -> int {
		SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
		if(s == INVALID_SOCKET)
			return -1;
		sockaddr_in a{};
		a.sin_family = AF_INET;
		a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
		a.sin_port = htons((u_short)port);
		int r = bind(s, (sockaddr*)&a, sizeof(a));
		int len = sizeof(a);
		if(r == 0)
			getsockname(s, (sockaddr*)&a, &len);
		closesocket(s);
		return r == 0 ? ntohs(a.sin_port) : -1;
	};
	int p = tryPort(preferred);
	if(p > 0)
		return p;
	p = tryPort(0);
	return p > 0 ? p : 17911;
}

struct EnumData {
	DWORD pid;
	bool found;
};

/** The engine's own window (not one of its error messages) stands on the desktop. */
static bool HasOwnDuelWindow(DWORD pid) {
	EnumData d{ pid, false };
	EnumWindows([](HWND h, LPARAM lp) -> BOOL {
		auto* d = reinterpret_cast<EnumData*>(lp);
		DWORD wpid = 0;
		GetWindowThreadProcessId(h, &wpid);
		wchar_t name[16]{};
		if(wpid == d->pid && IsWindowVisible(h) && GetClassNameW(h, name, 16) && wcscmp(name, L"edopro") == 0) {
			d->found = true;
			return FALSE;
		}
		return TRUE;
	}, reinterpret_cast<LPARAM>(&d));
	return d.found;
}

/** The page rests (no drawing, no music) while the duel covers it, like the activity on android. */
static void ShowPage(bool on) {
	if(g_controller)
		g_controller->put_IsVisible(on);
}

/**
 * Runs the duel engine like EpNativeActivity does on android. Its window becomes a child of this one and covers the
 * page (GOAT_HOST_WND, gframe/utils_gui.cpp), so the player has one window all the time. Should that fail, the duel
 * has a window of its own and the lobby hides until it closes.
 */
static bool RunDuelEngine(const std::string& args) {
	fs::path exe = g_resDir / L"GoatDuel.exe";
	fs::path bot = g_resDir / L"windbot" / L"WindBotAndroid.exe";
	SetEnvironmentVariableW(L"GOAT_WINDBOT_EXE", bot.c_str());
	SetEnvironmentVariableW(L"GOAT_HOST_WND", std::to_wstring(reinterpret_cast<uintptr_t>(g_hwnd)).c_str());
	g_duelStartedAt = GetTickCount64();
	RunOnUi([] { LockSetForegroundWindow(LSFW_LOCK); });  // the engine asks for the front while its window is still hidden
	PROCESS_INFORMATION pi{};
	if(!StartProcess(exe, args, g_goatDir, pi, 0, true)) {
		std::string err = "Cannot start " + U8(exe.wstring()) + " (error " + std::to_string(GetLastError()) + ")";
		RunOnUi([err] {
			LockSetForegroundWindow(LSFW_UNLOCK);
			MessageBoxW(g_hwnd, W(err).c_str(), L"Classic Goat Pro", MB_ICONERROR);
		});
		return false;
	}
	for(int i = 0; i < 300 && !g_duelWnd; ++i) {
		if(WaitForSingleObject(pi.hProcess, 50) == WAIT_OBJECT_0)
			break;
		if(HasOwnDuelWindow(pi.dwProcessId)) {
			RunOnUi([] {
				LockSetForegroundWindow(LSFW_UNLOCK);
				ShowWindow(g_hwnd, SW_HIDE);
			});
			break;
		}
	}
	WaitForSingleObject(pi.hProcess, INFINITE);
	DWORD code = 0;
	GetExitCodeProcess(pi.hProcess, &code);
	CloseHandle(pi.hProcess);
	if(code) {  // it did not end by itself: a trace for the lobby's log export
		SYSTEMTIME st;
		GetLocalTime(&st);
		char line[96];
		snprintf(line, sizeof(line), "[%04d-%02d-%02d %02d:%02d:%02d] The duel engine ended with code 0x%08lx\n", st.wYear, st.wMonth, st.wDay,
				 st.wHour, st.wMinute, st.wSecond, code);
		std::ofstream(g_goatDir / L"error.log", std::ios::app | std::ios::binary) << line;
	}
	RunOnUi([] {
		g_duelWnd = nullptr;
		LockSetForegroundWindow(LSFW_UNLOCK);
		ShowPage(true);
		if(!IsWindowVisible(g_hwnd)) {
			ShowWindow(g_hwnd, SW_SHOW);
			SetForegroundWindow(g_hwnd);
		}
		if(g_controller && GetForegroundWindow() == g_hwnd)
			g_controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
	});
	return true;
}

// ---------------------------------------------------------------- SQLite (DuelHost.cdb in app/src/utils/duelLaunch.ts)

static void BindArgs(sqlite3_stmt* st, const json& args) {
	if(!args.is_array())
		return;
	int i = 1;
	for(const auto& a : args) {
		if(a.is_number_integer())
			sqlite3_bind_int64(st, i, a.get<int64_t>());
		else if(a.is_number()) {
			double d = a.get<double>();
			if(std::floor(d) == d && std::fabs(d) < 9.0e15)
				sqlite3_bind_int64(st, i, (int64_t)d);
			else
				sqlite3_bind_double(st, i, d);
		} else if(a.is_string()) {
			auto s = a.get<std::string>();
			sqlite3_bind_text(st, i, s.data(), (int)s.size(), SQLITE_TRANSIENT);
		} else if(a.is_boolean())
			sqlite3_bind_int(st, i, a.get<bool>() ? 1 : 0);
		else
			sqlite3_bind_null(st, i);
		++i;
	}
}

static void ExecSql(sqlite3* db, const std::string& sql) {
	char* err = nullptr;
	if(sqlite3_exec(db, sql.c_str(), nullptr, nullptr, &err) != SQLITE_OK) {
		std::string m = err ? err : "sqlite error";
		sqlite3_free(err);
		throw std::runtime_error(m);
	}
}

static json RunStep(sqlite3* db, const json& step) {
	std::string sql = step.value("sql", "");
	sqlite3_stmt* st = nullptr;
	if(sqlite3_prepare_v2(db, sql.c_str(), -1, &st, nullptr) != SQLITE_OK)
		throw std::runtime_error(std::string(sqlite3_errmsg(db)) + " in: " + sql);
	BindArgs(st, step.contains("args") ? step["args"] : json::array());
	json rows = json::array();
	int rc;
	while((rc = sqlite3_step(st)) == SQLITE_ROW) {
		json row = json::array();
		for(int c = 0; c < sqlite3_column_count(st); ++c) {
			switch(sqlite3_column_type(st, c)) {
			case SQLITE_INTEGER: row.push_back(sqlite3_column_int64(st, c)); break;
			case SQLITE_FLOAT: row.push_back(sqlite3_column_double(st, c)); break;
			case SQLITE_TEXT: row.push_back(std::string(reinterpret_cast<const char*>(sqlite3_column_text(st, c)), sqlite3_column_bytes(st, c))); break;
			default: row.push_back(nullptr); break;
			}
		}
		rows.push_back(std::move(row));
	}
	std::string err = rc == SQLITE_DONE ? "" : sqlite3_errmsg(db);
	sqlite3_finalize(st);
	if(!err.empty())
		throw std::runtime_error(err + " in: " + sql);
	if(step.value("query", false) && step.contains("expectRow") && step["expectRow"].is_string() && rows.empty())
		throw std::runtime_error(step["expectRow"].get<std::string>());
	return rows;
}

static std::string CdbRun(const json& spec) {
	fs::path dbPath = P(spec.value("db", ""));
	bool readOnly = spec.value("readOnly", false);
	if(!UnderGoatDir(dbPath))
		return json{ { "ok", false }, { "error", "path outside the app folder" } }.dump();
	sqlite3* db = nullptr;
	json results = json::array();
	try {
		if(!readOnly) {
			std::error_code ec;
			fs::create_directories(dbPath.parent_path(), ec);
		}
		int flags = readOnly ? SQLITE_OPEN_READONLY : (SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE);
		if(sqlite3_open_v2(U8(dbPath.wstring()).c_str(), &db, flags, nullptr) != SQLITE_OK)
			throw std::runtime_error(std::string("cannot open ") + U8(dbPath.wstring()) + ": " + (db ? sqlite3_errmsg(db) : ""));
		std::vector<std::string> attached;
		for(const auto& a : spec.value("attach", json::array())) {
			std::string alias = a.at(0).get<std::string>();
			fs::path path = P(a.at(1).get<std::string>());
			if(alias.empty() || !std::all_of(alias.begin(), alias.end(), [](unsigned char c) { return std::isalnum(c) || c == '_'; }))
				throw std::runtime_error("bad alias " + alias);
			if(!UnderGoatDir(path))
				throw std::runtime_error("path outside the app folder");
			RunStep(db, json{ { "sql", "ATTACH DATABASE ? AS " + alias }, { "args", json::array({ U8(path.wstring()) }) } });
			attached.push_back(alias);
		}
		for(const auto& step : spec.value("pre", json::array())) {
			auto rows = RunStep(db, step);
			if(step.value("query", false))
				results.push_back(std::move(rows));
		}
		auto txn = spec.value("txn", json::array());
		if(!txn.empty()) {
			ExecSql(db, "BEGIN");
			try {
				for(const auto& step : txn) {
					auto rows = RunStep(db, step);
					if(step.value("query", false))
						results.push_back(std::move(rows));
				}
				ExecSql(db, "COMMIT");
			} catch(...) {
				sqlite3_exec(db, "ROLLBACK", nullptr, nullptr, nullptr);
				throw;
			}
		}
		for(const auto& alias : attached)
			ExecSql(db, "DETACH DATABASE " + alias);
		sqlite3_close(db);
		db = nullptr;
		if(!readOnly) {
			std::error_code ec;
			fs::remove(fs::path(dbPath.wstring() + L"-journal"), ec);
		}
		return json{ { "ok", true }, { "results", results } }.dump();
	} catch(const std::exception& e) {
		const std::string what = e.what();
		if(what.find("malformed") != std::string::npos || what.find("not a database") != std::string::npos) { // the next start unpacks the data again
			std::error_code ec;
			fs::remove(g_goatDir / L"apk_version_code.txt", ec);
		}
		if(db)
			sqlite3_close(db);
		return Dump(json{ { "ok", false }, { "error", e.what() } });
	}
}

// ---------------------------------------------------------------- HTTP + SHA-256 (GoatUpdater)

struct Url {
	std::wstring host, path;
	INTERNET_PORT port;
	bool https;
};

static bool ParseUrl(const std::string& url, Url& out) {
	URL_COMPONENTS uc{ sizeof(uc) };
	wchar_t host[512], path[4096];
	uc.lpszHostName = host;
	uc.dwHostNameLength = 512;
	uc.lpszUrlPath = path;
	uc.dwUrlPathLength = 4096;
	wchar_t extra[4096];
	uc.lpszExtraInfo = extra;
	uc.dwExtraInfoLength = 4096;
	auto wurl = W(url);
	if(!WinHttpCrackUrl(wurl.c_str(), 0, 0, &uc))
		return false;
	out.host.assign(host, uc.dwHostNameLength);
	out.path.assign(path, uc.dwUrlPathLength);
	out.path.append(extra, uc.dwExtraInfoLength);
	out.port = uc.nPort;
	out.https = uc.nScheme == INTERNET_SCHEME_HTTPS;
	return true;
}

/** GET with redirects; onData returns false to stop. Returns the HTTP status (0 on network error). */
static int HttpGet(const std::string& url, bool githubApi, const std::function<void(uint64_t total)>& onHeaders,
				   const std::function<bool(const char*, size_t)>& onData, std::string* error = nullptr) {
	Url u;
	if(!ParseUrl(url, u)) {
		if(error)
			*error = "bad URL " + url;
		return 0;
	}
	HINTERNET ses = WinHttpOpen(L"ClassicGoatPro-Windows", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
	if(!ses)
		ses = WinHttpOpen(L"ClassicGoatPro-Windows", WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
	if(!ses)
		return 0;
	WinHttpSetTimeouts(ses, 20000, 20000, 30000, 60000);
	HINTERNET con = WinHttpConnect(ses, u.host.c_str(), u.port, 0);
	HINTERNET req = con ? WinHttpOpenRequest(con, L"GET", u.path.c_str(), nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES,
											 u.https ? WINHTTP_FLAG_SECURE : 0)
						: nullptr;
	int status = 0;
	if(req) {
		std::wstring headers = L"Cache-Control: no-cache\r\n";
		if(githubApi)
			headers += L"Accept: application/vnd.github+json\r\n";
		if(WinHttpSendRequest(req, headers.c_str(), (DWORD)-1, WINHTTP_NO_REQUEST_DATA, 0, 0, 0) && WinHttpReceiveResponse(req, nullptr)) {
			DWORD code = 0, sz = sizeof(code);
			WinHttpQueryHeaders(req, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_HEADER_NAME_BY_INDEX, &code, &sz, WINHTTP_NO_HEADER_INDEX);
			status = (int)code;
			if(status >= 200 && status < 300) {
				uint64_t total = 0;
				wchar_t len[64];
				DWORD lsz = sizeof(len);
				if(WinHttpQueryHeaders(req, WINHTTP_QUERY_CONTENT_LENGTH, WINHTTP_HEADER_NAME_BY_INDEX, len, &lsz, WINHTTP_NO_HEADER_INDEX))
					total = _wcstoui64(len, nullptr, 10);
				if(onHeaders)
					onHeaders(total);
				std::vector<char> buf(65536);
				DWORD got = 0;
				while(WinHttpReadData(req, buf.data(), (DWORD)buf.size(), &got) && got > 0) {
					if(!onData(buf.data(), got)) {
						status = -1;
						break;
					}
				}
			}
		} else if(error) {
			*error = "network error " + std::to_string(GetLastError());
		}
	}
	if(req)
		WinHttpCloseHandle(req);
	if(con)
		WinHttpCloseHandle(con);
	WinHttpCloseHandle(ses);
	return status;
}

static std::string FetchText(const std::string& url, bool githubApi) {
	std::string out, err;
	int code = HttpGet(url, githubApi, nullptr, [&](const char* d, size_t n) { out.append(d, n); return true; }, &err);
	if(code < 200 || code >= 300)
		throw std::runtime_error(err.empty() ? "HTTP " + std::to_string(code) : err);
	return out;
}

struct Sha256 {
	BCRYPT_ALG_HANDLE alg = nullptr;
	BCRYPT_HASH_HANDLE hash = nullptr;
	Sha256() {
		BCryptOpenAlgorithmProvider(&alg, BCRYPT_SHA256_ALGORITHM, nullptr, 0);
		BCryptCreateHash(alg, &hash, nullptr, 0, nullptr, 0, 0);
	}
	~Sha256() {
		if(hash)
			BCryptDestroyHash(hash);
		if(alg)
			BCryptCloseAlgorithmProvider(alg, 0);
	}
	void update(const char* d, size_t n) { BCryptHashData(hash, (PUCHAR)d, (ULONG)n, 0); }
	std::string hex() {
		uint8_t out[32];
		BCryptFinishHash(hash, out, 32, 0);
		static const char* h = "0123456789abcdef";
		std::string s;
		for(uint8_t b : out) {
			s.push_back(h[b >> 4]);
			s.push_back(h[b & 15]);
		}
		return s;
	}
};

// ---------------------------------------------------------------- updates (GoatUpdater.checkForUpdate / startUpdate)

/** The main branch is the newest full release; the others publish pre-releases and keep one fixed tag for the manifest. */
static json FetchRemoteManifest(const std::string& channel) {
	const std::string releases = std::string("https://github.com/") + GOAT_REPO + "/releases/";
	if(channel != "main")
		return json::parse(FetchText(releases + "download/channel-" + channel + "/update_manifest.json", false));
	try {
		return json::parse(FetchText(releases + "latest/download/update_manifest.json", false));
	} catch(...) {
	}
	auto rel = json::parse(FetchText(std::string("https://api.github.com/repos/") + GOAT_REPO + "/releases/latest", true));
	std::string manifestUrl;
	json winAsset;
	for(const auto& a : rel.value("assets", json::array())) {
		std::string name = a.value("name", ""), dl = a.value("browser_download_url", "");
		if(Lower(name) == "update_manifest.json" && !dl.empty())
			manifestUrl = dl;
		auto lname = Lower(name);
		if(lname.find("windows") != std::string::npos && lname.size() > 4 && lname.substr(lname.size() - 4) == ".zip")
			winAsset = json{ { "url", dl }, { "fileName", name }, { "size", a.value("size", 0) } };
	}
	if(!manifestUrl.empty())
		return json::parse(FetchText(manifestUrl, false));
	std::string tag = rel.value("tag_name", "");
	if(!tag.empty() && tag[0] == 'v')
		tag = tag.substr(1);
	json synth{ { "versionName", tag.empty() ? rel.value("name", "1.0.0") : tag },
				{ "releaseUrl", rel.value("html_url", kReleasesPage) },
				{ "changelog", { { "vi", rel.value("body", "") }, { "en", rel.value("body", "") } } } };
	// "1.12.1" -> 11201: newer tags compare as newer, like GoatUpdater.parseTagToCode
	int major = 0, minor = 0, patch = 0;
	sscanf_s(tag.c_str(), "%d.%d.%d", &major, &minor, &patch);
	synth["appVersionCode"] = major * 10000 + minor * 100 + patch;
	if(!winAsset.is_null())
		synth["windows"] = winAsset;
	return synth;
}

/** `wanted`: update branch to look at, empty = the one of this build. Any build of another branch counts as an update. */
static json CheckForUpdate(const std::string& wanted) {
	const std::string channel = wanted.empty() ? GOAT_CHANNEL : SafeChannel(wanted);
	const bool otherBranch = channel != GOAT_CHANNEL;
	json installed = InstalledInfo();
	json res{ { "installed", installed }, { "checkedAt", NowMs() }, { "channel", channel } };
	try {
		json m = FetchRemoteManifest(channel);
		int localAppCode = installed.value("appVersionCode", GOAT_VERSION_CODE);
		int localContentVer = installed.value("contentVersion", GOAT_CONTENT_VERSION);
		int remoteAppCode = m.value("appVersionCode", 0);
		int remoteMinAppCode = m.value("minAppVersionCode", 0);
		int remoteContentVer = m.value("contentVersion", 0);
		std::string changelogVi, changelogEn;
		if(m.contains("changelog") && m["changelog"].is_object()) {
			changelogVi = m["changelog"].value("vi", "");
			changelogEn = m["changelog"].value("en", "");
		} else {
			changelogVi = m.value("changelogVi", "");
			changelogEn = m.value("changelogEn", "");
		}
		// the Windows package takes the place of the APK: "apk" in the page means "full app update"
		json app = m.contains("windows") && m["windows"].is_object() ? m["windows"] : json::object();
		json patch = m.contains("patch") && m["patch"].is_object() ? m["patch"] : json::object();
		std::string appUrl = app.value("url", ""), patchUrl = patch.value("url", "");
		std::string type = "none";
		json chosen = json::object();
		bool requiresApp = otherBranch || remoteAppCode > localAppCode || remoteMinAppCode > localAppCode;
		if(requiresApp && !appUrl.empty()) {
			type = "apk";
			chosen = app;
		} else if(remoteContentVer > localContentVer && !patchUrl.empty() && !requiresApp) {
			type = "patch";
			chosen = patch;
		} else if(remoteContentVer > localContentVer && !appUrl.empty()) {
			type = "apk";
			chosen = app;
		}
		res["ok"] = true;
		res["remote"] = m;
		res["updateAvailable"] = type != "none";
		res["updateType"] = type;
		res["downloadUrl"] = chosen.value("url", "");
		res["fileName"] = chosen.value("fileName", type == "apk" ? "ClassicGoatPro-Windows.zip" : "goat_patch.zip");
		res["fileSize"] = chosen.value("size", 0);
		res["sha256"] = chosen.value("sha256", "");
		res["changelogVi"] = changelogVi;
		res["changelogEn"] = changelogEn;
		res["releaseUrl"] = m.value("releaseUrl", kReleasesPage);
		res["targetContentVersion"] = remoteContentVer;
		res["targetVersionName"] = m.value("versionName", "");
	} catch(const std::exception& e) {
		res["ok"] = false;
		res["error"] = std::string("Could not fetch update manifest from GitHub Releases. ") + e.what();
		res["updateAvailable"] = false;
		res["updateType"] = "none";
		res["downloadUrl"] = "";
		res["fileName"] = "";
		res["fileSize"] = 0;
		res["sha256"] = "";
		res["changelogVi"] = "";
		res["changelogEn"] = "";
		res["releaseUrl"] = kReleasesPage;
	}
	return res;
}

static void EmitProgress(const char* phase, int percent, uint64_t downloaded, uint64_t total, const std::string& message, bool needsReload) {
	Emit("updateProgress", Dump(json{ { "phase", phase }, { "percent", percent }, { "downloaded", downloaded }, { "total", total },
								 { "message", message }, { "needsReload", needsReload } }));
}

/** GoatUpdater.applyPatchZip: everything into the data folder except saves/, lobby/ becomes lobby_patch/. */
static void ApplyPatchZip(const fs::path& zip, int targetContentVersion, const std::string& targetVersionName) {
	fs::path tmp = g_dataRoot / L"updates" / L"patch_extract";
	DeleteRecursive(tmp);
	if(!ExtractZip(zip, tmp))
		throw std::runtime_error("cannot extract the patch");
	fs::path staging = g_goatDir / L"lobby_patch_staging";
	DeleteRecursive(staging);
	bool hasLobby = false;
	for(auto it = fs::recursive_directory_iterator(tmp); it != fs::recursive_directory_iterator(); ++it) {
		if(g_updateCancelled)
			throw std::logic_error("cancelled");
		if(!it->is_regular_file())
			continue;
		auto rel = S(fs::relative(it->path(), tmp));
		if(rel.empty() || rel.find("..") != std::string::npos || rel == "saves" || rel.rfind("saves/", 0) == 0)
			continue;
		fs::path out;
		if(rel.rfind("lobby/", 0) == 0) {
			out = staging / P(rel.substr(6));
			hasLobby = true;
		} else {
			out = g_goatDir / P(rel);
		}
		std::error_code ec;
		fs::create_directories(out.parent_path(), ec);
		fs::path part = out.wstring() + L".tmp";
		fs::copy_file(it->path(), part, fs::copy_options::overwrite_existing, ec);
		if(ec)
			throw std::runtime_error("cannot write " + S(out));
		// a file in use (a scanner, the engine) would stay old without a word while the version number goes up
		for(int tries = 20; !MoveFileExW(part.c_str(), out.c_str(), MOVEFILE_REPLACE_EXISTING); Sleep(250))
			if(--tries == 0)
				throw std::runtime_error("cannot replace " + S(out));
	}
	DeleteRecursive(tmp);
	if(hasLobby) {
		WriteFileUtf8(staging / L"apk_version_code.txt", kBuildKey + "\n");
		fs::path active = g_goatDir / L"lobby_patch";
		DeleteRecursive(active);
		std::error_code ec;
		fs::rename(staging, active, ec);
		if(ec)
			throw std::runtime_error("Failed activating lobby_patch");
	} else {
		DeleteRecursive(staging);
	}
	if(targetContentVersion > 0)
		WriteFileUtf8(g_goatDir / L"content_version.txt", std::to_string(targetContentVersion) + "\n");
	if(!Trim(targetVersionName).empty())
		WriteFileUtf8(g_goatDir / L"content_version_name.txt", Trim(targetVersionName) + "\n");
}

/** Full update: unpack the new Windows package and swap the program folder once this process has exited. */
static void InstallAppZip(const fs::path& zip) {
	{ // the script below has nobody to tell: the old version would only start again
		const fs::path probe = g_appDir / L"update_probe.tmp";
		const bool writable = WriteFileUtf8(probe, "x");
		std::error_code ec;
		fs::remove(probe, ec);
		if(!writable)
			throw std::runtime_error("The game's folder cannot be written to. Move it out of Program Files, or download the new version by hand.");
	}
	fs::path staging = g_dataRoot / L"updates" / L"app_staging";
	DeleteRecursive(staging);
	if(!ExtractZip(zip, staging))
		throw std::runtime_error("cannot extract the update");
	std::error_code removed;
	fs::remove(zip, removed); // 200 MB that nothing else would ever take away
	fs::path root;
	for(auto it = fs::recursive_directory_iterator(staging); it != fs::recursive_directory_iterator(); ++it) {
		if(it->is_regular_file() && Lower(U8(it->path().filename().wstring())) == "classicgoatpro.exe") {
			root = it->path().parent_path();
			break;
		}
	}
	if(root.empty())
		throw std::runtime_error("ClassicGoatPro.exe not found in the update");
	fs::path script = g_dataRoot / L"updates" / L"finish_update.cmd";
	DWORD pid = GetCurrentProcessId();
	std::string s = "@echo off\r\nchcp 65001 >nul\r\n:wait\r\ntasklist /FI \"PID eq " + std::to_string(pid) + "\" 2>nul | find \"" + std::to_string(pid) +
					"\" >nul && (timeout /t 1 /nobreak >nul & goto wait)\r\n"
					"robocopy " + QuoteArg(U8(root.wstring())) + " " + QuoteArg(U8(g_appDir.wstring())) + " /E /R:5 /W:1 /NFL /NDL /NJH /NJS >nul\r\n"
					"start \"\" " + QuoteArg(U8((g_appDir / L"ClassicGoatPro.exe").wstring())) + "\r\n"
					"rmdir /S /Q " + QuoteArg(U8(staging.wstring())) + "\r\n";
	WriteFileUtf8(script, s);
	wchar_t sys[MAX_PATH];
	GetSystemDirectoryW(sys, MAX_PATH);
	// the outer quotes are for cmd itself: without them it takes the inner ones away when the path holds & or ( )
	std::wstring cmd = L"\"" + (fs::path(sys) / L"cmd.exe").wstring() + L"\" /s /c \"\"" + script.wstring() + L"\"\"";
	STARTUPINFOW si{ sizeof(si) };
	PROCESS_INFORMATION pi{};
	// not in g_job: it must outlive this process
	if(!CreateProcessW(nullptr, cmd.data(), nullptr, nullptr, FALSE, CREATE_NO_WINDOW | CREATE_BREAKAWAY_FROM_JOB, nullptr, nullptr, &si, &pi))
		throw std::runtime_error("cannot start the update script");
	CloseHandle(pi.hThread);
	CloseHandle(pi.hProcess);
}

static void StartUpdate(const json& p) {
	const std::string type = p.value("updateType", "apk"), url = p.value("downloadUrl", ""), fileName = p.value("fileName", "");
	const std::string expected = Trim(p.value("sha256", "")), targetVerName = p.value("targetVersionName", "");
	const int targetContentVer = p.value("targetContentVersion", 0);
	if(g_updateRunning.exchange(true)) {
		EmitProgress("error", 0, 0, 0, "An update is already in progress.", false);
		return;
	}
	g_updateCancelled = false;
	std::thread([type, url, fileName, expected, targetVerName, targetContentVer] {
		fs::path dir = g_dataRoot / L"updates";
		std::error_code ec;
		fs::create_directories(dir, ec);
		std::string safe;
		for(char c : fs::path(W(fileName)).filename().u8string())
			safe.push_back(std::isalnum((unsigned char)c) || c == '.' || c == '_' || c == '-' ? c : '_');
		if(safe.empty())
			safe = type == "apk" ? "ClassicGoatPro-Windows.zip" : "goat_patch.zip";
		fs::path part = dir / P(safe + ".part");
		try {
			if(Trim(url).empty())
				throw std::runtime_error("Missing download URL");
			EmitProgress("downloading", 0, 0, 0, "Connecting...", false);
			std::ofstream out(part, std::ios::binary | std::ios::trunc);
			Sha256 sha;
			uint64_t total = 0, downloaded = 0;
			int64_t lastEmit = 0;
			std::string err;
			int code = HttpGet(url, false, [&](uint64_t t) { total = t; },
							   [&](const char* d, size_t n) {
								   if(g_updateCancelled)
									   return false;
								   out.write(d, (std::streamsize)n);
								   sha.update(d, n);
								   downloaded += n;
								   if(NowMs() - lastEmit >= 150) {
									   int pct = total > 0 ? (int)std::min<uint64_t>(99, downloaded * 100 / total) : 0;
									   EmitProgress("downloading", pct, downloaded, total, "", false);
									   lastEmit = NowMs();
								   }
								   return true;
							   },
							   &err);
			out.close();
			if(g_updateCancelled)
				throw std::logic_error("cancelled");
			if(code < 200 || code >= 300)
				throw std::runtime_error(err.empty() ? "HTTP " + std::to_string(code) + " while downloading update" : err);
			if(total > 0 && downloaded < total)
				throw std::runtime_error("The connection was lost while downloading. Please try again.");
			if(!out)
				throw std::runtime_error("The download could not be saved. Is the disk full?");
			uint64_t shownTotal = total > 0 ? total : downloaded;
			EmitProgress("verifying", 100, downloaded, shownTotal, "Verifying SHA-256...", false);
			auto actual = sha.hex();
			if(!expected.empty() && Lower(actual) != Lower(expected))
				throw std::runtime_error("SHA-256 mismatch (expected " + expected + ", got " + actual + ")");
			if(Lower(type) == "patch") {
				EmitProgress("applying", 100, downloaded, shownTotal, "Applying patch...", false);
				ApplyPatchZip(part, targetContentVer, targetVerName);
				fs::remove(part, ec);
				EmitProgress("done", 100, downloaded, shownTotal, "Patch applied!", true);
			} else {
				EmitProgress("installing", 100, downloaded, shownTotal, "Installing the new version, the game restarts...", false);
				InstallAppZip(part);
				std::this_thread::sleep_for(std::chrono::milliseconds(1200));
				RunOnUi([] { DestroyWindow(g_hwnd); });
			}
		} catch(const std::logic_error&) {
			fs::remove(part, ec);
			EmitProgress("cancelled", 0, 0, 0, "Update cancelled.", false);
		} catch(const std::exception& e) {
			fs::remove(part, ec);
			EmitProgress("error", 0, 0, 0, e.what(), false);
		}
		g_updateRunning = false;
	}).detach();
}

// ---------------------------------------------------------------- debug log (GoatLobbyActivity.buildDebugLog)

static std::string TailOfFile(const fs::path& f, int maxLines) {
	std::string raw;
	if(!ReadFileBytes(f, raw))
		return "";
	std::vector<std::string> lines;
	std::string line;
	std::istringstream ss(raw);
	while(std::getline(ss, line)) {
		if(!line.empty() && line.back() == '\r')
			line.pop_back();
		lines.push_back(line);
	}
	std::string out;
	for(size_t i = lines.size() > (size_t)maxLines ? lines.size() - maxLines : 0; i < lines.size(); ++i)
		out += lines[i] + "\n";
	return out;
}

static std::string BuildDebugLog() {
	std::ostringstream sb;
	time_t t = time(nullptr);
	char when[64];
	ctime_s(when, sizeof(when), &t);
	sb << "Goat Pro log  " << Trim(when) << "\n";
	OSVERSIONINFOW vi{ sizeof(vi) };
	using RtlGetVersionFn = LONG(WINAPI*)(OSVERSIONINFOW*);
	if(auto fn = (RtlGetVersionFn)GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "RtlGetVersion"))
		fn(&vi);
	sb << "Model=Windows PC Windows=" << vi.dwMajorVersion << "." << vi.dwMinorVersion << "." << vi.dwBuildNumber << "\n";
	sb << "Version=" << InstalledInfo().dump() << "\n";
	MEMORYSTATUSEX ms{ sizeof(ms) };
	if(GlobalMemoryStatusEx(&ms))
		sb << "RAM free=" << ms.ullAvailPhys / (1024 * 1024) << "MB of " << ms.ullTotalPhys / (1024 * 1024) << "MB lowMemory=" << (ms.dwMemoryLoad > 90 ? "true" : "false") << "\n";
	const std::tuple<const char*, const wchar_t*, int> parts[] = {
		{ "windbot_last.log (latest WindBot run; look at the last lines and [exit=...])", L"windbot_last.log", 300 },
		{ "windbot_prev.log (WindBot run before that)", L"windbot_prev.log", 120 },
		{ "WindBot/crash.log (WindBot caught an error)", L"WindBot/crash.log", 80 },
		{ "error.log (engine / Lua)", L"error.log", 120 },
	};
	for(const auto& [title, file, lines] : parts) {
		auto body = TailOfFile(g_goatDir / file, lines);
		sb << "\n===== " << title << " =====\n" << (body.empty() ? "(none)\n" : body);
	}
	auto out = sb.str();
	return out.size() > 200000 ? out.substr(out.size() - 200000) : out;
}

// ---------------------------------------------------------------- the page's calls (AndroidGoatBridge)

static std::string ListProfiles() {
	std::string out = "[";
	for(int s = 1; s <= kMaxSlots; ++s) {
		if(s > 1)
			out += ",";
		fs::path f = g_savesDir / W("profile_" + std::to_string(s) + ".json");
		std::string raw;
		if(ReadFileBytes(f, raw) && json::accept(raw))
			out += raw;
		else
			out += "null";
	}
	return out + "]";
}

static json ListReplays() {
	json arr = json::array();
	std::vector<fs::path> files;
	std::error_code ec;
	for(auto& e : fs::directory_iterator(g_replaysDir, ec)) {
		auto n = Lower(U8(e.path().filename().wstring()));
		if(e.is_regular_file() && (n.size() > 4 && (n.substr(n.size() - 4) == ".yrp" || (n.size() > 5 && n.substr(n.size() - 5) == ".yrpx"))))
			files.push_back(e.path());
	}
	std::sort(files.begin(), files.end(), [](const fs::path& a, const fs::path& b) { return FileTimeMs(a) > FileTimeMs(b); });
	for(auto& f : files) {
		json o{ { "name", U8(f.filename().wstring()) }, { "path", S(f) }, { "size", (int64_t)fs::file_size(f, ec) }, { "mtimeMs", FileTimeMs(f) } };
		std::string meta;
		if(ReadFileBytes(f.wstring() + L".meta.json", meta)) {
			try {
				auto m = json::parse(meta);
				o["opponent"] = m.value("opponent", "");
				o["winner"] = m.value("winner", "");
				o["turns"] = m.value("turns", 0);
				o["playerLp"] = m.value("player_lp", 0);
				o["botLp"] = m.value("bot_lp", 0);
			} catch(...) {
			}
		}
		arr.push_back(std::move(o));
	}
	return arr;
}

static void OpenInExplorer(const fs::path& dir) {
	std::error_code ec;
	fs::create_directories(dir, ec);
	ShellExecuteW(g_hwnd, L"open", dir.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
}

static void LoadLobby();

static void HandleCall(int64_t id, const std::string& m, const json& a) {
	auto arg = [&](size_t i) -> const json& {
		static const json null_value;
		return a.is_array() && i < a.size() ? a[i] : null_value;
	};
	auto str = [&](size_t i) { return arg(i).is_string() ? arg(i).get<std::string>() : std::string(); };

	if(m == "hostInfo") {
		Reply(id, json{ { "platform", "windows" }, { "goatDir", S(g_goatDir) }, { "debug", g_debug } }.dump());
	} else if(m == "fileExists") {
		auto p = P(str(0));
		std::error_code ec;
		Reply(id, (UnderGoatDir(p) && fs::exists(p, ec)) ? "true" : "false");
	} else if(m == "writeTextFile") {
		auto p = P(str(0));
		Reply(id, (UnderGoatDir(p) && WriteFileUtf8(p, str(1))) ? "true" : "false");
	} else if(m == "readTextFile") {
		auto p = P(str(0));
		std::string text;
		bool ok = UnderGoatDir(p) && ReadFileBytes(p, text);
		Reply(id, json{ { "exists", ok }, { "text", ok ? text : "" } }.dump(-1, ' ', false, json::error_handler_t::replace));
	} else if(m == "removePath") {
		auto p = P(str(0));
		bool ok = UnderGoatDir(p) && P(str(0)) != g_goatDir;
		if(ok)
			DeleteRecursive(p);
		Reply(id, ok ? "true" : "false");
	} else if(m == "cdbRun") {
		Reply(id, Dump(CdbRun(json::parse(str(0)))));
	} else if(m == "startDuel") {
		json cfg = json::parse(str(0));
		const fs::path resultOut = P(cfg.value("result_out", ""));
		if(g_duelRunning) {
			ReplyError(id, "a duel is already running");
			return;
		}
		cfg["port"] = FindFreePort(17911);
		fs::path launchJson = g_savesDir / L"duel_launch.json";
		if(!WriteFileUtf8(launchJson, cfg.dump(2))) {  // the engine would play the duel before this one again
			ReplyError(id, "cannot write " + S(launchJson));
			return;
		}
		SyncDisplayScaleConfig();
		g_duelRunning = true;
		std::string args = "-C " + QuoteArg(S(g_goatDir) + "/") + " --campaign-launch " + QuoteArg(S(launchJson));
		std::thread([id, args, resultOut] {
			if(!RunDuelEngine(args)) {
				g_duelRunning = false;
				Reply(id, "null");  // could not start: the page reports a launch failure
				return;
			}
			std::string text;
			if(!resultOut.empty())
				ReadFileBytes(resultOut, text);
			g_duelRunning = false;
			Reply(id, json(text).dump(-1, ' ', false, json::error_handler_t::replace));
		}).detach();
	} else if(m == "playReplay") {
		json p = json::parse(str(0));
		std::string file = U8(P(p.value("file", "")).filename().wstring());
		std::string lang = p.value("language", "") == "en" ? "en" : "vi";
		fs::path full = g_replaysDir / P(file);
		std::error_code ec;
		if(file.empty() || !fs::exists(full, ec) || g_duelRunning.exchange(true)) {
			Reply(id, "false");
			return;
		}
		SyncDisplayScaleConfig();
		std::string args = "-C " + QuoteArg(S(g_goatDir) + "/") + " --replay " + QuoteArg(S(full)) + " --lang " + lang;
		std::thread([id, args] {
			bool ok = RunDuelEngine(args);
			g_duelRunning = false;
			Reply(id, ok ? "true" : "false");
		}).detach();
	} else if(m == "loadStaticData") {
		std::string catalog, packs, campaign;
		if(ReadFileBytes(g_goatDir / L"data/catalog.json", catalog) && ReadFileBytes(g_goatDir / L"data/packs.json", packs) &&
		   ReadFileBytes(g_goatDir / L"data/campaign.json", campaign))
			Reply(id, "{\"catalog\":" + catalog + ",\"packs\":" + packs + ",\"campaign\":" + campaign + "}");
		else
			Reply(id, "{}");
	} else if(m == "listProfiles") {
		Reply(id, ListProfiles());
	} else if(m == "saveProfile") {
		int slot = arg(0).is_number() ? arg(0).get<int>() : 0;
		fs::path target = g_savesDir / W("profile_" + std::to_string(slot) + ".json");
		fs::path tmp = g_savesDir / W("profile_" + std::to_string(slot) + ".json.tmp");
		bool ok = slot >= 1 && slot <= kMaxSlots && WriteFileUtf8(tmp, str(1)) && MoveFileExW(tmp.c_str(), target.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH);
		Reply(id, ok ? "true" : "false");
	} else if(m == "deleteProfile") {
		int slot = arg(0).is_number() ? arg(0).get<int>() : 0;
		std::error_code ec;
		fs::path target = g_savesDir / W("profile_" + std::to_string(slot) + ".json");
		Reply(id, (slot >= 1 && slot <= kMaxSlots && (!fs::exists(target, ec) || fs::remove(target, ec))) ? "true" : "false");
	} else if(m == "listCustomBgm") {
		json arr = json::array();
		std::error_code ec;
		for(auto& e : fs::directory_iterator(g_goatDir / L"assets/audio/bgm", ec)) {
			auto name = U8(e.path().filename().wstring());
			auto low = Lower(name);
			auto ends = [&](const char* x) { size_t n = strlen(x); return low.size() >= n && low.compare(low.size() - n, n, x) == 0; };
			if(e.is_regular_file() && (ends(".mp3") || ends(".ogg") || ends(".wav")))
				arr.push_back("goat://audio/bgm/" + UriEncode(name));
		}
		Reply(id, arr.dump());
	} else if(m == "listReplays") {
		Reply(id, ListReplays().dump(-1, ' ', false, json::error_handler_t::replace));
	} else if(m == "deleteReplay") {
		std::error_code ec;
		fs::path f = g_replaysDir / P(str(0)).filename();
		fs::remove(fs::path(f.wstring() + L".meta.json"), ec);
		Reply(id, (!fs::exists(f, ec) || fs::remove(f, ec)) ? "true" : "false");
	} else if(m == "deleteAllReplays") {
		std::error_code ec;
		for(auto& e : fs::directory_iterator(g_replaysDir, ec))
			if(e.is_regular_file())
				fs::remove(e.path(), ec);
		Reply(id, "true");
	} else if(m == "openFolder") {
		OpenInExplorer(str(0) == "bgm" ? g_goatDir / L"assets/audio/bgm" : g_replaysDir);
		Reply(id, "true");
	} else if(m == "getDebugLog") {
		Reply(id, json(BuildDebugLog()).dump(-1, ' ', false, json::error_handler_t::replace));
	} else if(m == "exportDebugLog") {
		PWSTR dl = nullptr;
		std::string name;
		if(SUCCEEDED(SHGetKnownFolderPath(FOLDERID_Downloads, 0, nullptr, &dl))) {
			time_t t = time(nullptr);
			tm lt;
			localtime_s(&lt, &t);
			char buf[64];
			strftime(buf, sizeof(buf), "GoatPro_log_%Y%m%d_%H%M%S.txt", &lt);
			if(WriteFileUtf8(fs::path(dl) / W(buf), BuildDebugLog()))
				name = buf;
			CoTaskMemFree(dl);
		}
		Reply(id, json(name).dump());
	} else if(m == "getVersionInfo") {
		Reply(id, InstalledInfo().dump());
	} else if(m == "checkForUpdate") {
		std::thread([id, channel = str(0)] { Reply(id, CheckForUpdate(channel).dump(-1, ' ', false, json::error_handler_t::replace)); }).detach();
	} else if(m == "startUpdate") {
		StartUpdate(json::parse(str(0)));
		Reply(id, "true");
	} else if(m == "cancelUpdate") {
		g_updateCancelled = true;
		Reply(id, "true");
	} else if(m == "reloadLobby") {
		LoadLobby();
		Reply(id, "true");
	} else if(m == "openExternalUrl") {
		auto url = str(0);
		bool ok = url.rfind("https://", 0) == 0 || url.rfind("http://", 0) == 0;
		if(ok)
			ShellExecuteW(g_hwnd, L"open", W(url).c_str(), nullptr, nullptr, SW_SHOWNORMAL);
		Reply(id, ok ? "true" : "false");
	} else if(m == "setGyroEnabled") {
		Reply(id, "true");  // no motion sensor on a PC: the page's mouse parallax takes over
	} else {
		ReplyError(id, "unknown method " + m);
	}
}

// ---------------------------------------------------------------- goat:// (GoatLobbyActivity.serveGoatScheme)

static HRESULT ServeGoat(ICoreWebView2WebResourceRequestedEventArgs* args) {
	ComPtr<ICoreWebView2WebResourceRequest> req;
	args->get_Request(&req);
	LPWSTR uriRaw = nullptr;
	req->get_Uri(&uriRaw);
	std::string uri = U8(uriRaw ? uriRaw : L"");
	CoTaskMemFree(uriRaw);
	auto respond = [&](int code, const wchar_t* reason, IStream* stream, const std::wstring& headers) {
		ComPtr<ICoreWebView2WebResourceResponse> resp;
		g_env->CreateWebResourceResponse(stream, code, reason, headers.c_str(), &resp);
		args->put_Response(resp.Get());
	};
	const std::string prefix = "goat://";
	if(uri.rfind(prefix, 0) != 0)
		return S_OK;
	std::string rest = uri.substr(prefix.size());
	auto q = rest.find_first_of("?#");
	if(q != std::string::npos)
		rest = rest.substr(0, q);
	auto slash = rest.find('/');
	std::string host = Lower(slash == std::string::npos ? rest : rest.substr(0, slash));
	std::string rel = slash == std::string::npos ? "" : UriDecode(rest.substr(slash + 1));
	while(!rel.empty() && rel[0] == '/')
		rel.erase(0, 1);
	fs::path base;
	if(host == "pics")
		base = g_goatDir / L"pics";
	else if(host == "characters")
		base = g_goatDir / L"assets/characters";
	else if(host == "mats")
		base = g_goatDir / L"assets/mats";
	else if(host == "packs")
		base = g_goatDir / L"assets/packs";
	else if(host == "audio")
		base = g_goatDir / L"assets/audio";
	fs::path target = base / P(rel);
	std::error_code ec;
	const fs::path inside = P(rel); // a song may be called "wait...mp3", but no part of the way may lead out
	if(base.empty() || rel.empty() || inside.is_absolute() || inside.has_root_name() || std::count(inside.begin(), inside.end(), fs::path(L"..")) ||
	   !fs::is_regular_file(target, ec)) {
		respond(404, L"Not Found", nullptr, L"Access-Control-Allow-Origin: *");
		return S_OK;
	}
	auto low = Lower(rel);
	auto ends = [&](const char* x) { size_t n = strlen(x); return low.size() >= n && low.compare(low.size() - n, n, x) == 0; };
	const wchar_t* mime = L"application/octet-stream";
	if(ends(".jpg") || ends(".jpeg"))
		mime = L"image/jpeg";
	else if(ends(".png"))
		mime = L"image/png";
	else if(ends(".webp"))
		mime = L"image/webp";
	else if(ends(".wav"))
		mime = L"audio/wav";
	else if(ends(".mp3"))
		mime = L"audio/mpeg";
	else if(ends(".ogg"))
		mime = L"audio/ogg";
	ComPtr<IStream> stream;
	if(FAILED(SHCreateStreamOnFileEx(target.c_str(), STGM_READ | STGM_SHARE_DENY_NONE, FILE_ATTRIBUTE_NORMAL, FALSE, nullptr, &stream))) {
		respond(404, L"Not Found", nullptr, L"Access-Control-Allow-Origin: *");
		return S_OK;
	}
	respond(200, L"OK", stream.Get(), std::wstring(L"Content-Type: ") + mime + L"\r\nAccess-Control-Allow-Origin: *");
	return S_OK;
}

// ---------------------------------------------------------------- assets and lobby (prepareAssetsThenLoad, loadLobbyUrl)

static void ShowLoading(const std::wstring& text) {
	if(!g_webview)
		return;
	std::wstring html =
		L"<!DOCTYPE html><html><body style=\"margin:0;background:#0B0908;display:flex;align-items:center;justify-content:center;"
		L"height:100vh;font-family:Segoe UI,sans-serif\"><div style=\"color:#F4CF6A;font-size:18px;text-align:center\">"
		L"<div style=\"width:42px;height:42px;margin:0 auto 18px;border:4px solid #3a2f1c;border-top-color:#F4CF6A;border-radius:50%;"
		L"animation:s 1s linear infinite\"></div><span id=t>" + text + L"</span></div><style>@keyframes s{to{transform:rotate(360deg)}}</style></body></html>";
	g_webview->NavigateToString(html.c_str());
}

static void LoadLobby() {
	if(!g_webview)
		return;
	fs::path folder = g_resDir / L"lobby";
	fs::path patch = g_goatDir / L"lobby_patch";
	std::error_code ec;
	if(fs::exists(patch / L"index.html", ec)) {
		auto code = Trim(ReadFileUtf8(patch / L"apk_version_code.txt"));
		if(code == kBuildKey)
			folder = patch;
	}
	ComPtr<ICoreWebView2_3> wv3;
	if(SUCCEEDED(g_webview.As(&wv3))) {
		if(!g_lobbyFolder.empty())
			wv3->ClearVirtualHostNameToFolderMapping(kLobbyHost);
		g_lobbyFolder = folder.wstring();
		wv3->SetVirtualHostNameToFolderMapping(kLobbyHost, g_lobbyFolder.c_str(), COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_ALLOW);
	}
	g_webview->Navigate((std::wstring(L"https://") + kLobbyHost + L"/index.html").c_str());
}

static void PrepareAssetsThenLoad() {
	std::thread([] {
		try {
			std::string expected = Trim(ReadFileUtf8(g_resDir / L"build_id.txt"));
			if(expected.empty())
				expected = kBuildKey;
			auto cur = Trim(ReadFileUtf8(g_goatDir / L"apk_version_code.txt"));
			std::error_code ec;
			if(fs::file_size(g_goatDir / L"error.log", ec) > 2000000 && !ec) // the engine only ever adds to it
				fs::remove(g_goatDir / L"error.log", ec);
			bool whole = cur == expected;
			for(auto* file : { L"version.txt", L"cards_vi.cdb", L"cards_en.cdb", L"data/catalog.json" }) // somebody tidied up the folder
				whole = whole && fs::exists(g_goatDir / file, ec);
			if(!whole) {
				RunOnUi([] { ShowLoading(L"Đang chuẩn bị dữ liệu cho phiên bản này…<br>Preparing the data of this version…"); });
				if(!ExtractZip(g_resDir / L"goat_data.zip", g_goatDir))
					throw std::runtime_error("cannot extract goat_data.zip");
				DeleteRecursive(g_goatDir / L"lobby_patch");
				WriteFileUtf8(g_goatDir / L"apk_version_code.txt", expected + "\n");
				WriteFileUtf8(g_goatDir / L"content_version.txt", std::to_string(GOAT_CONTENT_VERSION) + "\n");
				WriteFileUtf8(g_goatDir / L"content_version_name.txt", std::string(GOAT_VERSION_NAME) + "\n");
			}
			fs::create_directories(g_savesDir / L"decks", ec);
			fs::create_directories(g_replaysDir, ec);
			RunOnUi([] {
				g_assetsReady = true;
				LoadLobby();
			});
		} catch(const std::exception& e) {
			std::string msg = e.what();
			RunOnUi([msg] {
				ShowLoading(L"Không chuẩn bị được dữ liệu. Hãy kiểm tra dung lượng trống của ổ đĩa rồi mở lại game.<br>"
							L"The data could not be prepared. Check the free space of the disk and start the game again.<br><br>" + W(msg) +
							L"<style>div div{display:none}</style>");
			});
		}
	}).detach();
}

// ---------------------------------------------------------------- debug lobby bridge

/** Debug build only, same protocol as GoatDebugBridge.java so tools/goat_debug.py drives both:
 *  127.0.0.1:17991, one command line per connection, one JSON reply line.
 *  ping | js <code> (evaluates in the lobby, returns its value) | launch <payload json> (page's launchDuel). */
static void DebugLobbyBridge() {
	SOCKET srv = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
	if(srv == INVALID_SOCKET)
		return;
	sockaddr_in a{};
	a.sin_family = AF_INET;
	a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	a.sin_port = htons(17991);
	// a lobby closed a moment ago may still hold the port: try for a while
	int tries = 40;
	while(bind(srv, (sockaddr*) &a, sizeof(a)) != 0) {
		if(--tries == 0) {
			closesocket(srv);
			return;
		}
		Sleep(250);
	}
	if(listen(srv, 4) != 0) {
		closesocket(srv);
		return;
	}
	for(;;) {
		SOCKET c = accept(srv, nullptr, nullptr);
		if(c == INVALID_SOCKET)
			break;
		DWORD tmo = 5000;
		setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, (const char*) &tmo, sizeof(tmo));
		std::string line;
		char ch;
		while(recv(c, &ch, 1, 0) == 1 && ch != '\n')
			line.push_back(ch);
		if(!line.empty() && line.back() == '\r')
			line.pop_back();
		auto sp = line.find(' ');
		std::string cmd = line.substr(0, sp), arg = sp == std::string::npos ? "" : line.substr(sp + 1);
		std::string reply;
		auto evalJs = [](const std::string& code, bool wait) -> std::string {
			struct Wait { HANDLE ev; std::string out; };
			auto w = std::make_shared<Wait>();
			w->ev = CreateEventW(nullptr, TRUE, FALSE, nullptr);
			RunOnUi([code, w] {
				if(!g_webview) {
					SetEvent(w->ev);
					return;
				}
				g_webview->ExecuteScript(W(code).c_str(), Callback<ICoreWebView2ExecuteScriptCompletedHandler>(
					[w](HRESULT, LPCWSTR result) -> HRESULT {
						w->out = result ? U8(result) : "null";
						SetEvent(w->ev);
						return S_OK;
					}).Get());
			});
			std::string out = "null";
			if(!wait || WaitForSingleObject(w->ev, 10000) == WAIT_OBJECT_0)
				out = wait ? (w->out.empty() ? "null" : w->out) : "null";
			else
				out = "";
			CloseHandle(w->ev);
			return out;
		};
		if(cmd == "ping") {
			reply = json{ { "ok", true }, { "activity", "ClassicGoatPro" }, { "package", "windows" } }.dump();
		} else if(cmd == "js") {
			std::string r = evalJs(arg, true);
			reply = r.empty() ? json{ { "error", "timeout" } }.dump() : "{\"result\":" + r + "}";
		} else if(cmd == "launch") {
			evalJs("window.goatAPI && window.goatAPI.launchDuel(JSON.parse(" + json(arg).dump() + "));", false);
			reply = json{ { "ok", true } }.dump();
		} else {
			reply = json{ { "error", "unknown command; use ping | js <code> | launch <payload json>" } }.dump();
		}
		reply.push_back('\n');
		send(c, reply.data(), (int) reply.size(), 0);
		closesocket(c);
	}
	closesocket(srv);
}

// ---------------------------------------------------------------- window

static fs::path PlacementFile() { return g_dataRoot / L"window.dat"; }

static void SetFullscreen(bool on) {
	if(on == g_fullscreen)
		return;
	if(on) {
		g_normalPlacement.length = sizeof(WINDOWPLACEMENT);
		GetWindowPlacement(g_hwnd, &g_normalPlacement);
		MONITORINFO mi{ sizeof(mi) };
		GetMonitorInfoW(MonitorFromWindow(g_hwnd, MONITOR_DEFAULTTONEAREST), &mi);
		SetWindowLongPtrW(g_hwnd, GWL_STYLE, WS_POPUP | WS_VISIBLE | WS_CLIPCHILDREN);
		SetWindowPos(g_hwnd, HWND_TOP, mi.rcMonitor.left, mi.rcMonitor.top, mi.rcMonitor.right - mi.rcMonitor.left,
					 mi.rcMonitor.bottom - mi.rcMonitor.top, SWP_FRAMECHANGED | SWP_NOOWNERZORDER);
	} else {
		SetWindowLongPtrW(g_hwnd, GWL_STYLE, WS_OVERLAPPEDWINDOW | WS_VISIBLE | WS_CLIPCHILDREN);
		SetWindowPlacement(g_hwnd, &g_normalPlacement);
		SetWindowPos(g_hwnd, nullptr, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_FRAMECHANGED | SWP_NOOWNERZORDER);
	}
	g_fullscreen = on;
	if(HWND duel = g_duelWnd)
		PostMessageW(duel, DUEL_FULLSCREEN, on, 0);
}

static void SavePlacement() {
	WINDOWPLACEMENT wp{ sizeof(wp) };
	if(g_fullscreen)
		wp = g_normalPlacement;
	else
		GetWindowPlacement(g_hwnd, &wp);
	std::string data(reinterpret_cast<const char*>(&wp), sizeof(wp));
	data.push_back(g_fullscreen ? 1 : 0);
	WriteFileUtf8(PlacementFile(), data);
}

static void ResizeWebView() {
	if(!g_controller)
		return;
	RECT rc;
	GetClientRect(g_hwnd, &rc);
	if(rc.right > 0 && rc.bottom > 0)  // not when minimized
		g_controller->put_Bounds(rc);
}

/** The duel always fills the window; it does the work in its own time. */
static void ResizeDuel() {
	RECT rc;
	HWND duel = g_duelWnd;
	if(duel && GetClientRect(g_hwnd, &rc) && rc.right > 0 && rc.bottom > 0)
		SetWindowPos(duel, HWND_TOP, 0, 0, rc.right, rc.bottom, SWP_ASYNCWINDOWPOS | SWP_NOACTIVATE);
}

static void CreateWebView() {
	g_assetsReady = false;
	auto options = Microsoft::WRL::Make<CoreWebView2EnvironmentOptions>();
	ComPtr<ICoreWebView2EnvironmentOptions4> opt4;
	if(SUCCEEDED(options.As(&opt4))) {
		auto reg = Microsoft::WRL::Make<CoreWebView2CustomSchemeRegistration>(L"goat");
		reg->put_TreatAsSecure(TRUE);
		reg->put_HasAuthorityComponent(TRUE);
		const wchar_t* origins[] = { L"https://lobby.goat" };
		reg->SetAllowedOrigins(1, origins);
		ICoreWebView2CustomSchemeRegistration* regs[] = { reg.Get() };
		opt4->SetCustomSchemeRegistrations(1, regs);
	}
	options->put_AdditionalBrowserArguments(L"--autoplay-policy=no-user-gesture-required");
	fs::path udf = g_dataRoot / L"WebView2";
	HRESULT hr = CreateCoreWebView2EnvironmentWithOptions(nullptr, udf.c_str(), options.Get(),
		Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>([](HRESULT res, ICoreWebView2Environment* env) -> HRESULT {
			if(FAILED(res) || !env) {
				MessageBoxW(g_hwnd, L"Microsoft Edge WebView2 Runtime is required.\nhttps://developer.microsoft.com/microsoft-edge/webview2/",
							L"Classic Goat Pro", MB_ICONERROR);
				ShellExecuteW(nullptr, L"open", L"https://go.microsoft.com/fwlink/p/?LinkId=2124703", nullptr, nullptr, SW_SHOWNORMAL);
				DestroyWindow(g_hwnd);
				return S_OK;
			}
			g_env = env;
			return env->CreateCoreWebView2Controller(g_hwnd,
				Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>([](HRESULT res, ICoreWebView2Controller* controller) -> HRESULT {
					if(FAILED(res) || !controller)
						return S_OK;
					g_controller = controller;
					g_controller->get_CoreWebView2(&g_webview);
					ComPtr<ICoreWebView2Controller2> c2;
					if(SUCCEEDED(g_controller.As(&c2)))
						c2->put_DefaultBackgroundColor({ 255, 0x07, 0x0D, 0x24 });
					ComPtr<ICoreWebView2Settings> settings;
					g_webview->get_Settings(&settings);
					settings->put_AreDevToolsEnabled(g_debug);
					settings->put_AreDefaultContextMenusEnabled(g_debug);
					settings->put_IsStatusBarEnabled(FALSE);
					settings->put_IsZoomControlEnabled(FALSE);
					ComPtr<ICoreWebView2Settings3> s3;
					if(SUCCEEDED(settings.As(&s3)))
						s3->put_AreBrowserAcceleratorKeysEnabled(g_debug);
					ResizeWebView();

					g_webview->AddWebResourceRequestedFilter(L"goat://*", COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
					EventRegistrationToken tok;
					g_webview->add_WebResourceRequested(Callback<ICoreWebView2WebResourceRequestedEventHandler>(
						[](ICoreWebView2*, ICoreWebView2WebResourceRequestedEventArgs* args) -> HRESULT { return ServeGoat(args); }).Get(), &tok);
					g_webview->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
						[](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
							LPWSTR raw = nullptr;
							args->get_WebMessageAsJson(&raw);
							std::string text = U8(raw ? raw : L"");
							CoTaskMemFree(raw);
							int64_t id = -1;
							try {
								auto msg = json::parse(text);
								id = msg.value("id", (int64_t)-1);
								HandleCall(id, msg.value("m", ""), msg.contains("a") ? msg["a"] : json::array());
							} catch(const std::exception& e) {
								if(id >= 0)
									ReplyError(id, e.what());
							}
							return S_OK;
						}).Get(), &tok);
					// the page's process can end (memory, a graphics driver): without this the window stayed empty
					g_webview->add_ProcessFailed(Callback<ICoreWebView2ProcessFailedEventHandler>(
						[](ICoreWebView2*, ICoreWebView2ProcessFailedEventArgs* args) -> HRESULT {
							COREWEBVIEW2_PROCESS_FAILED_KIND kind;
							if(FAILED(args->get_ProcessFailedKind(&kind)))
								return S_OK;
							if(kind == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED) {
								RunOnUi([] {
									g_webview.Reset();
									g_controller.Reset();
									g_env.Reset();
									CreateWebView();
								});
							} else if(kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED && g_assetsReady) {
								RunOnUi([] { LoadLobby(); });
							}
							return S_OK;
						}).Get(), &tok);
					// external links open in the browser, like android's openExternalUrl
					g_webview->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
						[](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* args) -> HRESULT {
							LPWSTR uri = nullptr;
							args->get_Uri(&uri);
							std::wstring u = uri ? uri : L"";
							CoTaskMemFree(uri);
							args->put_Handled(TRUE);
							if(u.rfind(L"https://", 0) == 0 || u.rfind(L"http://", 0) == 0)
								ShellExecuteW(g_hwnd, L"open", u.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
							return S_OK;
						}).Get(), &tok);
					g_controller->add_AcceleratorKeyPressed(Callback<ICoreWebView2AcceleratorKeyPressedEventHandler>(
						[](ICoreWebView2Controller*, ICoreWebView2AcceleratorKeyPressedEventArgs* args) -> HRESULT {
							COREWEBVIEW2_KEY_EVENT_KIND kind;
							args->get_KeyEventKind(&kind);
							UINT key = 0;
							args->get_VirtualKey(&key);
							bool down = kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN || kind == COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN;
							bool alt = (GetKeyState(VK_MENU) & 0x8000) != 0;
							if(down && (key == VK_F11 || (alt && key == VK_RETURN))) {
								args->put_Handled(TRUE);
								SetFullscreen(!g_fullscreen);
							} else if(down && key == VK_ESCAPE && g_fullscreen) {
								SetFullscreen(false);
							}
							return S_OK;
						}).Get(), &tok);
					if(GetForegroundWindow() == g_hwnd)
						g_controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
					ShowLoading(L"Đang mở Classic Goat Pro…");
					PrepareAssetsThenLoad();
					return S_OK;
				}).Get());
		}).Get());
	if(FAILED(hr)) {
		MessageBoxW(g_hwnd, L"Microsoft Edge WebView2 Runtime is required.", L"Classic Goat Pro", MB_ICONERROR);
		ShellExecuteW(nullptr, L"open", L"https://go.microsoft.com/fwlink/p/?LinkId=2124703", nullptr, nullptr, SW_SHOWNORMAL);
		DestroyWindow(g_hwnd);
	}
}

static LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
	switch(msg) {
	case WM_SIZE:
		ResizeWebView();
		ResizeDuel();
		return 0;
	case WM_SETFOCUS:  // the keyboard belongs to what is on top
		if(HWND duel = g_duelWnd)
			SetFocus(duel);
		else if(g_controller)
			g_controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
		return 0;
	case WM_SETCURSOR:
		if(g_duelWnd && reinterpret_cast<HWND>(wp) == g_duelWnd)
			return FALSE;  // the duel has its own
		break;
	case WM_SYSCOMMAND:
		if((wp & 0xFFF0) == SC_KEYMENU && lp == 0 && g_duelWnd)
			return 0;  // Alt alone would send the next key to the window's menu
		break;
	case HOST_DUEL_SHOWN:
		g_duelWnd = reinterpret_cast<HWND>(wp);
		LockSetForegroundWindow(LSFW_UNLOCK);
		ResizeDuel();
		PostMessageW(g_duelWnd, DUEL_FULLSCREEN, g_fullscreen, 0);
		if(GetForegroundWindow() == hwnd)
			SetFocus(g_duelWnd);
		ShowPage(false);
		return 0;
	case HOST_FULLSCREEN:
		SetFullscreen(!g_fullscreen);
		return 0;
	case HOST_DUEL_LEAVES:
		g_duelWnd = nullptr;
		ShowPage(true);
		return 0;
	case HOST_ASK_ITSELF:
		if(MessageBoxW(hwnd, L"Thoát trận đấu? Trận chưa kết thúc sẽ bị tính là thua.\n\nLeave the duel? A duel that is not over counts as a loss.",
					   L"Classic Goat Pro", MB_YESNO | MB_DEFBUTTON2 | MB_ICONQUESTION) == IDYES && g_duelWnd)
			PostMessageW(g_duelWnd, DUEL_CLOSE, 0, 0);
		return 0;
	case WM_GETMINMAXINFO: {
		auto* mmi = reinterpret_cast<MINMAXINFO*>(lp);
		// 800x500 at 100% (the lobby scales itself down to that), never more than the monitor's work area
		UINT dpi = GetDpiForWindow(hwnd);
		MONITORINFO mi{ sizeof(mi) };
		GetMonitorInfoW(MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST), &mi);
		mmi->ptMinTrackSize = { (std::min)(MulDiv(800, dpi, 96), (int)(mi.rcWork.right - mi.rcWork.left)),
								(std::min)(MulDiv(500, dpi, 96), (int)(mi.rcWork.bottom - mi.rcWork.top)) };
		return 0;
	}
	case WM_APP_RUN: {
		auto* fn = reinterpret_cast<std::function<void()>*>(lp);
		(*fn)();
		delete fn;
		return 0;
	}
	case WM_DISPLAYCHANGE:
		if(g_fullscreen) {  // another resolution or monitor: still all of it
			MONITORINFO mi{ sizeof(mi) };
			GetMonitorInfoW(MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST), &mi);
			SetWindowPos(hwnd, nullptr, mi.rcMonitor.left, mi.rcMonitor.top, mi.rcMonitor.right - mi.rcMonitor.left,
						 mi.rcMonitor.bottom - mi.rcMonitor.top, SWP_NOZORDER | SWP_NOACTIVATE);
		}
		break;
	case WM_CLOSE:
		if(g_duelRunning) {  // the duel is left first, and it asks before that
			if(IsIconic(hwnd))
				ShowWindow(hwnd, SW_RESTORE);
			HWND duel = g_duelWnd;
			DWORD_PTR answer;  // IsHungAppWindow alone knows it only 5 seconds after the first message
			if(duel && !IsHungAppWindow(duel) && SendMessageTimeoutW(duel, WM_NULL, 0, 0, SMTO_ABORTIFHUNG, 2500, &answer)) {
				PostMessageW(duel, DUEL_ASK_TO_LEAVE, 0, 0);
				return 0;
			}
			if(!duel && GetTickCount64() - g_duelStartedAt < 20000)
				return 0;  // still loading
			// Asked by a thread of its own: this one shares its input queue with the hung child window, so a dialog here,
			// or destroying the window, can wait for it for ever.
			static std::atomic<bool> asking{ false };
			if(!asking.exchange(true))
				std::thread([] {
					if(MessageBoxW(nullptr, L"Trận đấu không phản hồi. Đóng game?\n\nThe duel does not answer. Close the game?", L"Classic Goat Pro",
								   MB_YESNO | MB_DEFBUTTON2 | MB_ICONWARNING | MB_SETFOREGROUND | MB_TOPMOST) == IDYES) {
						TerminateJobObject(g_job, 1);
						for(int i = 0; i < 60 && g_duelRunning; ++i)
							Sleep(50);
						PostMessageW(g_hwnd, WM_CLOSE, 0, 0);
					}
					asking = false;
				}).detach();
			return 0;
		}
		SavePlacement();
		DestroyWindow(hwnd);
		return 0;
	case WM_DESTROY:
		PostQuitMessage(0);
		return 0;
	}
	return DefWindowProcW(hwnd, msg, wp, lp);
}

int WINAPI wWinMain(HINSTANCE hInst, HINSTANCE, PWSTR, int nCmdShow) {
	SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
	HANDLE mutex = CreateMutexW(nullptr, TRUE, L"ClassicGoatPro.SingleInstance");
	if(GetLastError() == ERROR_ALREADY_EXISTS) {
		if(HWND other = FindWindowW(kWindowClass, nullptr)) {
			if(IsIconic(other))  // a maximized window would become small
				ShowWindow(other, SW_RESTORE);
			SetForegroundWindow(other);
		}
		return 0;
	}
	CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
	WSADATA wsa;
	WSAStartup(MAKEWORD(2, 2), &wsa);

	wchar_t exePath[MAX_PATH * 4];
	GetModuleFileNameW(nullptr, exePath, MAX_PATH * 4);
	g_appDir = fs::path(exePath).parent_path();
	g_resDir = g_appDir / L"app";
	wchar_t envBuf[16];
	g_debug = GetEnvironmentVariableW(L"GOAT_DEBUG", envBuf, 16) > 0 || fs::exists(g_resDir / L"debug.txt");
	PWSTR local = nullptr;
	SHGetKnownFolderPath(FOLDERID_LocalAppData, 0, nullptr, &local);
	g_dataRoot = fs::path(local ? local : L".") / (g_debug ? L"ClassicGoatProDebug" : L"ClassicGoatPro");
	CoTaskMemFree(local);
	if(wchar_t root[MAX_PATH]; g_debug && GetEnvironmentVariableW(L"GOAT_DATA_ROOT", root, MAX_PATH) > 0)
		g_dataRoot = root;  // tests: a folder name with accents, a fresh install
	g_goatDir = g_dataRoot / L"GoatPro";
	g_savesDir = g_goatDir / L"saves";
	g_replaysDir = g_savesDir / L"replays";
	std::error_code ec;
	fs::create_directories(g_goatDir, ec);
	try {
		SwitchSaves();
	} catch(const std::exception& e) {
		// playing on would write into another branch's save
		MessageBoxW(nullptr, W(std::string("Không đổi được thư mục save sang nhánh này. Hãy đóng mọi cửa sổ khác của game rồi mở lại.\n"
										   "Cannot switch the save folder to this branch. Close every other window of the game and start it again.\n\n") + e.what()).c_str(),
					L"Classic Goat Pro", MB_OK | MB_ICONERROR);
		return 1;
	}
	if(std::string(GOAT_CHANNEL) == "main") {
		for(auto* from : kJoinedChannels) {
			try {
				JoinSaves(from);
			} catch(const std::exception& e) { // nothing is lost, the next start tries again
				OutputDebugStringA((std::string("JoinSaves: ") + e.what() + "\n").c_str());
			}
		}
	}
	fs::create_directories(g_replaysDir, ec);
	fs::create_directories(g_savesDir / L"decks", ec);

	// the duel engine and the bot end with the lobby
	g_job = CreateJobObjectW(nullptr, nullptr);
	JOBOBJECT_EXTENDED_LIMIT_INFORMATION info{};
	info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_BREAKAWAY_OK;
	SetInformationJobObject(g_job, JobObjectExtendedLimitInformation, &info, sizeof(info));

	WNDCLASSEXW wc{ sizeof(wc) };
	wc.lpfnWndProc = WndProc;
	wc.hInstance = hInst;
	wc.hCursor = LoadCursor(nullptr, IDC_ARROW);
	wc.hIcon = LoadIconW(hInst, MAKEINTRESOURCEW(1));
	wc.hIconSm = wc.hIcon;
	wc.hbrBackground = CreateSolidBrush(RGB(0x07, 0x0D, 0x24));
	wc.lpszClassName = kWindowClass;
	RegisterClassExW(&wc);

	// 16:10 at 80% of the work area (at least the minimum size, at most the work area), or where it was last time
	RECT work;
	SystemParametersInfoW(SPI_GETWORKAREA, 0, &work, 0);
	int ww = work.right - work.left, wh = work.bottom - work.top;
	int w = ww * 8 / 10, h = w * 10 / 16;
	if(h > wh * 85 / 100) {
		h = wh * 85 / 100;
		w = h * 16 / 10;
	}
	{
		UINT sysDpi = GetDpiForSystem();
		w = (std::min)((std::max)(w, MulDiv(800, sysDpi, 96)), ww);
		h = (std::min)((std::max)(h, MulDiv(500, sysDpi, 96)), wh);
	}
	g_hwnd = CreateWindowExW(0, kWindowClass, L"Classic Goat Pro", WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN, work.left + (ww - w) / 2,
							 work.top + (wh - h) / 2, w, h, nullptr, nullptr, hInst, nullptr);
	std::string saved;
	bool startFullscreen = false;
	if(ReadFileBytes(PlacementFile(), saved) && saved.size() == sizeof(WINDOWPLACEMENT) + 1) {
		WINDOWPLACEMENT wp;
		memcpy(&wp, saved.data(), sizeof(wp));
		if(wp.length == sizeof(WINDOWPLACEMENT)) {
			if(wp.showCmd == SW_SHOWMINIMIZED || wp.showCmd == SW_MINIMIZE)
				wp.showCmd = SW_SHOWNORMAL;
			SetWindowPlacement(g_hwnd, &wp);
			nCmdShow = wp.showCmd;
		}
		startFullscreen = saved.back() == 1;
	}
	ShowWindow(g_hwnd, nCmdShow);
	if(startFullscreen)
		SetFullscreen(true);
	UpdateWindow(g_hwnd);
	CreateWebView();
	if(g_debug)
		std::thread(DebugLobbyBridge).detach();

	MSG m;
	while(GetMessageW(&m, nullptr, 0, 0)) {
		TranslateMessage(&m);
		DispatchMessageW(&m);
	}
	g_controller.Reset();
	g_webview.Reset();
	g_env.Reset();
	if(g_job)
		CloseHandle(g_job);
	WSACleanup();
	CoUninitialize();
	ReleaseMutex(mutex);
	return 0;
}
