# Journey: kế hoạch Buff môi trường

> Ghi chú 2026-12-13: nguồn ấn ký cả sân, giá trị ấn ký hẹp và các ấn ký B49–B52 đã đổi.
> Bản đúng hiện tại ở `DESIGN.md`, mục "Ấn ký: làm lại ngày 2026-12-13". Bảng dưới đây là kế hoạch cũ.

Ngày lập: 2026-12-11. Trạng thái: **xong cả bước 0–5, phát hành ở v1.6.0**. Người chơi phản hồi "ổn rồi" sau khi chơi thử, chưa đổi số liệu.

Khác với kế hoạch bên dưới:

- Trong giao diện, "buff môi trường" được gọi là **Ấn ký** (tiếng Anh: Sigil).
- Hiệu ứng "đầu lượt/cuối lượt" của Ấn ký chạy ở đầu phase (`EVENT_PHASE_START`), không bao giờ bắt người chơi bấm.

- Lá bài thêm/bớt lúc đầu trận (Tiếp tế, Kiệt sức) do C++ xử lý (`player_hand_bonus`, `bot_hand_bonus`), không qua Lua.
- Mô tả buff trong trận nằm ở panel thẻ bên trái khi không chọn lá nào (chạm thanh LP để hiện lại). Danh sách dài thì tự cuộn.
- Mọi buff "đầu lượt/cuối lượt" cùng một phase chạy chung một hiệu ứng, nếu không game bắt người chơi chọn thứ tự mỗi lượt.
- Địch trên các ô chưa tới có thể đổi sau khi bạn đấu một địch, để không gặp lại một người trên cùng đường đi.

## 1. Luật chơi

- Buff môi trường là luật của trận: có từ đầu trận, không phá hay vô hiệu được.
- Bốn bậc theo màu modify: **thường** (xám), **hiếm** (xanh), **cực hiếm** (tím), **huyền thoại** (vàng).
- Mỗi buff là "của chủ" (chỉ lợi cho người sở hữu) hoặc "cả sân".
- Cộng dồn: buff khác nhau thì có thêm hiệu ứng, buff trùng thì cộng số. Màu hiển thị theo bậc cao nhất đã lấy.
- Số phẳng thì cộng thẳng. **Phần trăm thì nhân dồn**: hai buff giảm 30% còn nhận 0,7 × 0,7 = 49%, không phải 40%. Áp dụng cho mọi buff phần trăm, giảm cũng như tăng. Không đặt trần phần trăm.
- Hút máu nhân dồn trên phần chưa hồi: hai lần 70% thành 1 − 0,3 × 0,3 = 91%.
- Trần số lá: thêm tối đa 6 lá, bớt tối đa 4 lá lúc bắt đầu trận.
- Buff của người chơi giữ suốt hành trình.

### Người chơi lấy buff ở đâu

| Nguồn | Cách lấy |
|---|---|
| Đầu hành trình | 3 ô, mỗi ô được roll lại 1 lần, chọn 1 |
| Thắng Elite | Chọn 1 trong 3 (được bỏ qua). Không rơi thẻ nữa, vẫn có vàng |
| Shop | 15% số lần ghé có bán 1 buff. Giá 150 / 220 / 320 / 450 vàng |
| Sự kiện "Bàn thờ" | Chiếm 20% số ô sự kiện. Xem bảng dưới |

Bàn thờ, chọn một cách trả giá hoặc rời đi:

| Cách | Trả | Nhận |
|---|---|---|
| Hiến LP | 30% LP hiện có | Chọn 1 trong 3, từ bậc hiếm |
| Hiến bài | 3 lá, hoặc 1 lá có modify | Chọn 1 trong 3, từ bậc hiếm |
| Thử thách | Đấu một địch Elite có thêm 1 buff, thua là hết hành trình | Chọn 1 trong 3, từ bậc cực hiếm |
| Lời nguyền | Nhận kèm 1 môi trường hại, thấp hơn buff một bậc | 1 buff cực hiếm trở lên |

