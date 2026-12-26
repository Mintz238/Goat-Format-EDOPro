# Hành Trình (Journey) — Thiết kế kỹ thuật

Bước 0 của kế hoạch 9 bước. Thiết kế gameplay đã chốt ở tài liệu spec, không nhắc lại ở đây.
File này chỉ trả lời câu hỏi "làm như thế nào" và "khi nào thì xong".

## 1. Quy tắc làm việc

- Mọi việc Journey nằm trên nhánh `feature/journey`, tạo từ `8ad9fe7` (v1.4.3).
- **Không** dùng gì từ nhánh `backup/wip-before-journey` (Quest Board, Tutorial, Save Transfer,
  Deck Share, Deck Analytics, Practice). Lần trước phải rollback chính vì Journey bị trộn với WIP.
- Không chen việc khác vào nhánh này (phát hành, kênh Beta, sửa lỗi không liên quan).
- Mỗi bước có ít nhất một commit riêng, tiêu đề bắt đầu bằng `Journey step N:`.
- Chỉ làm bản APK, không đụng bản exe Windows.
- Build và kiểm thử trên **bản debug** (cài song song bản release, có debug bridge qua adb, xem
  `docs/debug/DEBUG_BRIDGE.md`). Bản release gọn hơn chỉ làm sau khi xong và ổn định cả 9 bước.

## 2. Hai cây mã nguồn engine

| Thư mục | Git | Vai trò |
|---|---|---|
| `android/deps/edopro/` | bị ignore | Nguồn thật để build ra file `.so` trong APK |
| `engine/edopro/` | có theo dõi | Bản lưu trong git |
| `*/subprojects/ocgcore` | bị ignore ở cả hai | Lõi luật chơi. Thay đổi được lưu dạng patch trong `engine/patches/` |

Tình trạng hiện tại (đã kiểm tra): hai cây chỉ khác nhau thật ở `gframe/drawing.cpp` và `gframe/game.cpp`
(giao diện trong trận v1.4.x nằm ở `deps`). Các file khác chỉ khác ký tự xuống dòng.

Quy tắc:
1. Commit đầu tiên của bước 2: chép `drawing.cpp` và `game.cpp` từ `deps` sang `engine/edopro`
   để hai cây giống nhau. Commit này không chứa gì của Journey.
2. Sau đó, mỗi thay đổi C++ phải áp dụng vào **cả hai** cây.
3. Kiểm tra trước mỗi commit C++ (phải không in ra gì):
   `diff -rq --strip-trailing-cr engine/edopro/gframe android/deps/edopro/gframe`
4. Thay đổi trong ocgcore: sửa trong `android/deps/edopro/subprojects/ocgcore`, rồi xuất ra
   `engine/patches/ocgcore-*.patch`. `struct OCG_Player` trong `gframe/ocgapi_types.h` phải khớp
   từng trường với ocgcore, nếu không sẽ lỗi bộ nhớ mà không có thông báo.

## 3. Luồng dữ liệu của một trận

```
React (app/src)                Java (GoatLobbyActivity)            Native (EDOPro + ocgcore)    WindBot
─────────────────              ────────────────────────            ─────────────────────────    ───────
Run state trong ProfileData
  │  launchDuel({mode:"journey",
  │    mainIds, extraIds,        ─► ghi player .ydk + bot .ydk
  │    variants[], botDeckIds,   ─► sinh run.cdb + c<code>.lua
  │    playerLp, botLp,          ─► duel_launch.json
  │    playerLpCap})                (player_lp, bot_lp, cap,
  │                                  no_check_deck, extra_cdb,
  │                                  extra_script_dir)            ─► nạp run.cdb sau DB gốc  ─► nạp cả run.cdb
  │                                                                  script dir của run trước
  │                                                                  LP riêng từng bên, trần LP
  ◄─ __onGoatDuelComplete(result) ◄─ duel_result.json ◄──────────── ghi winner, player_lp,...
cập nhật run, tự lưu
```

## 4. Lá bài cường hóa (kiến trúc chính)

Giữ hướng cũ. Lần trước rollback vì bị trộn với WIP, không phải vì hướng này sai.

### 4.1 Biến thể (variant)
- Mỗi **bộ mod khác nhau** trên cùng một lá gốc là một biến thể, có mã riêng.
  Các bản cùng lá gốc và cùng bộ mod dùng chung một mã. Lá không có mod dùng luôn mã gốc.
- Mã biến thể: `1_900_000_000 + n`. `n` đếm trong phạm vi một trận, bắt đầu từ 1.
  Phải nhỏ hơn 2^31 vì WindBot lưu mã lá bằng `int`.
- Mã chỉ có nghĩa trong trận đó. Trạng thái run lưu `{gốc, danh sách mod}` cho từng bản, **không** lưu mã.
- Mỗi lần vào trận, `run.cdb` được sinh lại, gồm biến thể của người chơi và của địch (Elite/Boss).

### 4.2 Dòng trong `run.cdb`
- Chép dòng của lá gốc từ `cards_vi.cdb` hoặc `cards_en.cdb` (theo ngôn ngữ đang dùng), rồi:
  - `id` = mã biến thể, `alias` = mã gốc. Nhờ alias, engine coi lá này **cùng tên** với lá gốc,
    nên `IsCode`, nguyên liệu Fusion và giới hạn một lần mỗi lượt theo tên đều chạy đúng.
  - Sửa thẳng `atk`, `def` và `level` (Cách A: đổi chỉ số gốc).
  - `desc` = mô tả gốc + dòng `MODIFY: ...` (mỗi mod một dòng, viết theo ngôn ngữ đang dùng).
- Vì mã biến thể cách mã gốc rất xa (không thuộc khoảng ±10 dành cho lá khác hình),
  ocgcore sẽ tìm `c<mã biến thể>.lua` trong thư mục script của run.

### 4.3 Script của biến thể (do Java sinh, mỗi file vài dòng)
```lua
-- Journey variant (generated)
local s,id=GetID()
Duel.LoadScript("journey_mods.lua")
Journey.Variant(s,<gốc>,{{"power",500},{"insight",1}})
```
`Journey.Variant` nạp script lá gốc bằng `Duel.LoadCardScript` (script gốc chạy với `id` = mã gốc),
chép các trường tĩnh của lá gốc (`listed_names`, `material`...) sang bảng của biến thể,
rồi đặt `initial_effect` gọi `Journey.Apply`. Lá Normal không có script gốc, nên chỉ có mod.
Lưu ý: `GetOriginalCode()` của biến thể trả về mã biến thể. Lá nào dựa vào `IsOriginalCode`
có thể chạy sai. Ít gặp; xử lý từng trường hợp khi kiểm thử.

### 4.4 Thư viện `journey_mods.lua` (bước 3)
Mã nguồn ở `engine/journey/journey_mods.lua` (vì `engine/runtime/` bị ignore).
`tools/prepare_android_assets.py` đóng gói nó thành `script/journey_mods.lua` trong `goat_data.zip`.
`Journey.Apply(c, base, mods)` làm các việc sau:
1. Tạm thay `Card.RegisterEffect` để ghi lại các effect mà `base.initial_effect(c)` đăng ký.
2. Gọi `base.initial_effect(c)`.
3. Mod **chỉ số** (power, armor, lighten): không làm gì, vì đã nằm trong `run.cdb`.
4. Mod **"sau khi lá này giải quyết"** (Phép/Bẫy): bọc `operation` của mọi effect `EFFECT_TYPE_ACTIVATE`
   đã ghi lại. Operation mới chạy operation gốc rồi mới chạy phần thưởng.
   Nếu lá bị vô hiệu, operation không được gọi, nên phần thưởng tự mất. Không cần kiểm tra riêng.
