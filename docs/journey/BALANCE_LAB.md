# Phòng thí nghiệm cân bằng (Balance Lab)

Công cụ cho bot tự đấu hàng loạt để đo sức mạnh của **buff thẻ bài** (modifiers) và **Ấn ký** (buff môi trường).
Không đụng vào app trên máy: mọi thứ chạy trong `/data/local/tmp` của LDPlayer (x86_64), dùng ocgcore thật và script bài thật.

```
python tools/journey_sim/build.py                      # một lần, và sau khi sửa sim.cpp
python tools/journey_sim/balance.py list               # xem các phép thử sẽ chạy
python tools/journey_sim/balance.py run --n 300        # chạy tất cả (~1 giờ), kết quả cộng dồn giữa các lần chạy
python tools/journey_sim/balance.py report             # dựng lại báo cáo từ kết quả đã lưu
```

Kết quả nằm ở `tools/journey_sim/balance_data/`: `report.md` (đọc), `results.csv` (bảng tính), `results_lp…json` (số liệu thô, cộng dồn).

## Cách đo

- **Chơi gương**: hai bên dùng *cùng* một bộ bài mẫu (40 lá từ `templates.json`, hoặc bộ starter) và cùng bot, cùng LP (mặc định 4000).
- Một bên ("bên được buff") nhận thêm buff:
  - buff thẻ: gắn lên `--dose` bản bài ngẫu nhiên hợp lệ (mặc định 10 bản ≈ một run giữa chừng; `fits`/`max_level` là bản port của `modFits`/`maxLevelFor` trong `cards.ts`);
  - Ấn ký: một dòng Ấn ký bậc 0–3 với giá trị trong `environments.json`.
- Bên được buff và người đi trước luân phiên theo từng ván; bộ bài luân phiên trong "panel" 8 bộ. Seed + thứ tự bài xáo giống nhau giữa các phép thử cùng số thứ tự ván.
- Chỉ số chính: **Δ thắng** = tỉ lệ thắng của bên được buff − 50% (hòa tính nửa). Phụ: **biên LP** cuối ván (chuẩn hóa theo LP đầu).
- **Thước đo chuẩn**: cùng phép thử với `+X ATK` (mod `power`) và Ấn ký Fervor (B05) ở nhiều giá trị. Cột "Tương đương ATK" của báo cáo nội suy Δ của mỗi buff trên đường chuẩn này, nên so được buff khác loại (hồi LP vs +ATK…).
- Buff **hẹp** (Ấn ký theo hệ/chủng tộc B34–B46) chỉ thử trên các bộ bài có ≥ 30% quái hợp; Ấn ký **signature** chơi một nửa số ván trên bộ bài của chính kẻ địch sở hữu.
- Báo cáo so mỗi buff với trung vị các buff cùng hạng (C/B/A/S hoặc bậc Ấn ký) và tổng hợp theo loại hiệu ứng (ATK, hồi LP, sát thương, rút bài, …).

## Bot

`sim.cpp` chế độ `mode bot`: heuristic đơn giản, hai bên giống hệt nhau.
Triệu hồi quái mạnh nhất (hiến tế quái yếu nhất), úp quái yếu, dùng Phép trước, úp Bẫy, lật quái Flip, tấn công khi thắng được (hoặc đánh trực tiếp), chỉ chain bẫy/hiệu ứng với xác suất.
Nó **không** chơi combo và không phải WindBot, nên chỉ dùng để so sánh *tương đối*, không dự đoán tỉ lệ thắng thật.

Gỡ lỗi bot: thêm dòng `trace 1` vào scenario, sim in `TR …` mô tả từng lựa chọn.

## Sim

`sim.cpp` đọc scenario có nhiều ván (ngăn bằng `---`, dòng đầu `batch`); dòng `variant`/`rulecard`/`row` sinh script và dòng database ngay trong bộ nhớ, nên không cần ghi file từng ván.
`batch.py` chia ván cho 4 tiến trình trên emulator (`GOAT_SIM_SHARDS`), có watchdog 60 giây/ván; ván treo được đánh dấu và phần còn lại chạy lại.
Các test cũ (`tests_mods.py`, `tests_env.py`, `fuzz.py`) vẫn chạy bình thường.

## Hạn chế cần nhớ

