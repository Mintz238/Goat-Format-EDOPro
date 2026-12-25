# Bản Windows (ClassicGoatPro.exe)

Bản Windows và APK là **một bản**: cùng sảnh, cùng dữ liệu, cùng engine, cùng bot. Sửa ở một chỗ thì cả hai cùng đổi.

| Phần | Nguồn (dùng chung) | APK | Windows |
|---|---|---|---|
| Sảnh (React) | `app/` | `assets/lobby` | `app/lobby` |
| Logic mở trận, Journey (run.cdb, script biến thể, deck bot, kết quả) | `app/src/utils/duelLaunch.ts` | qua `androidBridge.ts` | qua `desktopBridge.ts` |
| Dữ liệu (lá, script Lua, skin, âm thanh, deck bot) | `prepare_android_assets.pack_goat_data_zip()` → `goat_data.zip` | giải nén lần đầu | giải nén lần đầu |
| Engine trận đấu (C++) | `android/deps/edopro` | `libEDOProClient.so` | `app/GoatDuel.exe` |
| Bot | `engine/windbot/net8/WindBotAndroid.csproj` | linux-bionic | win-x64 (`app/windbot/`) |
| Vỏ ứng dụng (mỏng) | — | `GoatLobbyActivity.java` | `desktop/GoatPro.cpp` (Win32 + WebView2) |

Vỏ chỉ làm việc mà nền tảng bắt buộc: đọc/ghi file, chạy SQL trên `.cdb`, mở engine, cập nhật. Mọi logic trò chơi
nằm trong TypeScript hoặc C++/Lua dùng chung, nên **sửa logic thì không phải sửa Java hay C++ của vỏ**.
Bản vá nóng (`goat_patch_*.zip`) áp dụng cho cả hai.

## Build

```
python tools/build_windows.py            # release_stage/ClassicGoatPro-Windows-v<ver>/ + .zip
python tools/build_windows.py --debug    # như APK debug: DevTools, cầu debug 17990/17991, dữ liệu riêng
```
`--skip-lobby --skip-data --skip-engine --skip-windbot` dùng lại kết quả lần trước. `ship_release.py` tự build và
đẩy zip Windows cùng APK (mục `windows` trong `update_manifest.json`); `--no-windows` để bỏ qua.

Công cụ (đã có trên máy build): Visual Studio 18 (MSVC 14.51, toolset v145), Windows SDK do xwin giải ở
`data/raw/winsdk`, vcpkg `x86-windows-static` ở `data/raw/vcpkg`, `tools/bin/premake5.exe`, Zig
(`pip install ziglang`, dùng làm `rc`), .NET SDK 10, Node. WebView2 SDK tự tải về `tools/bin/webview2`.
Engine build bằng premake + MSBuild với `/utf-8` (chữ Việt trong mã nguồn), icon/manifest từ `desktop/`.

## Cấu trúc bản phát hành

```
ClassicGoatPro.exe          vỏ
app/lobby/                  sảnh
app/goat_data.zip           dữ liệu (giống hệt APK)
app/GoatDuel.exe            engine
app/windbot/                bot
app/build_id.txt            đổi → giải nén lại dữ liệu
app/debug.txt               chỉ bản debug
```
Dữ liệu người chơi: `%LOCALAPPDATA%\ClassicGoatPro\GoatPro` (bản debug: `ClassicGoatProDebug`), cùng cấu trúc với
`files/GoatPro` trên Android (saves, replays, journey, config...). Cần WebView2 Runtime (có sẵn trên Windows 10/11).

## Thử bằng cầu debug

`tools/goat_debug.py` điều khiển được cả bản Windows debug, không cần adb:
```
set GOAT_TARGET=windows
python tools/goat_debug.py start
python tools/goat_debug.py testduel --main 5053103x8,55144522x6
python tools/goat_debug.py journeyduel payload.json
```
Engine crash sẽ để lại `GoatPro/crashdumps/*.mdmp`; địa chỉ lỗi tra bằng `android/deps/edopro/bin/release/ygopro.map`.

## Khác biệt còn lại (do nền tảng)

- Chuột/bàn phím thay cho cảm ứng: các nút chỉ dành cho cảm ứng của EDOPro gốc (`EDOPRO_ANDROID`) không có trên Windows.
- Không có con quay hồi chuyển; F11 hoặc Alt+Enter để toàn màn hình.
- Một số chữ trong màn hình cập nhật vẫn ghi "APK".

## Một cửa sổ (từ v2.7.0)

`GoatDuel.exe` là tiến trình riêng nhưng cửa sổ của nó nằm trong cửa sổ sảnh:

1. `RunDuelEngine` (`desktop/GoatPro.cpp`) đưa HWND của sảnh qua biến môi trường `GOAT_HOST_WND` và khởi động engine với cửa sổ đầu tiên bị ẩn.
2. `GUIUtils::CreateDevice` (`gframe/utils_gui.cpp`) đổi cửa sổ Irrlicht thành cửa sổ con của sảnh (`EnterHost`), rồi hiện nó từ khung hình thứ hai (`ShowInHostWindow`). Trước đó sảnh vẫn hiện màn VS.
3. Hai bên nói chuyện bằng tin nhắn `HOST_*` và `DUEL_*` (`WM_APP + 10…22`, số giống nhau ở hai file): đã hiện, đổi toàn màn hình, hỏi trước khi rời trận, sắp đóng.
4. Trong trận, trang sảnh được cho nghỉ (`put_IsVisible(FALSE)`), nên `visibilitychange` chạy như trên Android.
5. Đổi cỡ cửa sổ giữa trận: `Game::FitToWindow` (`gframe/game.cpp`) tính lại `dpi_scale` theo công thức của `SyncDisplayScaleConfig`, rồi co giãn chữ, khung và mọi widget. Khi kéo mép cửa sổ thì chờ 150 ms sau lần đổi cuối.

Không nhúng được thì trận mở cửa sổ riêng và sảnh ẩn đi như trước. Engine tắt bất thường thì mã thoát được ghi vào `error.log`.