5. Mod **kích hoạt / liên tục** (heal_on_summon, slayer, legacy, sturdy, upkeep, forge...):
   đăng ký effect mới trên `c`.
6. "Bạn" là người đang điều khiển (`tp` / `e:GetHandlerPlayer()`).

Nguyên tắc để WindBot và người chơi không phải trả lời câu hỏi mới:
- Mod có lợi dùng **trigger bắt buộc** (`EFFECT_TYPE_TRIGGER_F`).
- Mod **không bao giờ bắt chọn lá** (bước 7b). Hiệu ứng nhắm 1 lá thì lá đó được chọn ngẫu nhiên
  (`Group.RandomSelect`), ví dụ `rally` (+ATK cho 1 quái ngửa ngẫu nhiên) và `muster` (lấy ngẫu nhiên quái Normal từ Deck).
- Khi hai trigger của cùng một lá xảy ra cùng lúc (vd `heal_on_summon` + `impact`), engine hỏi thứ tự như
  luật thường. Tên hiệu ứng lấy từ `str<i>` của dòng biến thể trong `run.cdb` (i = vị trí mod trong danh sách),
  Java ghi các dòng `lines` vào đó. Script gốc vẫn đọc chuỗi của nó theo mã gốc nên không bị ảnh hưởng.

Ghi chú khi cài từng mod (bước 3b, đã thử cả 20 mod không phải chỉ số trên máy thật):
- `recycle`: `IsAbleToDeck()` trả false khi lá còn đang chờ vào Mộ, nên gọi `CancelToGrave()` rồi
  `SendtoDeck`; nếu không trả được thì `CancelToGrave(false)` để lá vào Mộ như thường. Luôn chạy sau cùng.
- `steadfast`: thêm `EFFECT_FLAG_CANNOT_INACTIVATE` (giữ nguyên `flag2`). Trong ocgcore này
  `Duel.IsChainNegatable` luôn trả true, nên đối thủ **vẫn kích hoạt được** lá vô hiệu (vd Seven Tools, vẫn trả
  1000 LP) nhưng `NegateActivation` thất bại và lá của mình vẫn giải quyết. Đúng luật EDOPro hiện hành.
- Phần thưởng rút bài không bao giờ bắt rút quá số lá còn trong Deck (không gây thua vì hết bài).
- `retaliate`: chỉ tính khi lá bị phá trên sân bởi hiệu ứng của đối thủ (`rp` khác người điều khiển trước đó).
- `upkeep`: trigger bắt buộc ở Standby của người điều khiển, lá phải ngửa.

### 4.5 WindBot (bước 4)
Executor của WindBot thường so sánh `card.Id == CardId.X`, và với biến thể thì phép so sánh này sai.
Cách xử lý (đã làm): trong `engine/windbot/ExecutorBase/Game/ClientCard.cs`, `SetId` với mã ≥ 1_900_000_000
đặt `Id` = mã gốc (alias trong `run.cdb`) và giữ mã thật ở `VariantId`. `Data` là dòng của biến thể,
còn chỉ số trên sân (ATK...) đọc từ engine, nên bot thấy đúng chỉ số đã cường hóa. Mọi mã lá engine gửi
cho bot đều đi qua `SetId` hoặc constructor của `ClientCard`. Nếu bot thiếu dòng biến thể, `Id` lấy
từ `QUERY_ALIAS` (engine trả mã gốc). Nguyên liệu Xyz (`Overlays`) cũng lưu mã gốc.

Bot phải đọc được `run.cdb`: `GoatWindBotRunner` truyền mọi DB đã đăng ký trong `DbPath`, ngăn bởi `|`,
và `Program.InitDatas` tách ra. Trước bước 4 bot chỉ nhận DB đầu tiên.

Build: `WindBotAndroid.dll` là `dotnet build engine/windbot/net8/WindBotAndroid.csproj -c Release -r win-x64`.
DLL này giống nhau cho mọi ABI. `tools/prepare_android_assets.py` tự build rồi chép vào
`android_stage/wb_trim_*` trước khi đóng gói `windbot_*.zip`. Phần runtime .NET quanh nó đã bị **trim**
theo đúng các hàm bot đang dùng. **Từ v1.7.3** `prepare_android_assets.py` publish lại (trim) runtime theo dll hiện tại mỗi lần
đóng gói và chạy `tools/windbot_refcheck` (chặn build nếu bot tham chiếu kiểu/hàm mà runtime đóng gói thiếu).
Trước đó (v1.7.1) runtime cũ + code mới làm bot sập giữa trận trên điện thoại (`StringComparison`, `Enumerable.Take`),
người chơi thấy "Mất kết nối" và được tính thắng. Runtime KHÔNG trim thì bot thoát im lặng lúc khởi động. Hàm chỉ gọi
bằng reflection thì refcheck không thấy.
Bản debug giải nén lại runtime WindBot mỗi lần cài lại (giống `goat_data.zip`).

## 5. Thay đổi engine (bước 2)

Lấy commit cũ `4572bd9` làm mẫu (vẫn còn trong reflog) nhưng **không cherry-pick**, vì commit đó trộn code WIP.

| Mục | Vị trí |
|---|---|
| Trường mới trong `duel_launch.json`: `player_lp`, `bot_lp`, `player_lp_cap`, `no_check_deck`, `extra_cdb`, `extra_script_dir` | `campaign_mode.h/.cpp` |
| LP riêng từng bên khi tạo trận (xác định ai là người chơi kể cả khi đổi chỗ), gửi LP từng bên trong `MSG_START` | `generic_duel.cpp` |
| Trần LP: hồi máu không vượt `lpCap` | patch ocgcore (`operations.cpp`, `field.h`, `ocgapi_types.h`) + `gframe/ocgapi_types.h` |
| Bỏ kiểm tra deck: banlist, số bản, kích thước (main 1-999, extra 0-999) | `duelclient.cpp` |
| Nạp `extra_cdb` sau DB gốc và đăng ký cho WindBot | `data_handler.cpp` |
| `extra_script_dir` được tìm trước | `game.cpp` (`PopulateResourcesDirectories`) |
| Thanh LP chia tỉ lệ theo LP ban đầu của từng bên | `game.h`, `duelclient.cpp`, `drawing.cpp` |
| Lá biến thể (mã ≥ 1_900_000_000) dùng ảnh của lá gốc | `image_manager.cpp` (`GetTextureCard`) |

Trận chiến dịch thường không gửi các trường mới, nên giữ nguyên hành vi cũ.
Patch ocgcore cũ (`7f1f5f2`, `46bf2ee`) chỉ chứa Journey và dùng lại được.

## 6. Cầu nối Java (bước 5)

`launchDuel` với `mode:"journey"` (đã làm ở 5a, `GoatLobbyActivity.prepareJourneyDuel`):