- Sai số chuẩn mỗi phép thử ≈ 50/√n % (n = 300 → ~2,9%). Buff nhỏ hơn ~6% không phân biệt được với nhiễu ở n = 300; hãy tăng `--n` (cộng dồn) hoặc dùng `--only id1,id2` để dồn ván cho vài buff.
- Giả định LP 4000 hai bên; thử `--lp 8000` cho các trận dài hơn (kết quả lưu ở file riêng theo LP và liều).
- Một số bài chưa được bot dùng đúng (bot không biết hiệu ứng riêng của từng lá), nên buff phụ thuộc vào lá đó có thể bị đánh giá thấp.

## Bot không đánh giá được

Các buff sau đo ra ≈0 vì bot không biết tận dụng, **không** phải vì yếu, nên không dùng số đo để bỏ chúng:
đánh 2 lần / đánh hết / xuyên giáp / đánh trực tiếp, cộng ATK lúc tấn công (bot chỉ tấn công khi đã thắng được),
bảo vệ / miễn nhiễm / không bị chọn, hiệu ứng chỉ chạy ở mắt xích 2+, kích hoạt khi Fusion/Nghi thức/Lật/hiến tế
(bot hiếm khi triệu hồi quái cấp 5+), và rút bài.

## Lượt cân bằng 1 (2026-12-12)

Dựa trên ~1000–1200 ván mỗi mục (sai số ±1,4–1,6%). Mức mục tiêu Δ thắng theo hạng buff thẻ: C +3–6%, B +5–9%,
A +8–13%, S +11–18%; Ấn ký theo bậc: +3–7%, +6–10%, +9–14%, +13–19% (Ấn ký hẹp theo hệ/loài ×1,25).

- Buff thẻ: bảng `BALANCE_REMOVE` / `BALANCE_VALUES` trong `tools/build_journey_data.py` (162 → 134 buff, 30 → 26 debuff).
  Bỏ: buff chỉ cộng DEF, đưa bài xuống Mộ / loại bỏ / trộn lại, hồi LP hoặc gây sát thương khi đã đánh trúng
  ("thắng rồi mới có lợi"), ATK quá nhỏ, và debuff không gây hại. Không mục nào bị bỏ đạt +3%.
  Giảm mạnh nhóm sát thương / hồi LP gắn trên Phép-Bẫy; tăng các buff ATK có điều kiện.
- Ấn ký: sửa thẳng `values` trong `data/journey/environments.json`. B06 và H11 (chỉ tác động DEF) có `"retired": true`:
  không còn được rút ra, nhưng run đang có chúng vẫn chạy.
- Save cũ: `sanitizeRun` (run.ts) bỏ các buff không còn tồn tại khỏi run đang chơi dở.
- B11 Hút máu: sửa lỗi Lua `recursive event trigger` (điều kiện chuyển vào `condition` như B16).

Kết quả kiểm chứng giá trị mới nằm ở `results_lp4000_dose10_pass1*.json` (file riêng, vì kết quả được cộng dồn theo
id + bậc chứ không theo giá trị).

### Vòng 2–3 (2026-12-12, n=1200)

- Ấn ký chỉnh thêm: B08 [500,900,1600,2500], B09 t3 2200, B25 t3 320, B28 [400,700,1100,1700], B37 [25,50,100,200], B43 t3 2000, H03 [25,45,70,100].
- B08/B28 bão hòa (tăng giá trị gần như không tăng Δ) → chấp nhận dưới ngưỡng ở bậc 3–4.
- B37: +25 công đã ~+12.7% vì phá thế hoà 1800/1900 ATK trong deck THỦY của bot → chấp nhận cao ở bậc 1.
- tithe: Δ gần như không phụ thuộc giá trị (50→+9.0, 75→+10.9) → đổi bậc thành B/A thay vì hạ giá trị.
- Nhóm lõi tăng/giảm công tạm thời (dread, morale, hex, growth, lone_wolf, hand_power): Δ phẳng theo giá trị → bot không tận dụng được, giữ giá trị hiện tại, không tăng thêm (tránh quá mạnh khi người chơi dùng).
- pack [250,400,750] vào ngưỡng.
- Kiểm tra: fuzz 300/300 không lỗi; tests_env 57/57; trận Hành Trình thử trên APK debug không lỗi Lua.

## Ghi chú 2026-12-13: ấn ký hẹp