### Tỉ lệ bậc (thường / hiếm / cực hiếm / huyền thoại, %)

| | Tầng 1–8 | Tầng 9–16 | Tầng 17–24 |
|---|---|---|---|
| Buff địch | 85 / 15 / 0 / 0 | 45 / 40 / 13 / 2 | 15 / 40 / 33 / 12 |
| Elite thưởng, shop | 55 / 30 / 12 / 3 | 35 / 40 / 20 / 5 | 20 / 40 / 28 / 12 |

Buff đầu hành trình: 55 / 30 / 12 / 3.

### Buff của địch

- Thường: 1 buff đặc trưng. Elite: thêm 1 buff ngẫu nhiên. Boss: thêm 2.
- Buff ngẫu nhiên lấy từ kho chung (mục 2).
- Địch và buff được bốc sẵn khi tạo bản đồ. Chạm vào ô là xem được.
- Địch có buff giảm sát thương thì LP giảm 10%, để trận không lê thê.

### LP và vàng của người chơi

- **Trần LP** (LP tối đa) lúc bắt đầu là **5000** (4000 trước 2026-12-24). Hồi máu, kể cả từ buff trong trận, không vượt trần.
- Shop bán thêm trần. Số lần mua không giới hạn, chỉ giới hạn bằng vàng và số shop ghé được.
- Mục tiêu: tới boss cuối có khoảng **16000** LP tối đa mà vẫn đủ vàng mua thẻ và buff.
- Chỉ mua trần ở **shop** (không ở chỗ nghỉ). Mua thì trần và LP hiện có cùng tăng.
  - Mỗi lần ghé shop mua 1 lần. Lượng theo tầng: 1–8 được 2000, 9–16 được 2500, 17–24 được 3000.
  - Giá 80 vàng, mỗi lần mua sau đắt thêm 40.
- Thắng Elite bắt buộc ở tầng 8 và 16: thêm 2000 LP tối đa, không mất vàng.
- Vàng tăng để bù: khởi đầu 50→100, trận thường 50–70→60–80, Elite 110–140→150–180.

Mô phỏng 20000 bản đồ (chưa tính vàng từ sự kiện), mua LP mỗi khi ghé shop và đủ vàng:

| Cách đi | LP tối đa ở boss (trung vị, 10%–90%) | Vàng còn lại cho thẻ và buff |
|---|---|---|
| Đi ngẫu nhiên (khoảng 3 shop) | 15500 (10500–20000) | khoảng 1070 |
| Cố tìm shop (khoảng 5 shop) | 21000 (18000–24000) | khoảng 500 |

- Hồi và mất LP tính theo phần trăm LP tối đa:

| Chỗ | Mức |
|---|---|
| Hồi ở chỗ nghỉ | 50% |
| Mua máu ở shop (60 vàng) | 25% |
| Suối hồi phục / Nấm mộ bị lãng quên | 25% / 12% |
| Khế ước máu / Hồn đấu sĩ (mất LP) | 15% / 8% |

- LP của địch giữ nguyên.

### Thay đổi về thẻ bài

- Phần thưởng trận ở **tầng 1–8**: chưa có lá đó thì được **3** bản; từ tầng 9 được 2 bản.
- Đã có lá đó thì được 1 bản.
- Shop: đã có thì 1 bản, chưa có thì 2.
- Sự kiện, gói Fusion/Ritual giữ nguyên.

## 2. Kho chung (người chơi lấy được, địch được bốc ngẫu nhiên)

Số theo bậc: thường / hiếm / cực hiếm / huyền thoại.