```json
{ "mode": "journey", "mainIds": [1900000001, 1900000001, 55144522, ...], "extraIds": [],
  "variants": [ { "code": 1900000001, "base": 5053103,
                  "mods": [["power", 500]], "lines": ["MODIFY: Might — +500 ATK."],
                  "stats": { "atk": 500, "def": 0, "level": 0 } } ],
  "botDeckIds": { "main": [...], "extra": [...] },
  "playerLp": 8000, "botLp": 3000, "playerLpCap": 8000 }
```
- **Trang web gán mã biến thể** (1900000001, 1900000002...) vì nó dựng danh sách deck của cả hai bên.
  Java kiểm tra mã > 1_900_000_000 và mã gốc tồn tại, sai thì báo trận lỗi (`winner: surrender`).
- **Trang web viết sẵn các dòng `MODIFY:`** (theo ngôn ngữ đang dùng, từ `modifiers.json`), **mỗi mod một dòng,
  cùng thứ tự với `mods`**. Dòng thứ i còn được ghi vào `str<i>` làm tên hiệu ứng của mod (mục 4.4).
  Java không đọc `data/journey/` (thư mục này không có trên máy).
- Java xóa rồi ghi lại `goatDir/journey/`:
  - `bot.ydk` từ `botDeckIds` (không dùng file trong `bot_decks/`).
  - `run.cdb`: `ATTACH` `cards_{lang}.cdb`, tạo bảng `datas`/`texts` bằng đúng câu `CREATE` của DB gốc,
    chép dòng gốc rồi đổi `id`/`alias`. `stats` (trang web cộng sẵn mọi mod chỉ số, bước 7b) cộng vào ATK/DEF
    (tối thiểu 0, bỏ qua ATK/DEF `?`) và byte thấp của `level` (1..12). Payload không có `stats` (payload thử viết tay)
    thì dùng cách cũ theo id: `power`/`armor`/`lighten`. Các dòng `lines` nối vào cuối `desc`.
  - `script/c<mã>.lua` như mục 4.3.
- Đặt `no_check_deck=true`, `auto_save_replay=false`, `extra_cdb`, `extra_script_dir`.
  Replay cần `run.cdb` của đúng trận đó, nên sẽ không xem lại được.
- `duel_result.json` đã có `player_lp`. React dùng giá trị này để mang LP sang trận sau.
- Thử từ máy tính: `python tools/goat_debug.py journeyduel <payload.json>` (xem `docs/debug/DEBUG_BRIDGE.md`).

## 7. Logic run và lưu (bước 6)

- Trạng thái run là một trường mới `journey` trong `ProfileData`, lưu bằng `goatAPI.saveProfile` như hiện nay.
  Tự lưu sau mỗi bước.
- Trước khi gọi `launchDuel`, ghi `journey.pendingDuel = true`. Nếu mở lại app mà cờ này vẫn còn,
  trận bị ngắt giữa chừng: lần đầu trong run được đấu lại trận đó từ đầu (`rescuedAt`), từ lần thứ hai là thua,
  tức là mất cả run (v2.7.0). Tự thoát trận thì engine có ghi kết quả (`window_closed`), nên vẫn thua ngay.
- Toàn bộ logic thuần (bản đồ, phần thưởng, kinh tế, LP địch theo tầng) đặt trong `app/src/journey/`,
  không phụ thuộc React, để viết test được.
- Dữ liệu tĩnh: `data/journey/*.json`. Commit cũ `a432eaf` chỉ thêm file mới, nên cherry-pick nguyên được ở bước 1.
- Giao diện tự tính chi tiết lá (chỉ số mới + các dòng `MODIFY:`) từ `catalog.json` và danh sách mod,
  không đọc `run.cdb`.

Đã làm (bước 6), trong `app/src/journey/`:

| File | Nội dung |
|---|---|
| `types.ts` | Kiểu dữ liệu tĩnh và trạng thái run (`JourneyRun`, `JourneyProfile` = `ProfileData.journey`) |
| `rng.ts` | RNG có seed (mulberry32). Trạng thái RNG lưu trong run, nên tải lại vẫn ra đúng kết quả |
| `cards.ts` | Mod hợp với lá nào, hạng mod/lá, nâng cấp, chỉ số sau mod và dòng `MODIFY:` |
| `map.ts` | Sinh bản đồ, các điểm đi tiếp được |
| `rewards.ts` | Độ giống deck mẫu, phần thưởng, hàng trong shop, gói Fusion/Nghi thức |
| `enemies.ts` | LP địch, chọn kẻ địch, bộ bài theo tầng, lá cường hóa của Elite/Boss |
| `run.ts` | Máy trạng thái của run, payload `launchDuel`, kỷ lục |
| `load.ts` / `data.ts` | Dựng `JourneyData`. `data.ts` import thẳng `data/journey/*.json` vào bundle (Vite `server.fs.allow`) |

Test: `npm run test:journey` trong `app/` (dùng `node --test`, Node 24 chạy thẳng TypeScript, không cần thêm gói).
Vì vậy code trong `src/journey/` import bằng đuôi `.ts` và dùng `import type` cho kiểu.

Cách dùng: mỗi hành động là hàm thuần `(run, data, ...) => run mới` (không sửa run cũ), giao diện lưu ngay kết quả.
`run.screen` cho biết đang ở màn nào: `map`, `duel`, `reward`, `rest`, `shop`, `fusion_shop`, `event`, `over`.
Trước khi gọi `launchDuel`: `markDuelStarted` rồi lưu. Khi mở app: `resolveAbandonedDuel`.
Lưu vào profile bằng `commitRun(profile.journey, run)`, nó cộng kỷ lục đúng một lần khi run kết thúc;
`commitRun(..., null)` đóng run (bỏ run đang dở = thua).

Các quyết định chi tiết (spec không nói rõ):
- Bộ bài của run là danh sách từng bản (`{base, mods}`); Main/Extra tách theo loại lá lúc vào trận.
  Main Deck phải còn ít nhất 1 lá (giới hạn của engine) khi loại bỏ lá.
- Mod lưu `{id, lv}`, `lv` là chỉ số trong `levels` của `modifiers.json`, bốc một lần khi mod được gắn và không đổi nữa.
  Payload gửi giá trị `v` của mức đó.
- Hạng của `lighten` là A nếu làm giảm số lá phải hiến tế (5-6 sao cần 1, 7+ cần 2). Hạng của lá = mod cao nhất.
- Phần thưởng: mỗi lá có đúng 1 mod, lấy từ Main Deck của deck mẫu, không lấy lá Extra Deck (Fusion đến từ shop
  Fusion), 3 lá khác tên nhau. Nếu lá không có mod đúng hạng đã quay thì lấy hạng thấp gần nhất, rồi hạng cao hơn.
  "Đầu run chọn ngẫu nhiên" = khi chưa lấy lá thưởng/mua lá nào (`picks = 0`).
  Có `skipReward` nếu giao diện muốn cho bỏ qua.
- Không có nâng cấp (bước 7b). "Thêm modify" (Nghỉ, shop, sự kiện) xem mục "Bước 7b" bên dưới.
- Shop: 5 lá từ 6 deck mẫu giống nhất, hạng quay theo tỉ lệ `event`, không bán hạng S, mỗi lá mua được 2 bản
  (`copies_per_pick`). Loại bỏ lá: 1 lần mỗi lần ghé. Hồi LP: mua nhiều lần được, không quá trần.