Giá trị ấn ký hẹp B34–B46 (2.5 lần Nhuệ khí nếu chỉ công hoặc chỉ thủ, 1.5 lần nếu cả hai) do người dùng chốt đồng loạt.
Không chỉnh lại từng cái theo số đo của lab: bot dùng deck mẫu nên đo sai độ khó gom đúng tộc/hệ của người chơi thật.

## Nhịp trận (2026-12-13)

Độ dài trận được đo bằng `tools/journey_sim/pace.py` (xem DESIGN.md, mục "Nhịp trận và đốt máu"). Từ ngày này B02, F09, S24 và modify dusk/tithe tính theo % LP lúc vào trận, nên các kết quả cũ của chúng trong `balance_data/` không còn đúng giá trị.

## Cân bằng giữa các bộ (2026-12-24)

Người dùng thấy bộ Hỏa công quá mạnh so với các bộ khác, và các bộ khác quá yếu so với Hành Trình.

`tools/journey_sim/archetypes.py` đo việc này: với mỗi pack khởi đầu, `gen_runs.ts` đi trọn các run lấy đúng bài và ấn ký của pack đó, rồi WindBot đấu WindBot từng trận trên đường.

```
python tools/journey_sim/archetypes.py run --packs all --runs 5 --duels 1012 --tag thu --parallel 64   # khoảng 5 phút
python tools/journey_sim/archetypes.py report thu
```

Người chơi thật thắng nhiều hơn bot, nhất là trước boss. Vì vậy chỉ dùng số đo để so các pack với nhau. Mỗi pack có 46 trận trong một lượt đo, sai số ±7 điểm: gộp vài lượt trước khi kết luận về một pack.

| | Trước | Sau (2 lượt cuối gộp lại) |
|---|---|---|
| Tỉ lệ thắng trung bình của 22 pack | 45% | 53% |
| Hỏa công so với mặt bằng cùng tầng | +11 | −1 |
| Độ lệch thật giữa các pack (đã trừ nhiễu) | 7,4 điểm | 5,1 điểm |
| Pack yếu nhất, pack mạnh nhất so với mặt bằng | −16, +14 | −11, +9 |

Số "sau" đo với bot mới của từng kẻ địch và độ khó tăng dần, nên kẻ địch cũng chơi giỏi hơn lúc đo "trước".

Đã đổi:

- LP đầu run 4000 → 5000, lửa trại hồi 40% → 50%.
- Mọi vùng đất (`lands()` trong `app/src/journey/tune.ts`): kẻ địch bớt cường hoá và ấn ký; hệ số LP của tinh anh 1,35 → 1,1, của boss 1,5 → 1,1 (boss đầu 1 → 0,8), boss cuối thêm 10% thay vì 20%.
- Boss gọi viện binh khi còn dưới 50% và 25% LP (trước là 66% và 33%).
- Hỏa công: phần cộng dồn của sát thương hiệu ứng trong một lượt (B82) tối đa bằng 3 lần.
- Giá trị ấn ký của các pack trong `data/journey/environments.json`. Bảng đầy đủ: [PACK_SIGILS.md](PACK_SIGILS.md).

Còn hơi thấp ở cả ba lượt đo sau khi sửa: Côn trùng & Cây cỏ, Hỗn mang, Pháp sư, Lật úp. Đây là các bộ cần tính trước nhiều lượt, bot chơi kém hơn người, nên chưa tăng thêm.

## Pack nối với nhau và ấn ký địch nhẹ lúc đầu (2026-12-24)

Hai thay đổi được đo cùng lúc: vá các pack và cho phần thưởng hợp bộ bài ([PACK_LINKS.md](PACK_LINKS.md)); số ấn ký của địch tăng dần theo tầng và theo Bóng Tối.

`archetypes.py` có hai "pack" giả để đo người mới: `naive` mở pack lung tung và lấy phần thưởng nào cũng được, `advised` làm theo gợi ý của game. Hành trình và mức Bóng Tối đặt ở `--chapter`, ví dụ `--chapter kingdom:0`.