| Mã | Tên | Hiệu ứng | Số |
|---|---|---|---|
| B01 | Suối nguồn | Đầu lượt của chủ: chủ hồi LP | 200 / 300 / 500 / 800 |
| B02 | Tàn lửa | Cuối lượt của chủ: đối thủ mất LP | 150 / 250 / 400 / 600 |
| B03 | Giáp trận | Chủ nhận ít sát thương chiến đấu hơn | 10 / 15 / 20 / 30% |
| B04 | Màn chắn | Chủ nhận ít sát thương **từ bài Phép** hơn | 40 / 55 / 70 / 85% |
| B05 | Nhuệ khí | Quái của chủ thêm công | 200 / 300 / 400 / 500 |
| B06 | Thành lũy | Quái thế thủ của chủ thêm thủ | 300 / 500 / 700 / 1000 |
| B07 | Xung phong | Quái của chủ thêm công khi tấn công | 300 / 400 / 600 / 800 |
| B08 | Chiến lợi phẩm | Quái của chủ phá quái trong chiến đấu: chủ hồi LP | 300 / 500 / 800 / 1200 |
| B09 | Dư chấn | Quái của chủ phá quái trong chiến đấu: đối thủ mất LP | 300 / 400 / 600 / 900 |
| B10 | Báo thù | Quái của chủ bị phá: đối thủ mất LP | 200 / 300 / 500 / 800 |
| B11 | Hút máu | Chủ gây sát thương chiến đấu: hồi một phần | 25 / 35 / 50 / 70% |
| B12 | Tiếp tế | Thêm lá trên tay lúc bắt đầu trận, chỉ một lần | 1 / 2 / 3 / 4 |
| B13 | Quân tiếp viện | Được Triệu hồi Thường thêm 1 lần mỗi lượt, trong số lượt đầu của chủ | 2 / 3 / 5 / mọi lượt |
| F01 | Lò lửa (cả sân) | Mọi sát thương hiệu ứng tăng | 30 / 50 / 75 / 100% |
| F02 | Cuồng chiến (cả sân) | Mọi quái thêm công khi tấn công | 300 / 500 / 700 / 1000 |
| F03 | Trọng lực (cả sân) | Quái cấp 5 trở lên mất công | 300 / 500 / 700 / 1000 |
| F04 | Cổng đóng (cả sân) | Mỗi lần Triệu hồi Đặc biệt: người triệu hồi mất LP | 200 / 300 / 450 / 600 |

## 3. Môi trường hại (chỉ từ Lời nguyền)

| Mã | Tên | Hiệu ứng lên bạn | Số |
|---|---|---|---|
| H01 | Rỉ máu | Đầu lượt của bạn: mất LP | 100 / 200 / 300 / 500 |
| H02 | Cùn gươm | Quái của bạn mất công | 200 / 300 / 400 / 500 |
| H03 | Giáp mục | Nhận thêm sát thương chiến đấu | 15 / 25 / 35 / 50% |
| H04 | Kiệt sức | Bớt lá trên tay lúc bắt đầu trận, chỉ một lần | 1 / 2 / 3 / 4 |
| H05 | Khô cạn | Mọi lần hồi LP bị giảm | 30 / 50 / 70 / 90% |
| H06 | Phản phệ | Mỗi lần kích hoạt Phép/Bẫy: mất LP | 100 / 150 / 250 / 350 |
| H07 | Tang tóc | Quái của bạn bị phá: mất LP | 100 / 200 / 300 / 450 |

## 4. Buff đặc trưng của 24 địch

"Bạn" là người chơi. Số theo bậc như trên.