- Shop Fusion: 2 gói ngẫu nhiên trong cả Fusion lẫn Nghi thức; mỗi gói thêm 1 bản mỗi lá, không mod.
- Bản đồ: tầng có ≥2 điểm và cho phép ≥2 loại thì không bao giờ toàn một loại.
- Địch Elite/Boss: chọn `count` lá khác nhau (lá ace trước), mỗi lá 1 mod, mọi bản của lá đó cùng mod.
  Kẻ địch không lặp lại trong một run khi pool còn người khác. Sự kiện cũng vậy.
- Thắng trận ở tầng cuối = thắng run (không có phần thưởng). Thua hay `surrender` = mất run.
- Sự kiện: lựa chọn mất LP chỉ chọn được khi LP lớn hơn số mất; cược cần đủ vàng.
- Sự kiện (`data/journey/events.json`, viết tay, 47 sự kiện): mỗi lựa chọn có `effect`, các trường nằm ở `EventEffect` (`types.ts`).
  Ngoài thưởng/phạt cũ có: `cost_gold`, `max_lp` (±, không xuống dưới 1000), `lose_cards` (mất lá ngẫu nhiên), `debuff_random`,
  `cleanse_card` (chọn lá để gỡ debuff), `transform_card` (chọn lá, đổi thành lá ngẫu nhiên theo hướng bộ bài, có modify),
  `mod_tier` (hạng của modify do `add_mod_*` đưa ra), `env_random` / `harm_random` (ấn ký ngẫu nhiên, không gồm ấn ký `narrow` và cả sân, xem mục bên dưới),
  `env_choose` (chọn 1 trong 3 ấn ký từ hạng tối thiểu, màn `env_pick` với `source: 'event'`), `env_cleanse`, `env_upgrade`, `env_lose`,
  `bundle` (gói Fusion/Nghi thức miễn phí) và `chance` (`pct` % thắng, `win`/`lose` là hai hiệu ứng, chỉ gồm hiệu ứng không cần người chơi chọn).
  Một sự kiện có thể có `requires` (`harm`, `debuff`, `env`, `hurt`) và `from_floor`; chỉ gặp khi run thỏa. Mỗi sự kiện luôn có ít nhất một
  lựa chọn không bao giờ bị khóa (test kiểm tra với run không có gì). Lựa chọn bị khóa vẫn hiện, ghi lý do (`blocked`).
  Ấn ký `narrow` (thuộc tính/chủng tộc) chỉ người chơi tự chọn mới có; địch và quà ngẫu nhiên không bốc chúng.

### Ấn ký: làm lại ngày 2026-12-13

Người dùng chốt (bộ nhớ `journey-sigil-rework`). Hai vấn đề: ấn ký cả sân yếu hơn hẳn ấn ký một bên,
còn ấn ký hẹp (thuộc tính/chủng tộc) khó dùng nên không ai chọn.

- **Ấn ký cả sân F01–F12**: giá trị tăng khoảng 25%, vẫn áp cho cả hai bên. Người chơi chỉ nhận được qua sự kiện riêng
  (`field_event.share_of_events` = 15% số điểm `?`): mời 1 ấn ký cả sân ngẫu nhiên miễn phí, hạng theo tầng, nhận hoặc bỏ
  (màn `env_pick` với `source: 'field'`). Không còn ở lúc bắt đầu, thưởng Elite, shop, bàn thờ, lời nguyền, quà ngẫu nhiên.
  Địch vẫn bốc được; địch có ≥1 ấn ký cả sân thì được thêm đúng 1 ấn ký ngẫu nhiên nữa (`enemyEnv`).
- **Ấn ký hẹp B34–B46**: chỉ tăng công hoặc chỉ tăng thủ = 2.5 lần Nhuệ khí (250/500/750/1250); tăng cả hai = 1.5 lần
  (150/300/450/750). Công: B36 LỬA, B39 GIÓ, B42 Rồng, B43 Ác quỷ, B45 Thú + Thú chiến binh. Thủ: B37 THỦY, B38 ĐẤT,
  B44 Máy, B41 Pháp sư. Cả hai: B34 TỐI, B35 SÁNG, B40 Chiến binh, B46 Xác sống. Tỉ lệ ra giảm còn 60% (`narrow_weight`).
  Giá trị chốt đồng loạt theo quyết định của người dùng, không chỉnh riêng theo deck.
- **Pool** (`env.ts`): `broadPoolIds` cho địch (gồm cả sân, không hẹp, không `player_only`); `playerPoolIds` cho người chơi
  (không cả sân, bỏ ấn ký `unique` đã có); `giftPoolIds` = pool người chơi trừ ấn ký hẹp. `rollEnvs` quay hạng trước rồi bốc
  có trọng số (`weight`) trong các ấn ký hợp hạng đó; ấn ký `only_tier` chỉ ra khi quay trúng đúng hạng.
- **Ấn ký mới, chỉ người chơi**:
  - B49 Tôi luyện (chỉ Huyền thoại): đầu mỗi trận, 1 lá ngẫu nhiên trong bộ bài nhận vĩnh viễn 1 modify ngẫu nhiên
    (tỉ lệ hạng như ở Nghỉ, `mod_offers.tier_rates`); 2 bản = 2 lá; không báo. Làm trong `openDuel` (TS, lưu vào run).
  - B50 Di sản (chỉ Huyền thoại, unique): khi một lá của bạn xuống mộ, mọi bản cùng tên còn lại (Deck/tay/sân) nhận
    1 modify ngẫu nhiên trong trận này, không giới hạn.
  - B51 Phước lành: lá rút đầu tiên mỗi lượt nhận 1 modify ngẫu nhiên trong trận này; hạng ấn ký = hạng modify cao nhất
    (`combine: "max"`, `value_names` C/B/A/S).
  - B52 Thợ rèn (chỉ Cực hiếm, unique): khi thêm modify, mời 4 lựa chọn thay vì 3, hạng +1 khi được.
  - Trọng số: B49/B50 là 4, B52 là 3 (để ấn ký chỉ một hạng không bị quá hiếm).
- **Sự kiện thử thách** (`trial`, 10% số điểm `?` từ tầng 3, tối đa 1 lần mỗi run): tùy chọn đánh một trận mạnh như Elite.
  Thắng thì chọn 5 lá Exodia, 500 vàng, hoặc 1 ấn ký Cực hiếm ngẫu nhiên (màn `trial` → `duel` có `trial` → `trial_reward`).
- **Modify lúc trận đang diễn ra (B50/B51)**: TS bốc trước hàng đợi modify cho từng nhóm lá (`runtimeModData`, RNG riêng theo
  seed + tầng + số trận, tối đa 8 mỗi nhóm, kiểm tra hợp lá/luật S/không trùng bằng `rollSharedMod`). Mỗi modify thành một
  biến thể "giữ chỗ" ẩn (chỉ số 0, `str1` = chữ của modify). Lá luật nhận thêm `data` là dãy số nguyên phẳng, mỗi nhóm:
  `[số lá, mã lá..., số modify, mã giữ chỗ...]`; Java ghi nó sau giá trị trong dòng luật (`writeJourneyRules`).
  Lua `J.Grant(tc, holder)` (`journey_mods.lua`) nạp metatable của lá giữ chỗ rồi đăng ký hiệu ứng lúc chạy: modify chỉ số
  thành hiệu ứng UPDATE, `J.AFTER` bọc hiệu ứng kích hoạt, `J.CARD` gọi hàm riêng, và gắn gợi ý trên lá bằng flag effect
  `EFFECT_FLAG_CLIENT_HINT`. B51 tự đếm lượt (`count limit` của EVENT_DRAW không chặn được), bắt đầu từ lượt 0 để tay đầu trận
  không nhận gì (app nạp lá luật trước lần rút tay đầu; sim thì nạp sau, nên sim không bắt được trường hợp này).
  Điện thoại không có tooltip khi rê chuột, nên client (`Game::ShowJourneyGrantedMods`, gọi khi chạm lá ở tay/sân trong
  trận Journey) lấy mã lá giữ chỗ từ gợi ý (`value >> 20`, như `DataManager::GetDesc`), đọc dòng U+E000+hạng trong chữ của nó
  và thêm vào ô MODIFY của bảng thông tin, sau các modify gốc của lá (`cardInfoBaseMods`).