| Đo ở đâu | Trước (bản 2.2.0) | Sau |
|---|---|---|
| Hành trình đầu, Bóng Tối 0, trộn pack lung tung | 59% (287 trận) | 71% (299 trận) |
| Hành trình đầu, Bóng Tối 0, theo gợi ý | chưa có gợi ý | 73% (291 trận) |
| Trùm của hành trình đầu | 12% | 45% |
| Thành Phố Quyết Đấu, Bóng Tối 0, 22 pack | 53% | 57% (1045 trận) |
| Thành Phố Quyết Đấu, Bóng Tối 15, trộn lung tung | 28% (190 trận) | 21% (186 trận) |

Làm theo gợi ý chưa cho thấy hơn hẳn trộn lung tung (73% và 71%, nằm trong sai số): phần lớn mức tăng đến từ pack đã vá và địch nhẹ hơn. Chênh lệch ở Bóng Tối 15 cũng sát sai số.

Hai pack yếu nhất được đổi vài lá sau lượt đo trên. Số dưới đây gộp nhiều lượt, mỗi ô ít nhất 225 trận, sai số ±3 điểm:

| Pack | Trước khi đổi | Sau khi đổi |
|---|---|---|
| Bầu Trời | 46% | 61% |
| Pháp Sư | 50% | 57% |

Các pack còn lại nằm trong khoảng 50% đến 67%. Hỏa Công 51%.

### Đường lui của địch theo độ khó (2026-12-24)

Ấn ký chạy khi địch thấp LP được chia loại nhỏ và loại lật kèo (bảng ở [PACK_LINKS.md](PACK_LINKS.md)). Đo ở hành trình đầu, Bóng Tối 0, trộn pack lung tung:

| Đo ở đâu | Trước | Sau |
|---|---|---|
| Trùm cuối (Pegasus), 40 trận mỗi bên | 22% | 42% |
| Tinh anh tầng 1 đến 8, khoảng 50 trận mỗi bên | 58% | 67% |
| Tinh anh cả đường, khoảng 120 trận mỗi bên | 60% | 61% |

Đường lui nhỏ vẫn mạnh hơn ấn ký ngẫu nhiên mà tinh anh có trước đây, nên lượt đo đầu chỉ còn khoảng 54%. Vì vậy LP của tinh anh ở đầu đường giảm (`elite_first` 0,85, tăng dần tới 1,1 như trùm) và Lấy lại sức hồi ít hơn ở hai bậc đầu. Token Dê của địch không làm vật tế được, giống lá Scapegoat.

## Hành trình thường và tháp vô tận (2026-12-26)

Lab đo được cả hai nơi: `--depth 10 --duels 5` là giữa một hành trình thường, `--depth 60 --duels 30 --boost 3150` là tầng 60 của tháp
(địch có ấn ký Áp Lực, số của buff theo `abyss.ts`, buff tích lũy đã lớn qua 30 trận, bài của người chơi mạnh lên tương ứng). `--what controls`
chơi cùng bộ bài mà không có buff nào: "được thêm bao nhiêu" = tỉ lệ thắng trừ đi mốc đó. Mốc ở tháp dài 32,9 lượt mỗi trận, ở hành trình 18,8 lượt.

Trước khi chỉnh, vài buff lệch hẳn giữa hai nơi (thường / tháp, % thắng thêm ở bậc cao nhất):

| Buff | Trước | Sau | Cách chỉnh |
|---|---|---|---|
| Xói mòn (B29) | 9 / 58 | 9 / 23 | tháp: 20 lá cuối của Deck không bị lấy |
| Suối nguồn (B01) | 27 / 56 | 24 / 24 | 12% xuống 10%; phần hồi mỗi lượt còn 45% ở tháp |
| Tàn lửa (B02) | 23 / 45 | 23 / 27 | như trên |
| Chiến lợi phẩm (B08) | 8 / 33 | 8 / 21 | như trên |
| Dưỡng thuật (B138) | 16 / 32 | 16 / 14 | như trên |
| Thu Thuế, Duy Trì | 18 / 35, 13 / 31 | 18 / 22, 13 / 16 | như trên |
| Sóng cả (B37) | 28 / 31 | 26 / 28 | số nhỏ hơn |
| Than Hồng, Thuế Mộ | 12 / 14, 16 / 14 | 12 / 19, 16 / 22 | theo LP địch lũy thừa 0,85 |
| Hỏa Trận, Thiêu Tay, Thánh Hỏa | 12 / 2, 10 / 2, 14 / 3 | 12 / 5, 10 / 6, 14 / 5 | như trên |
| Lật Trưởng Thành | 5 / 28 | 4 / 27 | ít hơn mỗi lần lật |

