# Bản debug và debug bridge

Bản debug cài **song song** với bản release: package `com.goatpro.classic.debug`, tên app "Goat Pro DEBUG",
dữ liệu riêng. Bản này mở hai cổng chỉ nghe trên máy (127.0.0.1), nhờ vậy điều khiển và đọc game qua adb
mà không cần chụp màn hình.

| Cổng | Nằm ở | Dùng để |
|---|---|---|
| 17990 | tiến trình trận đấu (native, `gframe/goat_debug.cpp`) | đọc sân, UI, log; bấm, chọn; chạy Lua trong engine |
| 17991 | lobby (Java, `GoatDebugBridge.java`) | chạy JavaScript trong trang React; mở trận thử |

Bản release không bật cổng nào: Java chỉ ghi `debug_bridge: true` vào `duel_launch.json` khi `BuildConfig.DEBUG`.

## Build và cài

```
python tools/build_debug_apk.py              # ndk-build + khôi phục .so WindBot + assets + Gradle + cài
python tools/build_debug_apk.py --no-native  # chỉ đổi Java / assets
```
Mỗi lần cài lại, bản debug giải nén lại `goat_data.zip` (script Lua đổi thường xuyên).

## MCP server `tools/goat_debug_mcp.py`

Cùng chức năng với CLI bên dưới, nhưng là các tool MCP (stdio, không cần cài thư viện) để Claude gọi thẳng.
File `.mcp.json` ở gốc repo đã đăng ký server tên `goat-debug`. Lần đầu mở Claude Code trong repo phải duyệt server này.

Khác với CLI:
- Mỗi thao tác (`duel_card_command`, `duel_attack`, `duel_phase`, `duel_pick`, `duel_answer`, `duel_go`...)
  tự chờ tới khi game ổn định, rồi trả về các dòng log mới từ lần báo trước, trạng thái và lựa chọn đang mở
  (hộp chọn lá, ô, option, nút). Không cần gọi `wait` / `log` / `ui` sau mỗi bước.
  Có thể đổi thời gian chờ bằng `wait_seconds`, đặt `0` để trả về ngay.
- `duel_test` / `duel_journey` chờ tung đồng xu xong: mặt ngửa thì hiện hộp đi trước/đi sau (`duel_go`), mặt úp thì bot chọn và trận bắt đầu luôn. `duel_journey` nhận payload trực tiếp hoặc `payload_file`.
- `screenshot` trả về ảnh.
- Khi cổng chưa forward (khởi động lại adb hoặc giả lập), cả CLI và server tự forward lại.

Danh sách tool: `app_start/stop`, `device_install`, `duel_test`, `duel_journey`, `duel_status`, `duel_wait`,
`duel_state`, `duel_ui`, `duel_log`, `duel_peek`, `card_info`, `duel_card_command`, `duel_attack`, `duel_pick`,
`duel_zone`, `duel_phase`, `duel_answer`, `duel_option`, `duel_press`, `duel_click`, `duel_pile`, `duel_tap`,
`duel_go`, `duel_respond`, `duel_lua`, `duel_give`, `duel_set_lp`, `duel_end`, `lobby_view`,
`lobby_click`, `lobby_js`, `screenshot`, `logcat`, `bridge_raw`.

## Chơi Hành Trình bằng bridge

Màn Hành Trình gắn thuộc tính để bấm bằng `js` (không cần chụp màn hình):
- `data-node="<tầng>-<số>"` trên các điểm bản đồ (nút `disabled` = chưa đi được), `title` là loại điểm.
- `data-journey="start|duel|reward-<i>|reward-take|rest-heal|rest-mod|shop-card-<i>|shop-buy|shop-mod|shop-remove|shop-heal|bundle-<i>|event-<i>|event-pick|pick-confirm|offer-<i>|offer-take|leave|deck|deck-close|giveup|giveup-confirm|finish|detail-close"`.
  Lá thưởng, lá trong shop và lựa chọn modify (`reward-<i>`, `shop-card-<i>`, `offer-<i>`) chỉ chọn lá để hiện ở khung bên trái;
  nút dưới khung (`reward-take`, `shop-buy`, `offer-take`, `pick-confirm`) mới thực hiện.
- `data-journey-screen` (màn hiện tại), `data-journey-lp`, `data-journey-gold` để đọc trạng thái.
```
python tools/goat_debug.py js "document.querySelector('[data-node=\"1-0\"]').click()"
python tools/goat_debug.py js "document.querySelector('[data-journey=duel]').click()"
```
Thắng nhanh một trận: `lp opp 0` rồi `press BUTTON_EP` (engine chỉ xét thua khi có thao tác kế tiếp).
Trạng thái run nằm trong `files/GoatPro/saves/profile_<slot>.json`, trường `journey`.

## Công cụ `tools/goat_debug.py`

Biến môi trường: `GOAT_SERIAL` (mặc định `emulator-5554`), `GOAT_PKG`, `GOAT_ADB`.

**Mở trận thử**
```
python tools/goat_debug.py start
python tools/goat_debug.py testduel --main 5053103x8,55144522x6 --lp 8000 --bot-lp 3000 \
        [--bot-deck bot_decks/x.ydk] [--extra-cdb ... --extra-script-dir ...]
python tools/goat_debug.py wait          # chờ tới lúc mình phải thao tác
python tools/goat_debug.py go first      # khi đồng xu ngửa;  go first | go second
python tools/goat_debug.py raw coin heads  # diễn lại cảnh tung đồng xu: heads | tails | first | second | end
```