- Giới hạn đã biết: công/thủ do modify lúc chạy chỉ thấy khi lá ở trên sân (ngoài sân engine trả chỉ số gốc). Bộ bài đầu run
  ít lá trùng tên nên B50 yếu lúc đầu.
- Hoãn theo người dùng: modify nhân bản quái (Triệu hồi Thường ngửa → thêm bản sao biến mất như Token) và modify phép/bẫy
  "dùng lần nữa trên cùng mục tiêu" (hiệu ứng ×2 khi ở trên sân, trả giá một lần).
- Kiểm thử: `app/test/journey/sigils.test.ts`; sim `tools/journey_sim`: `tests_env.py` (ấn ký hẹp, B50/B51),
  `tests_grant.py` + `gen_grants.ts` (cấp lúc chạy cho mọi modify buff), `fuzz.py N runtime`, `fuzz_cards.py` (từng lá trong kho, chơi ngẫu nhiên).

### Ấn ký và modify theo vàng (2026-12-13, sau v1.10.0)

Người dùng chốt (bộ nhớ `journey-gold-sigils`). Tất cả chỉ người chơi có (`player_only`); địch không có vàng.

- B53 Thế lực đồng tiền: quái của bạn trên sân +25/50/75/100 công cho mỗi 100 vàng lúc vào trận, không trần.
  B57 Giáp vàng: đầu trận hồi 50/100/150/250 LP mỗi 100 vàng, không quá máu tối đa (`duelStartLp`, payload `playerLp`).
  Hai ấn ký này có `per_gold`: `ruleCards(..., gold)` gửi tổng cho trận và dùng chữ `text_*_duel` (`{v}` tổng, `{g}` số vàng).
- B54 Lãi suất (+5/8/12/20% vàng đang có) và B55 Thợ săn tiền thưởng (2/4/6/10% `damage_dealt`) tính trong `applyDuelResult`
  khi thắng, cùng vàng trận và vàng của Kẻ cướp; `run.lastGold` giữ từng phần để màn kế tiếp hiện dòng "+N vàng (...)".
- B56 Tiền chuộc mạng (chỉ hạng Cực hiếm, unique): lần thua thật đầu tiên (`bot`/`draw`, không tính bỏ cuộc) mà còn ≥300 vàng:
  mất hết vàng, LP = 1, ấn ký bị gỡ và `ransomUsed` (pool coi như vẫn sở hữu nên không mời lại). Màn `ransom`; điểm đó coi như
  đã qua, không thưởng; riêng trùm tầng cuối thì phải đấu lại (`retry`).
- Modify `gold_atk` (Lá Vàng, +25/50/75/100 ATK mỗi 100 vàng) và `robber` (Kẻ Cướp, phá quái đối thủ trong chiến đấu:
  +15/25/40/60 vàng sau trận), định nghĩa trong `tools/build_journey_data.py`. Địch không bao giờ nhận (`rollNewMod(..., enemy)`).
  `gold_atk` được gửi tổng theo vàng (`duelModValue`), Lua cộng ATK khi ở sân, dòng modify ghi "(hiện +N ATK)".
- Đường báo vàng từ trận: Lua `Debug.Message("JOURNEY_GOLD n")` → `Game::MessageHandler` chặn dòng đó (không hiện),
  `CampaignMode::AddJourneyGold` (atomic) → kết quả trận có `gold_earned` → `DuelOutcome.gold_earned`.
- Thanh máu trong trận: phía người chơi chia theo máu tối đa của run (`player_lp_cap`), chữ "LP (NN%)" (`drawing.cpp`).
- Kiểm thử: `app/test/journey/gold.test.ts`, sim `tools/journey_sim/tests_gold.py`.

### Nhịp trận và đốt máu (2026-12-13, sau v1.11.0)

Mục tiêu người dùng đặt: một trận Journey kết thúc trong khoảng 20 lượt tổng (mỗi bên ~10 lượt).

**Công cụ đo:** `tools/journey_sim/gen_runs.ts` tự chơi cả run (đi bản đồ, chọn thưởng ngẫu nhiên, nghỉ/mua LP/mod) và xuất payload của mọi trận gặp trên đường. `tools/journey_sim/pace.py run|report` cho hai WindBot đánh các trận đó trên PC (wbhost.exe nhận thêm `lpc`, `rulecard`, `rule`, in dòng `STATS`). Cả hai bên đều là bot nên số lượt tuyệt đối là của bot.

**Nguyên nhân tìm được (30 run, 462 trận, `pace_data/base.jsonl`):**
- Strings và Paradox là bộ khóa tấn công (Messenger of Peace, Gravity Bind, Level Limit - Area B, Labyrinth Wall): hai bên gần như không tấn công. Phần lớn các trận chạm 60 lượt là của hai Elite này.
- LP địch: Elite ×1.5 và Boss ×2 (Boss tầng 24 có 31.600 LP), trong khi sát thương mỗi lượt chỉ khoảng 2.500–3.000.
- Đốt máu chỉ chiếm 9% tổng sát thương: giá trị cố định (100–350 LP) không theo kịp LP địch ở tầng cao.
- Ấn ký giảm sát thương của địch (B03, F06, B22) và Mắt ngàn năm của Pegasus (S23) làm trận kéo dài.
- WindBot chỉ úp quái Lật nằm trong một danh sách cố định, nên các quái lật khác (Hane-Hane, Penguin Soldier, Castle of Dark Illusions, ...) bị triệu hồi mặt ngửa.

**Thay đổi:**
- Đốt máu theo lượt tính theo % LP lúc vào trận của mục tiêu (Lua: biến toàn cục `JOURNEY_START_LP`, ghi lúc script nạp): B02 Tàn lửa 4/6/8/10%, F09 Sấm sét 3/4/6/8% (mỗi người theo LP của mình), S24 Trò chơi bóng tối 3/4/5/7%, modify Hoàng Hôn C3/B5%, Thu Thuế B3/A5%.
- LP địch: `per_floor` 600→500, `elite_mult` 1.5→1.35, `boss_mult` 2→1.6. `enemy_lp_factor` thêm F06, B22 và hệ số 0.9→0.8.
- Bộ bài riêng cho Journey (`JOURNEY_DECK_EDITS` trong build_journey_data.py, Chiến dịch giữ nguyên): Strings và Paradox giữ 1 lá mỗi loại khóa, thêm quái đánh và MST/Fissure. `lp_factor` theo địch: Strings 0.8, Pegasus 0.9.
- S16 Chất nhờn 300–900 → 200–600; S23 Mắt ngàn năm 500–1500 → 300–1000; B22 Khiên khai trận 3/5/7/10 → 2/3/4/6 lượt.
- WindBot úp mọi quái Lật cấp 4 trở xuống (`IsSetFlip` trong GoatBaseExecutor.cs).