Sai số khoảng 4% cho mỗi ô (n = 400). Để nguyên có chủ ý: Phản công (B27), Thề không lùi (B148), Chinh phạt (B142) mạnh hơn ở tháp, vì ở đó
người chơi thường đuối LP và trận dài; Đất mẹ, Ma giới, Quân đoàn (B38, B43, B40) yếu hơn ở tháp; và các buff rút bài, vì bot không biết tận dụng.

## Nội dung v2.8.0 (2026-12-26)

25 ấn ký mới, đo như mục trên (n = 400, sai số khoảng 2,5%). Cột tháp đã trừ mốc của tháp (−9%), nên hai cột so được với nhau.

| Ấn ký | Hành trình thường | Tháp, tầng 60 |
|---|---|---|
| Giờ thứ 25 (B158) | +3 / +1 / +3 / +12 | +6 / +7 / +8 / +11 |
| Hợp xướng sắc màu (B159) | +5 / +8 / +14 / +17 | +8 / +8 / +11 / +19 |
| Vay nặng lãi (B160) | +4 / +8 / +12 / +14 | +1 / +3 / +5 / +6 |
| Tay không bắt giặc (B161) | +5 / +7 / +8 / +8 | +3 / +4 / +6 / +7 |
| Hồi kết (B162) | +6 / +6 / +7 / +8 | +13 / +16 / +16 / +18 |
| Kẻ giật dây (B163) | +10 / +15 / +15 / +17 | +3 / +0 / +6 / +9 |
| Thợ vá (B164) | +2 / +2 / +4 / +4 | +2 / +3 / +3 / +4 |
| Tổng tiến công (B165) | +3 / +4 / +5 / +5 | +4 / +5 / +6 / +8 |
| Tro giấy (B166) | +4 / +6 / +8 / +12 | +1 / +2 / +3 / +5 |
| Đại phục sinh (B167) | +3 / +3 / +4 / +4 | +2 / +6 / +4 / +7 |
| Phong ấn mở màn (B168) | +3 / +11 / +14 / +20 | +2 / +7 / +9 / +16 |
| Thùng phá sảnh (B169) | +6 / +6 / +9 / +10 | +4 / +7 / +8 / +10 |
| Tốc chiến tốc thắng (B170) | +2 / +6 / +12 / +14 | +8 / +14 / +21 / +24 |
| Giận âm ỉ (B171) | +8 / +9 / +11 / +16 | +4 / +5 / +8 / +12 |
| Quay ngược đồng hồ (B172) | +9 / +10 / +13 / +15 | +0 / +0 / +1 / +1 |
| Rương không đáy (B173) | +0 / +4 / +4 / +8 | +5 / +6 / +7 / +19 |
| Độc cô cầu bại (B174) | +13 / +12 / +13 / +14 | +5 / +5 / +5 / +6 |
| Đồng xu hai mặt (B175) | +2 / +2 / +2 / +2 | -0 / -0 / -0 / -0 |
| Huyết tế (B176) | +10 / +13 / +14 / +17 | +11 / +13 / +18 / +21 |
| Sương mù chiến tranh (B177) | +5 / +8 / +10 / +13 | +3 / +4 / +5 / +4 |
| Thường dân nổi dậy (B178) | +4 / +4 / +4 / +6 | +1 / +2 / +2 / +4 |
| Cặn dung hợp (B179) | +3 / +3 / +3 / +3 | +0 / +0 / +0 / +0 |
| Chén tràn (B180) | +6 / +8 / +12 / +17 | +2 / +3 / +4 / +5 |
| Tương khắc (B181) | +4 / +5 / +6 / +8 | +2 / +2 / +2 / +4 |
| Sao chổi (B182) | +8 / +8 / +8 / +13 | +7 / +6 / +4 / +6 |

Đã chỉnh sau lượt đo đầu: Độc Cô Cầu Bại chỉ chặn phá trong chiến đấu (trước đó bậc Thường đã +16%); Quay Ngược Đồng Hồ còn 1 lần mỗi trận
nhưng cứu được cả đòn chí mạng; Tổng Tiến Công tính từ đòn thứ 2 thay vì thứ 3; Chén Tràn tính từ 60% LP; Tương Khắc rút thêm bài khi thắng; Vay Nặng
Lãi cho vay nhiều hơn. Đồng Xu Hai Mặt, Cặn Dung Hợp và Thường Dân Nổi Dậy là ấn ký hẹp: bộ bài mẫu của lab gần như không dùng tới chúng.