| Địch | Tên buff | Hiệu ứng | Số |
|---|---|---|---|
| Anzu | Thánh ca | Quái Tiên của địch bị phá trong chiến đấu: địch hồi LP | 300 / 500 / 700 / 1000 |
| Ryuzaki | Giẫm đạp | Khủng long của địch đánh quái thủ gây xuyên giáp, cộng thêm sát thương | 200 / 300 / 400 / 600 |
| Honda | Sát cánh | Địch có từ 2 quái: quái địch thêm công khi tấn công | 200 / 300 / 500 / 700 |
| Mokuba | Vảy rồng | Quái Rồng của địch ở thế thủ thêm thủ | 400 / 600 / 800 / 1100 |
| Haga | Tơ độc | Quái bạn vừa triệu hồi mất công | 200 / 300 / 500 / 700 |
| Kajiki | Thủy triều (cả sân) | Quái không phải Nước mất công | 200 / 300 / 500 / 700 |
| Kotsuzuka | Tử khí | Địch triệu hồi đặc biệt từ mộ: bạn mất LP | 200 / 300 / 450 / 600 |
| PaniK | Bóng tối | Quái bạn đánh vào quái úp mất công | 500 / 700 / 1000 / 1400 |
| Mai | Gió lốc | Phép/Bẫy của bạn bị phá: bạn mất LP | 200 / 300 / 450 / 600 |
| Keith | Phế liệu | Lần đầu mỗi lượt quái Máy của địch bị phá: bạn mất LP | 200 / 300 / 450 / 600 |
| Rebecca | Khuếch đại | Sát thương hiệu ứng địch gây ra tăng | 30 / 45 / 60 / 80% |
| Otogi | Xúc xắc quỷ | Đầu lượt bạn tung xúc xắc, ra 1–2 thì bạn mất LP | 300 / 450 / 650 / 900 |
| Jonouchi | Vận đỏ | Đầu lượt địch tung xu, ngửa thì quái địch thêm công đến hết lượt | 300 / 500 / 700 / 1000 |
| Espa Roba | Đọc ý nghĩ | Bạn kích hoạt Bẫy: bạn mất LP | 200 / 300 / 450 / 600 |
| Bakura | Oán linh | Quái của bạn vào mộ: bạn mất LP | 100 / 200 / 250 / 350 |
| Strings | Chất nhờn | Quái bạn sau khi giao chiến bị mất công | 300 / 500 / 700 / 900 |
| Rishid | Lăng mộ | Địch kích hoạt Bẫy: bạn mất LP | 200 / 300 / 450 / 600 |
| Ishizu | Thánh địa | Như B03 Giáp trận | 10 / 15 / 20 / 30% |
| Pandora | Hắc thuật | Địch kích hoạt Phép: bạn mất LP | 100 / 200 / 300 / 450 |
| Paradox | Mê cung | Quái cấp 5 trở lên trên tay địch giảm cấp | 1 / 2 / 2 / 3 |
| Kaiba | Uy áp Long Thần | Quái cấp 5 trở lên của địch ra sân: bạn mất LP | 300 / 500 / 700 / 900 |
| Yugi | Trái tim của bài | Lần đầu địch xuống dưới nửa LP: địch rút lá | 1 / 2 / 3 / 4 |
| Pegasus | Mắt ngàn năm | Đầu lượt bạn: 1 quái ngẫu nhiên của bạn mất công đến hết lượt | 500 / 700 / 1000 / 1500 |
| Marik | Trò chơi bóng tối | Đầu lượt bạn: bạn mất LP | 100 / 200 / 300 / 500 |

Bộ bài địch giữ nguyên.

## 5. Kỹ thuật

### Cách nạp buff vào trận

EDOPro đã có cơ chế thêm "lá luật" ngoài sân khi bắt đầu trận (`extracards` trong `generic_duel.cpp`). Dùng lại cơ chế đó:

1. Trang cộng dồn các buff trùng thành một dòng `(chủ, mã, tổng số, bậc cao nhất)` và gửi trong payload.
2. Java sinh mỗi dòng một lá luật: script `c<mã>.lua` và dòng chữ trong `run.cdb`.
3. C++ đọc `player_rule_cards`, `bot_rule_cards` và thêm các lá đó cho đúng bên.
4. `journey_env.lua` đăng ký hiệu ứng toàn trận. Khoảng 40 buff dùng chung chừng 10 khuôn (sát thương theo sự kiện, đổi công/thủ, đổi sát thương, hồi LP, rút lá).