### Mở pack khởi đầu (2026-12-13, sau v1.11.0)

Bộ bài khởi đầu cố định 25 lá bị bỏ. Người chơi tự tạo bộ bài bằng cách mở pack, rồi mới chọn ấn ký.

**Luật** (`economy.json` → `start_packs`):
- 5 lần (`rounds`). Mỗi lần có 3 pack khác nhau (`choices`) rút ngẫu nhiên từ 12 pack, người chơi mở 1.
- Trước khi mở, mỗi pack hiện tên, chủ đề và mọi lá có thể ra (14 quái + 8 phép/bẫy).
- Mở pack được 5 lá khác nhau (`cards`), mỗi lá 1 bản, nên đủ 25 lá sau 5 lần.
- Pack thứ 5 (`mod_round`): cả 5 lá đều có 1 modify ngẫu nhiên. Bậc theo `mod_rates` C50/B35/A15/S0. Nếu lá không nhận được mod của bậc đã quay, thử bậc thấp hơn.
- Pack không chia theo quái/phép/bẫy. Mỗi pack trộn cả ba quanh một chủ đề, người chơi tự cân bằng bộ bài.
- Lá trong pack không tính vào `stats.cardsAdded`.

**Pack** (`data/journey/packs.json`, sinh bởi `build_packs()` trong build_journey_data.py): 12 chủ đề theo Tộc (Long tộc, Chiến binh, Pháp sư, Ác ma, Cỗ máy, Dã thú, Biển cả, Côn trùng & Cây cỏ, Thiên thần, Xác sống, Bầu trời, Đá & Lửa).
- Quái: cấp 1–4, Main Deck, không giới hạn trong Goat. Ưu tiên lá được deck mẫu dùng nhiều, rồi ATK cao.
- Phép/bẫy: lấy từ các deck mẫu có ít nhất 30% quái thuộc tộc của pack. Thiếu thì bù bằng lá dùng nhiều nhất.
- Mọi lá phải trung tính, dùng được trong bất kỳ bộ bài nào tạo từ pack (`neutral_card()`). Bị loại:
  - lá nhắc tên lá khác (trừ Token và chính nó);
  - quái không triệu hồi thường được;
  - phép/bẫy chỉ dùng cho một tộc (trừ Field Spell);
  - lá trong `PACK_ST_SKIP` / `PACK_MON_SKIP`: khóa trận (Messenger of Peace, Gravity Bind, ...), điểm trừ nặng (The Immortal of Thunder, Bistro Butcher, ...), hoặc quá tình huống.

**Liên kết theo tộc (2026-12-14):**
- Từ lần 2, luôn có 1 trong 3 pack là tộc đã mở nhiều nhất (bằng nhau thì rút ngẫu nhiên). Mở lại cùng pack có thể ra quá 3 bản của 1 lá (Hành Trình không giới hạn số bản).
- Mỗi pack có một ấn ký tộc (`sigil` trong packs.json). 5 ấn ký mới: B65 Triều dâng (Thủy tộc/Cá/Hải Long), B66 Bầy đàn (Côn Trùng/Thực Vật/Bò Sát), B67 Thánh ân (Thiên Thần), B68 Trời cao (Điểu Thú/Lôi), B69 Nham thạch (Đá/Hỏa/Khủng Long).
- Đủ 3 pack một tộc: tặng ấn ký của tộc đó (bậc Thường), ngoài ấn ký tự chọn; đủ 5 pack: bậc Cực hiếm (`start_packs.bonus`).
- Ấn ký hẹp ở lần chọn đầu gần như không xuất hiện ngẫu nhiên, tỉ lệ tăng theo số pack cùng tộc (ấn ký thuộc tính: theo tỉ lệ quái cùng thuộc tính trong bộ bài) — `environments.json` `start_narrow`. Đo 20.000 lượt chọn pack ngẫu nhiên: có ấn ký hẹp 14% (trước đây khoảng 33%), ấn ký tộc khi mở 0/1/2 pack của tộc: 0,1% / 2% / 15%. Người chọn ngẫu nhiên vẫn đủ 3 pack một tộc ở 44% lượt.
- Pack trộn thêm lá "keo dán" (`PACK_GLUE`): 1 lá kéo quái + trang bị theo tộc, hoặc 2 lá phép theo tộc. Lá này chỉ cần dùng được với chính pack đó; script kiểm tra mỗi lá kéo quái có ít nhất 3 mục tiêu.
- Thanh tiến trình trên màn chọn pack (`PackProgress`): 1/3 → 3/5 (đổi màu) → 5/5.

**Code:**
- Màn mới `start_pack` (`round`, `offers`, `opened`, `openedIndex`).
- `R.packOpen(run, data, i)`, rồi `R.packNext(run, data)`. Sau lần cuối sẽ sang `start_env`.
- Giao diện giống Quầy Mở Pack: 3 pack vẽ bằng CSS (`PackArt` trong JourneyView.tsx: màu theo chủ đề, ảnh lá quái ATK cao nhất của pack). Chạm vào pack để xem 22 lá. Bấm "Chọn pack" thì 5 lá hiện ngửa ngay (không có bước lật bài), rồi "Tiếp tục".
- Test cũ dùng `plainRun()` (bộ bài khởi đầu cũ) trong `app/test/journey/helper.ts`.
- `gen_payloads.ts` và `gen_runs.ts` mở pack ngẫu nhiên.

**Pace lab** (tag `packs`, 473 trận, bot chọn pack ngẫu nhiên), so với bộ bài khởi đầu cũ (`after2`):
- Trung bình 12.8 lượt (cũ 12.1). Quá 20 lượt: 12% (cũ 11%).
- Tỉ lệ thắng của bên người chơi: 53% (cũ 64%). Tầng 1–5: 59% (cũ 87%).
- Nguyên nhân: deck ngẫu nhiên lệch hơn. Người thật chọn pack có chủ đích nên sẽ cao hơn. Cần xem lại nếu playtest thấy đầu run quá khó.

### Ấn ký và modify cho lối chơi thủ và Phép/Bẫy (2026-12-13)

Người dùng nhận xét: ấn ký và modify gần như chỉ tăng công, không có cái nào tăng thủ hay liên quan đến việc Phép/Bẫy giải quyết. Lý do: đợt cân bằng 1 đã gỡ mọi modify chỉ tăng thủ (Giáp Dày, Tường Thành, Gia Cố, ...) vì đo thấy không giúp thắng. Đợt này cho thủ có việc để làm: tấn công bằng thủ, đổi thủ thành công, đứng vững ở thế thủ.

**Ấn ký** (environments.json, journey_env.lua):