**Trận Journey thật**: `journeyduel` gửi một payload `launchDuel` (định dạng ở `docs/journey/DESIGN.md` §6);
app tự sinh `run.cdb`, script biến thể và deck bot như khi trang web gọi:
```
python tools/goat_debug.py journeyduel payload.json
```

Sau khi cài lại APK, app giải nén lại `goat_data.zip` trong lúc cầu debug đã chạy. Đợi màn hình sảnh hiện hẳn
(vài giây sau `start`) rồi mới mở trận, nếu không trận có thể đọc script cũ (vd `journey_mods.lua`).

**Lá biến thể bằng tay**: `tools/journey_test_cdb.py` dựng `run.cdb` và script biến thể trên máy tính,
đẩy lên máy, có thể kèm deck bot `bot_decks/journey_test.ydk` (tiện khi chỉ đổi mod để thử 3b):
```
python tools/journey_test_cdb.py 5053103:power=500 55144522:insight=1 --bot-deck "1900000001x20,1900000002x3"
MSYS_NO_PATHCONV=1 python tools/goat_debug.py testduel --main 1900000001x20 --bot-deck bot_decks/journey_test.ydk \
        --extra-cdb /data/data/com.goatpro.classic.debug/files/GoatPro/journey/run.cdb \
        --extra-script-dir /data/data/com.goatpro.classic.debug/files/GoatPro/journey/script/
```
Trong Git Bash phải có `MSYS_NO_PATHCONV=1`, nếu không `/data/...` bị đổi thành `C:/Program Files/Git/data/...`
và trận mở ra không có biến thể.

**Đọc**
| Lệnh | Cho biết |
|---|---|
| `state` | LP, lượt, phase, mọi lá nhìn thấy (ATK/DEF hiện tại và gốc, cấp, tư thế, lệnh khả dụng, biến thể Journey) |
| `ui` | Cửa sổ đang mở, gợi ý, hộp chọn lá, lá chọn được trên sân, ô chọn được, lựa chọn hiệu ứng, mọi nút. Mỗi nút có `rect` (phần nhìn thấy); thêm `full` khi nút bị cắt và `under` khi có thứ khác nằm đè lên nút |
| `log [-n N] [-f]` | Diễn biến: rút bài, di chuyển, triệu hồi, kích hoạt, chuỗi, sát thương, hồi LP, tấn công, thắng thua, lỗi Lua |
| `peek [hand deck ...]` | Bài úp: tay của bot, thứ tự deck hai bên |
| `card <code>` | Dữ liệu và chữ trên lá (kể cả dòng `MODIFY:` của biến thể) |
| `ping` | Trạng thái ngắn: có đang chờ mình không, cửa sổ nào đang mở |

**Thao tác** (lá bài chỉ định bằng tên, mã, hoặc `hand:2` / `mzone:0`)
```
summon | mset | sset | activate | spsummon | repos <lá> [--zone N]
attack <lá tấn công> [mục tiêu]       phase bp|m2|ep
pick <lá...> [--ok]                    zone you|opp mzone|szone <seq>
yes | no | option <số hoặc chữ>        press <tên nút hoặc chữ>
click <lá> | pile grave | tap x y      respond <int>   (gửi thẳng phản hồi, dùng khi kẹt)
```

**Cheat** (chạy Lua trong engine, nên client và WindBot vẫn đồng bộ)
```
give <code> [--to hand|grave|banished|deck|field|summon|set|faceup] [--opp] [-n N]
lp you|opp <số>        win | lose
lua "GoatDebug.place(OPP,5053103); GoatDebug.setatk(GoatDebug.card(OPP,'mzone',0),100)"
```
Trong Main Phase của mình, cheat chạy ngay (phản hồi debug số 9, xem `engine/patches/ocgcore-debug-refresh.patch`).
Lúc khác, cheat chạy ở lần adjust kế tiếp của engine (tức là sau thao tác kế tiếp).
Các hàm có sẵn nằm trong `engine/debug/goat_debug.lua`. `ME` là mình, `OPP` là bot.
Hiệu ứng kích hoạt "khi được triệu hồi" (vd. modify `toll`) **không** chạy với `give --to summon` (cheat chạy ngoài
vòng xử lý trigger của engine). Muốn thử thì `give --to hand` rồi `summon`. Hiệu ứng liên tục và trạng thái vẫn đúng.

**Lobby**
```
lobby [--text]        # các phần tử bấm được và chữ trên trang
lclick "<chữ>"        # bấm theo chữ
js "<biểu thức>"      # chạy JS, trả kết quả JSON
```

**Dự phòng:** `shot [file]` (chụp màn hình), `logcat [-f]`.

**Xem giao diện và hiệu ứng trận đấu:**
- `testduel`/`journeyduel ... --ui classic|pharaoh|battle|map|table|manga --fx 0|1|2 --mat <tên ảnh>` chọn giao diện, mức hiệu ứng, sàn đấu.
- `shot file.png --burst 12 --step 2 --scale 0.5` chụp nhiều khung hình liên tiếp ngay trong trận để soi hoạt ảnh.
- `winsize <rộng> <cao>` đổi cỡ cửa sổ bản Windows; trên Android dùng `adb shell wm size` rồi `wm size reset`.