Phải sửa C++ (hai bản giống nhau: `engine/edopro` và `android/deps/edopro`), nên cần build native bằng NDK. NDK 21.4 đã có trên máy.

### File sẽ sửa hoặc thêm

| Phần | File |
|---|---|
| Dữ liệu | `data/journey/environments.json` (mới), `economy.json`, `events.json`, `enemies.json` |
| Logic | `app/src/journey/env.ts` (mới), `run.ts`, `map.ts`, `enemies.ts`, `rewards.ts`, `types.ts`, `load.ts` |
| LP và vàng | `economy.json`, `events.json`, `run.ts` (LP tối đa lưu theo từng hành trình, mua ở shop), `JourneyView.tsx` |
| Giao diện | `JourneyView.tsx`: chọn buff đầu, xem trên bản đồ, thưởng Elite, shop, bàn thờ, danh sách buff đang có |
| Engine | `engine/journey/journey_env.lua` (mới), `generic_duel.cpp`, `campaign_mode.cpp/.h`, `GoatLobbyActivity.java`, `prepare_android_assets.py` |
| Test | `app/test/journey/env.test.ts` (mới), cập nhật test hiện có |

Cấu trúc lưu đổi (`RUN_VERSION` 2 lên 3): hành trình đang chơi dở sẽ bị bỏ.

## 6. Các bước làm

| Bước | Việc | Xong khi |
|---|---|---|
| 0 | Commit các sửa lỗi đang chờ | Có commit riêng |
| 1 | **Thử kỹ thuật**: lá luật qua C++, chỉ làm B01 và B05 | Trên LDPlayer: đúng bên nhận ở cả khi đi trước và đi sau, không phá được, xem được mô tả trong trận |
| 2 | Dữ liệu và logic: bốc buff, cộng dồn, Elite, shop, bàn thờ, luật 1/2 bản, LP mới | Unit test đạt |
| 3 | `journey_env.lua` với toàn bộ buff | Mỗi buff được kích hoạt ít nhất một lần trong trận trên LDPlayer |
| 4 | Giao diện | Đi hết các màn mới trên LDPlayer |
| 5 | Chỉnh cân bằng | Bạn chơi thử và phản hồi |

Điểm dừng để bạn xem: sau bước 1 và sau bước 4.

Bước 1 là rủi ro lớn nhất. Chưa kiểm chứng: lá luật nhận đúng chủ, và bản Android có hiện mô tả buff trong trận hay không.

## 7. Cần bạn quyết

1. **Thẻ modify bậc vàng sẽ không còn nguồn nào.** Hiện chỉ Elite rơi ra (5%), mà Elite giờ đổi sang buff. Đề xuất: trận thường từ tầng 13 rơi bậc vàng 3%.
2. **Câu giờ để hồi máu** (B01, B08, B11): LP giữ qua các trận và buff hồi được tới trần, nên kéo dài trận là đầy máu. Chưa chặn, chờ chơi thử.
3. 2000 LP tặng thêm sau Elite tầng 8 và 16 là đề xuất thêm, để đường đi ít shop không bị hụt.
4. Hai trần cho Tiếp tế (6) và Kiệt sức (4).

Bot không được sửa trong kế hoạch này, và không tính toán theo buff.

## 8. Cập nhật v1.16

- Ấn ký riêng của pack (B82–B135): xem [PACK_SIGILS.md](PACK_SIGILS.md).
- Địch mạnh hơn: `rates.enemy` (bậc), `enemy_extra` (thêm ấn ký theo tầng: 0/1/2, 1/2/3, 2/3/5), `enemy_fit` (ấn ký hợp bộ bài).
- Danh mục trong BUFF_CATALOG.md không còn được sinh tự động (đã cũ); dùng data/journey/environments.json làm nguồn.