| Id | Tên | Giá trị C/B/A/S | Hiệu ứng |
|---|---|---|---|
| B58 | Khiên thép | chỉ bậc B, duy nhất, chỉ người chơi | Quái thế thủ mặt ngửa tấn công được, dùng thủ để tính sát thương (`EFFECT_DEFENSE_ATTACK`) |
| B59 | Tường gai | 200/300/450/700 | Trước khi tính sát thương, quái đánh vào quái thế thủ của chủ ấn ký mất v công vĩnh viễn |
| B60 | Thành trì | 300/500/700/1000 | Quái thế thủ +v thủ; quái được lật mặt ngửa +v công đến hết lượt |
| B61 | Mai phục | 1/1/2/3 | Đầu trận úp v Bẫy ngẫu nhiên từ Deck |
| B62 | Vang vọng | 1/1/2/3 | Mỗi lượt v lần, Phép giải quyết xong: 1 quái ngửa ngẫu nhiên +500 công/thủ |
| B63 | Bẫy nổ | 2/3/4/6% | Mỗi Bẫy giải quyết xong: đối thủ mất v% LP lúc vào trận |
| B64 | Giáp phép | 200/300/450/600 | Mỗi Phép/Bẫy giải quyết xong: quái của mình +v thủ đến hết lượt kế tiếp |

**Modify** (build_journey_data.py, journey_mods.lua):
- Quái:
  - Phản Đòn C300/B600: bị tấn công thì quái tấn công mất v công vĩnh viễn, trước khi tính sát thương.
  - Khiên Giáp B: tấn công ở thế thủ, dùng DEF. Chỉ người chơi có, vì bot chọn đòn theo ATK.
  - Thủ Hóa Công B25/A40: +ATK bằng v% DEF.
  - Đứng Vững A: không bị phá trong chiến đấu khi ở thế thủ.
  - Giáp Dày (+DEF) trở lại với C500/B800/A1200.
- Phép/Bẫy:
  - Dùng Lại S: lần đầu mỗi trận giải quyết xong thì về tay.
  - Giăng Sẵn A: Bẫy tự úp từ Deck lúc đầu trận.
  - Bọc Thép C400/B700: quái ngửa +v DEF đến hết lượt kế tiếp.
  - Tàng Hình B: lá úp không bị phá bởi hiệu ứng.
  - Không Thể Đáp Trả A: đối thủ không nối chuỗi được vào việc kích hoạt lá này.

**Lưu ý kỹ thuật:**
- `Duel.GetLocationCount` trả về 2 giá trị (số ô, cờ các ô trống). Phải bọc trong ngoặc khi đưa vào `math.min`.
- Hiệu ứng của lá đang úp chỉ có tác dụng với `EFFECT_FLAG_SET_AVAILABLE` và không có range (Tàng Hình).
- Mai phục và Giăng Sẵn dùng `Duel.SSet`: người chơi chọn ô cho lá được úp, như khi tự úp bài. Từ Lua không có cách nào đặt Phép/Bẫy mà không hỏi: `MoveToField` luôn gửi `confirm=true` nên vẫn hỏi, kể cả khi chỉ còn 1 ô. Muốn bỏ bước này thì phải sửa ocgcore.
- Thứ tự đầu trận: bài trên tay đã được rút trước khi Mai phục và Giăng Sẵn chạy. Lá đã lên tay thì không bị úp.
- Đã thử trên APK debug: Mai phục úp 3 bẫy, Bẫy nổ gây 526 (6% của 8775), quái thế thủ có lệnh tấn công nhờ Khiên thép, bot vẫn phản ứng bình thường.
- Test sim của Không Thể Đáp Trả đếm số lá đối thủ kích hoạt ở mắt xích 2 trở lên, vì Jar of Greed còn có thể được dùng ở cửa sổ sau.

### Giao diện (bước 7)

- `app/src/components/JourneyView.tsx`, tab `journey` ngay dưới Chiến dịch trong `LeftNavRail`.
  Chữ của màn này nằm trong file đó (`TX.vi` / `TX.en`), chỉ `navJourney` ở `i18n.ts`.
- Sân ảo của lobby chỉ khoảng 783×440 rồi được phóng to, nên màn này không có khung chi tiết cố định:
  chạm vào lá để mở chi tiết (`CardDetailPanel` với chỉ số sau mod và các dòng `MODIFY:`, không hiện giới hạn banlist).
- `App.tsx`: `handleJourneyDuel` lưu `markDuelStarted` (chờ ghi xong) rồi mới `launchDuel`, dùng lại màn "VS"
  (kẻ địch Journey dùng đúng id nhân vật Chiến dịch). Kết quả `{winner:"surrender"}` không có `reason` là lỗi mở trận,
  khi đó run quay lại màn trận (`cancelDuelStart`) chứ không thua. Mở hồ sơ có `pendingDuel` thì vào thẳng màn thua.
- Không hiện nút bỏ qua phần thưởng (spec: chọn 1 trong 3). `skipReward` vẫn có trong logic.
- Các nút có thuộc tính `data-journey` / `data-node` để debug bridge bấm bằng JS (xem `docs/debug/DEBUG_BRIDGE.md`).

### Bước 7b: sửa modify theo góp ý sau bước 7

Người dùng chốt ngày 2026-12-11 (spec trong bộ nhớ). Chia 3 commit:

1. **Luật, bản đồ, giao diện** (đã xong):
   - Bỏ nâng cấp modify. Không ai được gỡ modify. Một lá mang không giới hạn số modify
     (vẫn tối đa 1 mod hạng S, và cùng một mod không có 2 lần trên một lá).
   - "Thêm modify": hiện 3 lá khác nhau trong bộ (khác biến thể), mỗi lá được bốc 1 mod mới hợp với nó,
     hạng theo `economy.mod_offers.tier_rates`; người chơi lấy 1 trong 3. Ba lựa chọn ưu tiên 3 mod khác nhau.
     Lựa chọn được bốc khi vào điểm và lưu trong `run.screen` (Nghỉ: `offers`; shop: `modOffers`, 1 lần mỗi lần ghé,
     giá `add_mod_price` theo hạng; sự kiện: `pick.offers`). Mỗi lựa chọn nhớ `index` và `key` (biến thể) của lá:
     nếu bộ bài đổi (mua/loại lá trong shop) thì tìm lại một bản cùng biến thể.
   - Sự kiện: `add_mod_random` (1 lá ngẫu nhiên nhận 1 mod), `add_mod_choose` (chọn 1 trong 3).
   - Bất tử hiếm hơn: `unyielding` A (1 lần/lượt) / S (2 lần), `sturdy` A.
   - Bản đồ bắt đầu từ đúng 1 điểm (tầng 1 chỉ có 1 trận thường), nối tới mọi điểm tầng 2.
   - `JourneyRun.version` = 2. Run lưu bằng bản cũ hơn bị bỏ khi mở hồ sơ (`loadRun`), không tính vào kỷ lục.
   - Giao diện: phần thưởng, cửa hàng, xem bộ bài, chọn lá và chọn modify dùng chung bố cục **khung chi tiết lá
     cố định bên trái** (`DetailPane` 200px, chỉ số sau mod + các dòng `MODIFY:`), nội dung bên phải, nút
     lấy/mua/xác nhận nằm dưới khung. Lá đang hiện ở khung có viền trắng phát sáng.