50 modify mới, 10 lá trong bộ bài mang modify đó, hành trình thường:

| Modify | % thắng thêm ở từng mức |
|---|---|
| Điềm Gở (omen) | +6 / +10 / +14 |
| Bão Phép (storm) | +6 / +9 / +14 |
| Ăn Xác (corpse_eater) | +4 / +6 / +12 |
| Ngũ Sắc (rainbow) | +8 / +9 / +10 |
| Ủ Lâu Năm (aging) | +5 / +8 / +9 |
| Kết Giới Câm (null_ward) | +9 |
| Đông Đảo (swarm) | +4 / +6 / +8 |
| Huyền Thoại (legend) | +6 / +6 / +8 |
| Tiến Hóa (evolve) | +5 / +4 / +8 |
| Đà Tiến (momentum) | +4 / +5 / +7 |
| Thả Dê (flock) | +4 / +5 / +3 |
| Số May (lucky_die) | +2 / +2 / +5 |
| Sụp Đổ (collapse) | +5 |
| Gọi Về (return_exile) | +4 |
| Thánh Địa (sanctuary) | +4 |
| Tiếp Viện (relief) | +3 |
| Đòn Vọng (aftershock) | +1 / +2 / +3 |
| Ăn Thịt Đồng Loại (cannibal) | +1 / +3 / +0 |
| Lời Nguyền Cuối (curse_touch) | +2 / +2 / +3 |
| Tôi Luyện (survivor) | -0 / +0 / +3 |
| Ngủ Đông (hibernate) | +2 / +3 / +2 |
| Vọng Nghi Lễ (ritual_echo) | +3 |
| Chia Lại Bài (mulligan) | +3 / -1 |
| Tách Thể (unfuse) | +2 / +2 |
| Chướng Ngại (barricade) | +2 / +2 |
| Uy Áp (dread_lord) | -0 / +1 / +2 |
| Trộm Mộ (grave_theft) | +2 |
| Nhập Hồn (possess) | +2 |
| Truy Nã (wanted) | -0 / +1 |
| Ma Kiếm (soul_blade) | +1 / +1 / +1 |
| Tráo Gươm (swap_atk) | +1 |
| Vật Tế Kép (double_tribute) | +1 |
| Gọi Đồng Tộc (kin_call) | +1 |
| Giáp Phản (reflect) | +1 |
| Khiêu Khích (taunt) | +0 |
| Nhảy Dù (drop_in) | +0 |
| Đòn Ngược (flip_curse) | +0 |
| Luân Hồi (reborn_deck) | -2 / -1 / +0 |
| Tinh Hoa (fusion_legacy) | -0 / -0 / +0 |
| Ảo Ảnh (mirage) | +0 |
| Sư Phụ (mentor) | -0 / -1 / -1 |
| Phục Binh (flip_call) | -0 |
| Đòn Câm Lặng (silent_strike) | -1 |
| Quá Nhiệt (overheat) | -1 / -1 |
| Giả Kim (alchemy) | -1 / -2 / -2 |
| Truyền Linh (spirit_gift) | -1 / -1 / -2 |
| Nhân Giống (propagate) | -1 |
| Thủy Triều (spirit_tide) | -1 |
| Ánh Mắt Hóa Đá (petrify) | -2 |
| Thế Mạng (guardian) | -2 |

Mốc của modify cũ cùng cách đo: trung vị −1 ở bậc C, +1 ở B, +4 ở A, +3 ở S. Đã chỉnh: Điềm Gở từ 6/10/16% xuống 4/7/11%; Nhân Giống úp bản sao xuống
sân (đặt vào Deck thì có hại, −8%); Ăn Thịt Đồng Loại không ăn quái mạnh hơn mình; Tiến Hóa nhân đôi ATK hiện có và Ăn Xác tính ATK lúc rời sân, để theo kịp ở
tháp. Bot của lab không biết dùng Quá Nhiệt, Vật Tế Kép, Khiêu Khích, Giả Kim, Trộm Mộ và các modify cho quái Linh Hồn, nên số của chúng không nói lên gì.