2. **Debuff** (đã xong):
   - `ModDef.kind` = `buff` | `debuff`. Mọi chỗ người chơi nhận mod (thưởng, shop, thêm modify) và mod của Elite/Boss
     chỉ dùng buff (`modsForCard` mặc định `buff`). Hạng của lá chỉ tính buff.
   - 9 debuff: quái `weak` (−ATK), `frail` (−DEF), `heavy` (+1 sao, không quá 12), `sluggish` (không tấn công trong lượt
     được triệu hồi: xét cả `STATUS_SUMMON_TURN`, `STATUS_SPSUMMON_TURN`, `STATUS_FLIP_SUMMON_TURN`), `timid` (không tấn công
     trực tiếp), `brittle` (bị phá trên sân: người điều khiển mất LP); Phép/Bẫy `backlash` (bạn mất LP), `mercy` (đối thủ hồi LP),
     `fumble` (bạn bỏ ngẫu nhiên lá trên tay), chạy sau khi lá giải quyết như các mod "sau khi giải quyết".
   - Trận thường tầng 1–2 (`enemies.json` `debuffs`): 3–5 bản ngẫu nhiên trong deck địch, mỗi bản 1 debuff.
   - Sự kiện `cursed_card`: thêm lá theo hướng deck (1 bản, bỏ buff thưởng) mang 1 debuff. Hai sự kiện mới:
     Rương Bị Nguyền (+100 vàng, 1 lá) và Giao Kèo Của Quỷ (+200 vàng/2 lá hoặc +60 vàng/1 lá).
   - Giao diện: dòng debuff màu đỏ, lá có debuff có dấu ☠ (viền đỏ nếu không có buff).
   - Đã thử trên bản debug cả 9 debuff trong trận thật, và trận tầng 1 với deck địch có debuff.
3. **Mở rộng kho modify** (đã xong): 100 mod = 80 buff + 20 debuff.
   - Nhóm mới theo loại lá (`modFits` xét bit loại): `continuous` (Phép/Bẫy liên tục), `field`, `quick`
     (Phép nhanh và mọi Bẫy), `normal_monster`, `flip_monster`, `ritual_monster`, `fusion_monster`, `spirit_monster`.
   - Buff mới (57): chiến đấu (`vampire`, `double_attack`, `rampage`, `pierce`…), khi bị phá/rời sân (`legacy`,
     `homecoming`, `testament`…), toàn đội khi lá ngửa (`banner`, `kinship`, `command`, `drain`; liên tục `aura`,
     `aegis`, `sentinel`; sân `homeland`; Normal `comrades`), sự kiện trong trận (lật, Ritual/Fusion Summon, Spirit
     về tay), hiệu ứng ngẫu nhiên lên đối thủ sau khi lá giải quyết (`enfeeble`, `purge`, `sweep`, `exile`…),
     **chuỗi**: `chain_insight`/`chain_renewal`/`chain_burn`/`chain_break`/`chain_harass` chỉ thưởng khi lá được
     kích hoạt ở Chain Link 2 trở lên (`Duel.GetCurrentChain()` lúc giải quyết = số thứ tự link), và Phép trang bị
     (`keen_edge`, `guard_plate`, `blood_blade`, `twin_blades` S).
   - Debuff mới (11): `cowardly`, `reckless`, `toll`, `turncoat`, `decay`, `frozen`, `leak`, `tremor`, `attrition`,
     `unstable` (liên tục/trang bị/sân), `windfall`.
   - Đã thử trên bản debug: một trận với deck chứa biến thể của cả 100 mod (không lỗi Lua); trong trận: `aura`,
     `homeland`, `sentinel`, chuỗi (link 2–3 rút lá/gây 500 sát thương, link 1 không thưởng), `attrition`,
     `keen_edge` (trang bị), `double_attack`, `cowardly`, `frozen`, `toll`, `unstable`; bot cũng dùng được mod
     (`harass`, `blessing`).

## 8. Thứ tự làm và điểm kiểm tra

Thứ tự 9 bước giữ nguyên. Thêm một **mốc kiểm tra trên máy thật** (M1) trước khi làm phần lớn:

| Bước | Xong khi |
|---|---|
| 1 Dữ liệu | Cherry-pick `a432eaf`. `python tools/build_journey_data.py` chạy lại ra đúng các file đó. Mọi mã lá tồn tại trong `catalog.json` |
| 2 Engine | Commit đồng bộ hai cây + commit Journey. Lệnh `diff` ở mục 2 không in ra gì. `ndk-build` thành công |
| 3a Lua (tối thiểu) | Có `journey_mods.lua` với `power` và `insight` |
| 4 WindBot | Bot đánh deck có biến thể mà không treo hay bỏ lượt |
| 5a Java (tối thiểu) | `launchDuel` journey sinh được `run.cdb` và script |
| **M1** | Một nút tạm (chỉ có trong bản debug) mở trận: người chơi 8000 LP có 2 bản biến thể "Might" + 1 Pot of Greed "Insight", địch 3000 LP. Thấy ATK mới, rút thêm lá, LP đúng, hồi máu không quá trần |
| 3b Lua (đủ bộ) | Đủ 23 mod, mỗi mod có một ván kiểm tra trên máy thật hoặc bằng puzzle |
| 6 Logic run | Có unit test cho bản đồ, phần thưởng, LP địch, kinh tế (đã xong: 41 test, gồm chơi thử 200 run trọn vẹn) |
| 7 Giao diện | Nút dưới Chiến dịch. Chơi hết một run 4-5 trận (đã xong: 2 run thắng trọn và 1 run thoát giữa trận trên bản debug) |
| 7b Sửa modify | 3 commit ở mục "Bước 7b". Commit 1 đã thử trên bản debug: 1 điểm khởi đầu, thêm modify ở Nghỉ/shop/sự kiện, `rally`/`muster` không hỏi chọn lá. Commit 2: 9 debuff thử trong trận. Commit 3: 100 mod nạp không lỗi, các nhóm mới thử trong trận (đã xong) |
| 8 Kiểm thử | Danh sách ở mục 9 (đã xong: 46 unit test đạt; trên bản debug thử Polymerization + Fusion biến thể, Nghi thức biến thể, Phép Liên tục không có operation (Messenger of Peace), thoát giữa trận; cột `run.cdb` copy bằng `SELECT *` từ cùng schema; cờ `extra_cdb` chỉ ghi khi là trận Journey) |
| 9 Phát hành | `ship_release.py` (gọi `gradlew.bat` bằng đường dẫn tuyệt đối) sau khi build lại native |

Nếu M1 hỏng vì kiến trúc ở mục 4, dừng lại và báo người dùng trước khi làm tiếp.

Kiểm thử từng mod (3b) dùng debug bridge: `testduel` mở trận với `run.cdb` thử, `give` tạo đúng lá
biến thể vào tay/sân hai bên, `state`/`log`/`peek` đọc kết quả (ATK, LP, rút bài, bị vô hiệu...).

## 9. Rủi ro đã biết và cần kiểm thử

- Lá dùng `IsOriginalCode` hoặc kiểm tra mã trong script (mục 4.3).
- Lá Phép có nhiều effect kích hoạt hoặc có chọn chế độ: phần thưởng chỉ được chạy một lần mỗi lần giải quyết.
- Lá Bẫy liên tục / Phép liên tục không có `operation`: phần thưởng "sau khi giải quyết" vẫn phải chạy.
- Biến thể của quái Fusion hoặc Nghi thức: thủ tục triệu hồi vẫn đúng.
- Thứ tự cột của `run.cdb` khớp với `cards_*.cdb` (`datas`: id, ot, alias, setcode, type, atk, def, level, race, attribute, category).
- Thoát app giữa trận, rồi mở lại.
- Trận chiến dịch thường sau khi đã chơi Journey: không bị ảnh hưởng bởi `run.cdb` hay thư mục script của run.
