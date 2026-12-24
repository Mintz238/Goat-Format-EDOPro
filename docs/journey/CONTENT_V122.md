# Nội dung Hành Trình v1.22 (2026-12-23)

Quyết định của người chơi: bỏ thứ nhạt (cộng công theo Hệ/Tộc, +công đơn thuần), thứ yếu (hồi máu nhỏ, điều kiện khó) phải mạnh hẳn lên; thêm nhiều modify lớn lên theo cả hành trình, không giới hạn; hai ấn ký/modify giống nhau là hai cái riêng; kẻ địch cuối, tinh nhuệ và trùm mạnh hơn nhiều, có cảm giác đấu trùm.

Số liệu nằm ở `data/journey/` (modify sinh từ `tools/build_journey_data.py`, ấn ký sửa tay ở `environments.json`), luật ở `engine/journey/journey_mods.lua` và `journey_env.lua`. Kiểm tra từng cái: `tools/journey_sim/tests_v122.py`.

## Cách phần lớn lên được lưu

Script trong trận gửi `JOURNEY_GROW <mã> <lá> <ô> <công> <thủ>` bằng Debug.Message; engine C++ cộng dồn vào kết quả trận (`grow`), app ghi vào lượt chơi (`applyGrowth` ở `app/src/journey/run.ts`). Ô 0 là bản thân lá bài, ô i là modify thứ i của lá, ô -1 là ấn ký. Bỏ cuộc giữa trận thì không có gì được ghi.

## Modify mới

| id | Tên | Nhóm | Tác dụng | Mức |
|---|---|---|---|---|
| devour | Nuốt Chửng | monster | Mỗi khi lá này phá hủy quái trong chiến đấu: +{v} ATK mãi mãi, giữ qua mọi trận. (đã tích: +{n} ATK) | 60C / 120B / 220A / 400S |
| soul_eater | Hấp Thụ | monster | Mỗi khi lá này phá hủy quái trong chiến đấu: hút {v}% ATK của quái đó mãi mãi. (đã tích: +{n} ATK) | 6B / 12A / 20S |
| ascend | Thăng Tiến | monster | Mỗi khi lá này được triệu hồi thành công: +{v} ATK mãi mãi. (đã tích: +{n} ATK) | 60C / 120B / 220A |
| blood_memory | Nhớ Thù | monster | Mỗi khi lá này bị phá hủy trên sân: +{v} ATK mãi mãi. (đã tích: +{n} ATK) | 120C / 230B / 400A |
| bloodlust | Say Máu | monster | Mỗi khi lá này gây sát thương chiến đấu: nhận {v}% lượng đó thành ATK mãi mãi. (đã tích: +{n} ATK) | 4B / 7A / 12S |
| veteran_path | Lão Tướng | monster | Mỗi trận bạn thắng: +{v} ATK và DEF mãi mãi, dù lá này có ra sân hay không. (đã tích: +{n} ATK/DEF) | 60C / 110B / 180A |
| endure | Kiên Trì | monster | Cuối lượt của bạn, nếu lá này mặt ngửa trên sân: +{v} ATK và DEF mãi mãi. (đã tích: +{n} ATK/DEF) | 30C / 60B / 110A |
| attuned | Ngộ Đạo | monster | Khi lá này mặt ngửa: mỗi lá Phép bạn kích hoạt cho nó +{v} ATK mãi mãi. (đã tích: +{n} ATK) | 30C / 60B / 110A |
| flip_growth | Lật Trưởng Thành | flip_monster | Mỗi khi lá này được lật mặt ngửa: +{v} ATK và DEF mãi mãi. (đã tích: +{n} ATK/DEF) | 200C / 400B / 700A |
| tribute_pride | Ngạo Nghễ | tribute_monster | Mỗi khi lá này được triệu hồi bằng hiến tế: +{v} ATK mãi mãi. (đã tích: +{n} ATK) | 200C / 400B / 700A |
| ember | Than Hồng | spelltrap | Sau khi lá này giải quyết xong: gây {v} sát thương cộng lượng đã tích, rồi tích thêm {v} mãi mãi. (đã tích: {n}) | 50C / 90B / 150A |
| spring | Mạch Nguồn | spelltrap | Sau khi lá này giải quyết xong: hồi {v} LP cộng lượng đã tích, rồi tích thêm {v} mãi mãi. (đã tích: {n}) | 90C / 160B / 260A |
| master_smith | Truyền Công | spelltrap | Sau khi lá này giải quyết xong: 1 quái mặt ngửa ngẫu nhiên của bạn được +{v} ATK mãi mãi, giữ qua mọi trận. | 60C / 120B / 220A |
| heirloom | Truyền Thừa | monster | Khi lá này bị phá hủy trên sân: 1 quái ngẫu nhiên trên tay hoặc trong Deck của bạn nhận {v}% ATK của nó mãi mãi. | 8B / 15A / 25S |
| quenched | Tôi Trong Máu | equip | Quái được trang bị được thêm ATK bằng lượng đã tích. Mỗi khi nó phá hủy quái trong chiến đấu: tích thêm {v} mãi mãi. (đã tích: {n}) | 100C / 200B / 350A |
| foundation | Nền Móng | persistent | Mọi quái của bạn được thêm ATK bằng lượng đã tích. Đầu lượt của bạn, nếu lá này mặt ngửa: tích thêm {v} mãi mãi. (đã tích: {n}) | 20B / 40A / 70S |
| blood_pact | Huyết Thệ | monster | +{v} ATK. Đầu lượt của bạn, nếu lá này mặt ngửa: bạn mất 4% LP tối đa. | 800C / 1300B / 2000A |
| glass_blade | Lưỡi Kiếm Thủy Tinh | monster | +{v}% ATK gốc. Cuối lượt nó tấn công, lá này bị phá hủy. | 50C / 90B / 150A |
| soul_price | Bán Linh Hồn | spelltrap | Sau khi lá này giải quyết xong: rút {v} lá và mất 8% LP tối đa cho mỗi lá. | 1B / 2A / 3S |
| gambler | Đánh Cược | monster | Khi lá này tấn công: tung xu. Ngửa: +{v}% ATK gốc trong trận đánh đó. Sấp: mất một nửa ATK. | 100B / 200A |
| double_cast | Vang Dội | spelltrap | Hiệu ứng của lá Phép/Bẫy này chạy 2 lần. | 1S |
| echo | Dư Âm | spelltrap | Mọi modify “sau khi giải quyết xong” khác trên lá này chạy thêm 1 lần. | 1A |
| overload | Quá Tải | spelltrap | Sau khi lá này giải quyết xong: gây {v} sát thương cho mỗi modify trên lá này. | 150C / 250B / 400A |
| soul_link | Cộng Hưởng | monster | +{v} ATK cho mỗi modify trên các lá mặt ngửa của bạn trên sân. | 100C / 170B / 280A / 450S |
| snatch | Thó Bài | spelltrap | Sau khi lá này giải quyết xong: lấy ngẫu nhiên 1 lá trên tay đối thủ về tay bạn. | 1S |
| time_skip | Nhảy Cóc | spelltrap | Sau khi lá này giải quyết xong: đối thủ bỏ qua Draw Phase kế tiếp. | 1A |
| twin_call | Phân Thân | monster | Khi lá này được triệu hồi Thường: Triệu hồi Đặc biệt 1 bản sao của nó với {v}% ATK gốc. | 40B / 70A / 100S |
| effortless | Miễn Lễ | tribute_monster | Có thể triệu hồi Thường lá này mà không cần hiến tế; khi đó ATK gốc của nó còn {v}%. | 60B / 80A / 100S |
| phoenix | Phượng Hoàng | monster | Mỗi trận 1 lần: nếu lá này bị phá hủy trên sân, đầu lượt kế của bạn nó sống lại từ Mộ với thêm {v} ATK. | 300B / 800A / 1500S |
| chain_lightning | Sét Lan | monster | Khi lá này phá hủy quái trong chiến đấu: 1 quái mặt ngửa khác ngẫu nhiên của đối thủ mất ATK bằng {v}% ATK của lá này; nếu còn 0 thì bị phá hủy. | 50B / 100A |

Đã bỏ: rampage, lone_wolf, hand_power, hunter, counter_stance, giant_slayer, desperate, purity, growth. Modify hồi máu tính theo % máu tối đa và chỉ người chơi có.

## Ấn ký theo Hệ/Tộc: mỗi cái một luật riêng

| id | Tên | Tác dụng | Giá trị C/B/A/S |
|---|---|---|---|
| B34 | Màn đêm | Khi quái ÁM của bạn phá quái trong chiến đấu: nó hút {v}% công của quái đó đến hết trận. | 30 / 50 / 75 / 100 |
| B35 | Hào quang | Quái QUANG của bạn gây sát thương chiến đấu: bạn hồi {v}% lượng đó. | 40 / 60 / 80 / 120 |
| B36 | Biển lửa | Khi quái HỎA của bạn tấn công: địch mất LP bằng {v}% công của nó. | 20 / 30 / 40 / 60 |
| B37 | Sóng cả | Quái THỦY của bạn thêm công bằng {v}% thủ của nó. | 30 / 45 / 60 / 100 |
| B38 | Đất mẹ | Lần đầu mỗi lượt quái ĐỊA của bạn sắp bị phá trong chiến đấu: nó trụ lại, thêm {v} công và thủ đến hết trận. | 200 / 350 / 500 / 800 |
| B39 | Cuồng phong | 1 lần mỗi lượt, khi bạn triệu hồi quái PHONG: trả 1 Phép/Bẫy ngẫu nhiên của địch về tay, quái đó thêm {v} công đến hết trận. | 200 / 350 / 500 / 800 |
| B40 | Quân đoàn | Mỗi lần bạn triệu hồi Chiến Binh: mọi Chiến Binh mặt ngửa của bạn thêm {v} công đến hết trận. | 150 / 250 / 350 / 500 |
| B41 | Pháp đình | Đầu lượt bạn, nếu bạn có Pháp Sư mặt ngửa: 1 Phép ngẫu nhiên từ Mộ về tay (tối đa {v} lần mỗi trận). | 1 / 2 / 4 / 99 |
| B42 | Long uy | Quái Rồng trên tay bạn giảm {v} cấp (cần ít hiến tế hơn). | 1 / 2 / 3 / 4 |
| B43 | Ma giới | Quái Ác Ma của bạn thêm {v} công. Đầu lượt bạn: bạn mất 3% LP tối đa cho mỗi Ác Ma mặt ngửa của mình. | 500 / 800 / 1200 / 1800 |
| B44 | Cơ giới | Khi quái Máy của bạn tấn công: nó thêm {v}% tổng công của các Máy khác của bạn trong trận đánh đó. | 30 / 45 / 60 / 100 |
| B45 | Dã tính | Khi quái Thú/Thú Chiến Binh của bạn phá quái trong chiến đấu: nó được tấn công tiếp (tối đa {v} lần mỗi lượt). | 1 / 2 / 3 / 99 |
| B46 | Vong binh | Cuối mỗi lượt: 1 Xác Sống cấp không quá {v} của bạn bị phá trong lượt đó sống lại. | 3 / 4 / 6 / 12 |
| B65 | Triều dâng | Mỗi lần bạn triệu hồi Thủy tộc/Cá/Hải Long: 1 quái mặt ngửa ngẫu nhiên của địch mất {v} công đến hết trận. | 300 / 500 / 700 / 1000 |
| B66 | Bầy đàn | 1 lần mỗi lượt, khi bạn Triệu hồi Thường Côn Trùng/Thực Vật/Bò Sát: gọi thêm 1 quái cùng nhóm cấp không quá {v} từ Deck. | 2 / 3 / 4 / 5 |
| B67 | Thánh ân | Mỗi lần bạn hồi LP: quái Thiên Thần của bạn thêm {v} công đến hết trận. | 100 / 150 / 250 / 400 |
| B68 | Trời cao | Khi quái Điểu Thú/Lôi tộc của bạn phá quái trong chiến đấu: địch mất LP bằng {v}% công của quái đó. | 30 / 50 / 75 / 100 |
| B69 | Nham thạch | Cuối lượt bạn: địch mất LP bằng {v}% công của quái Đá/Hỏa/Khủng Long mạnh nhất của bạn. | 15 / 25 / 35 / 50 |

## Ấn ký mới của người chơi

| id | Tên | Tác dụng | Giá trị C/B/A/S |
|---|---|---|---|
| B142 | Chinh phạt | Mỗi quái của địch bị quái của bạn phá trong chiến đấu: mọi quái của bạn thêm {v} công mãi mãi, giữ qua mọi trận (đang +{n}). | 5 / 10 / 16 / 25 |
| B143 | Cây đời | Mỗi trận thắng: LP tối đa của bạn tăng {v} mãi mãi (đã tăng {n}). | 250 / 400 / 600 / 1000 |
| B144 | Thư khố vô tận | Mỗi Phép của bạn giải quyết xong: địch mất LP bằng lượng đã tích, rồi tích thêm {v} mãi mãi (đang {n}). | 2 / 3 / 5 / 8 |
| B145 | Bình linh hồn | Mỗi quái vào Mộ, của bất kỳ ai, là 1 linh hồn, giữ qua mọi trận. Cứ 10 linh hồn: sát thương chiến đấu của bạn tăng {v}% (đang có {n}). | 4 / 6 / 9 / 14 |
| B146 | Bẫy chớp nhoáng | Bẫy của bạn có thể kích hoạt ngay trong lượt úp. | 1 / 1 / 1 / 1 |
| B147 | Khế ước tri thức | Bạn rút thêm 1 lá mỗi Draw Phase. Đầu lượt bạn: bạn mất {v}% LP tối đa. | 8 / 6 / 4 / 2 |
| B148 | Thề không lùi | Quái của bạn thêm {v} công. Bạn không thể hồi LP trong trận. | 800 / 1200 / 1700 / 2500 |
| B149 | Pha lê | Bạn gây thêm {v}% sát thương chiến đấu, nhưng nhận thêm 50%. | 40 / 60 / 90 / 140 |
| B150 | Tổng động viên | Bạn được Triệu hồi Thường không giới hạn. Từ lần thứ 2 mỗi lượt, mỗi lần bạn mất {v}% LP tối đa. | 8 / 6 / 4 / 2 |
| B151 | Hạ trượng | Quái cấp 5 trở lên trên tay bạn giảm {v} cấp (cần ít hiến tế hơn). | 1 / 2 / 3 / 4 |
| B152 | Cộng hưởng | Cứ {v} lần ấn kí hoặc modify của bạn kích hoạt: bạn rút 1 lá. | 14 / 11 / 8 / 5 |
| B153 | Máu thành lửa | Mỗi lần bạn hồi LP: địch mất {v}% lượng đó. | 30 / 50 / 80 / 130 |
| B154 | Di chí | Quái của bạn bị phá: các quái mặt ngửa khác của bạn thêm {v}% công của nó đến hết trận. | 25 / 40 / 60 / 100 |
| B155 | Vòng lặp phép | Phép đầu tiên mỗi lượt của bạn: có {v}% cơ hội trở về tay thay vì vào Mộ. | 20 / 30 / 45 / 70 |
| B156 | Song sinh | 1 lần mỗi lượt, tối đa {v} lần mỗi trận, khi bạn Triệu hồi Thường quái cấp 4 trở xuống: 1 bản sao của nó xuất hiện cạnh nó. | 1 / 2 / 3 / 99 |
| B157 | Đường cùng | Khi LP của bạn còn không quá 25% máu tối đa: quái của bạn thêm {v}% công gốc. | 50 / 75 / 100 / 160 |

Cộng dồn đốt: B82 tăng sát thương hiệu ứng theo %, lần thứ k trong lượt mạnh thêm k lần số %, sang lượt mới tính lại. B141 cuối lượt gây thêm X% tổng sát thương hiệu ứng của lượt đó.

## Ấn ký chỉ kẻ địch có

"Địch" trong bảng là chủ của ấn ký.

| id | Tên | Tác dụng | Giá trị C/B/A/S |
|---|---|---|---|
| E01 | Bàn tay trộm | Mỗi lượt {v} lần: Phép/Bẫy bạn vừa dùng xong không vào Mộ mà lên tay địch. | 1 / 1 / 1 / 2 |
| E02 | Gương quỷ | 1 lần mỗi lượt, khi bạn triệu hồi quái có công từ {v} trở lên: 1 bản sao của nó xuất hiện trên sân địch. | 1500 / 1200 / 800 / 0 |
| E03 | Cướp phúc | Lần đầu mỗi lượt bạn hồi LP: địch hồi {v}% lượng đó. | 50 / 100 / 150 / 200 |
| E04 | Ngục tay | Đầu lượt bạn: {v} lá ngẫu nhiên trên tay bạn bị khóa đến hết lượt, không dùng được. | 1 / 1 / 1 / 2 |
| E05 | Bắt hồn | 1 lần mỗi lượt, khi quái của địch phá quái của bạn trong chiến đấu: quái đó đứng dậy trên sân địch khi hết Battle Phase. | 1 / 1 / 1 / 1 |
| E06 | Bom hẹn giờ | Đầu lượt bạn: 1 quái ngẫu nhiên của bạn bị gắn bom. Nếu nó không tấn công trong lượt đó, cuối lượt nó nổ và bạn mất {v}% công của nó. | 60 / 80 / 100 / 150 |
| E07 | Tráo chủ | Cứ {v} lượt của địch: quái yếu nhất của địch và quái mạnh nhất của bạn đổi chỗ đến hết lượt. | 4 / 3 / 3 / 2 |
| E08 | Kẻ rình tay | Quái của địch thêm {v} công cho mỗi lá trên tay bạn. | 80 / 130 / 200 / 300 |
| E09 | Bất tử thân | Lần đầu địch về 0 LP: địch sống lại với {v}% LP lúc vào trận. | 20 / 30 / 40 / 60 |
| E10 | Học lỏm | Mỗi lượt {v} lần: khi bạn dùng Phép, địch chép 1 bản (kèm cả modify) lên tay. | 1 / 1 / 1 / 2 |
| E11 | Tua ngược | Cứ {v} lượt của bạn: quái mạnh nhất của bạn quay về tay. | 3 / 3 / 2 / 2 |
| E12 | Khế ước quỷ | Đầu lượt bạn, bạn phải chọn: mất {v}% LP tối đa, hoặc để địch rút 1 lá. | 4 / 6 / 8 / 12 |
| E13 | Bãi mìn | Đầu trận: {v} quả mìn được trộn vào Deck của bạn. Rút phải mìn: mất 8% LP tối đa rồi rút lá khác. | 3 / 4 / 5 / 7 |
| E14 | Vòng quay ác mộng | Đầu lượt địch tung xúc xắc. 1-2: địch rút 1 lá. 3-4: quái của địch thêm {v} công đến hết lượt. 5: phá 1 lá của bạn. 6: bạn rút 1 lá. | 400 / 600 / 900 / 1300 |
| E15 | Nóng máu | Từ lượt thứ 5 của địch: đầu mỗi lượt của địch, mọi quái mặt ngửa của địch thêm {v} công đến hết trận. | 100 / 150 / 250 / 400 |
| E16 | Hố đen | Cứ {v} lượt của trận: mọi quái trên sân bị phá, trừ quái có công cao nhất. | 8 / 7 / 6 / 5 |
| E17 | Say đòn | Quái bạn triệu hồi không thể tấn công trong lượt đó. | 1 / 1 / 1 / 1 |
| E18 | Đáp lễ | 1 lần mỗi lượt, khi bạn Triệu hồi Hiến tế hoặc Đặc biệt: địch gọi 1 quái cấp không quá {v} ngẫu nhiên từ Deck. | 3 / 4 / 5 / 7 |
| E19 | Kế nghiệp | 1 lần mỗi lượt, khi quái của địch bị phá trong chiến đấu: 1 quái cấp không quá {v} ngẫu nhiên từ Deck ra thế chỗ, ở thế thủ. | 3 / 4 / 4 / 5 |
| E20 | Đóng băng | Quái đầu tiên của bạn tấn công mỗi lượt bị đóng băng: không thể tấn công trong lượt kế của bạn. | 1 / 1 / 1 / 1 |
| E21 | Cán cân | Lần đầu LP của địch xuống dưới {v}% mà bạn nhiều LP hơn: LP hai bên được chia đều. | 25 / 30 / 40 / 50 |
| E22 | Bóng của ngươi | Đầu trận: địch chép {v} lá ngẫu nhiên từ Deck của bạn, kèm cả modify, lên tay. | 1 / 2 / 3 / 4 |
| E23 | Thu thuế tay | Cuối lượt bạn, nếu tay bạn còn từ {v} lá trở lên: địch lấy 1 lá ngẫu nhiên. | 6 / 5 / 4 / 3 |
| E24 | Xiềng xích | Mỗi lượt bạn chỉ được tấn công tối đa {v} lần. | 4 / 3 / 2 / 1 |
| E25 | Án tử | Đầu lượt bạn: quái mạnh nhất của bạn bị tuyên án. Sau 2 lượt của bạn, nếu còn trên sân, nó bị loại khỏi cuộc chơi. Tối đa {v} lần mỗi trận. | 3 / 4 / 5 / 7 |

Số ấn ký loại này mỗi kẻ địch nhận, theo tầng (`enemy_only`):

| Đến tầng | Trận thường | Tinh nhuệ | Trùm |
|---|---|---|---|
| 3 | 0 | 1 | 1 |
| 8 | 0.5 | 1 | 2 |
| 16 | 0.7 | 1.3 | 2 |
| 24 | 1 | 1.5 | 3 |

## Cơn thịnh nộ

| id | Tên | Tác dụng | Giá trị C/B/A/S |
|---|---|---|---|
| R01 | Tung hết sức | Khi LP của địch xuống dưới 50%: địch gọi {c1} ra sân, phá 1 lá của bạn, quái của địch thêm {v} công đến hết trận. | 200 / 300 / 400 / 600 |
| R02 | Nổi cơn thịnh nộ | LP của địch dưới 50%: gọi {c1}, phá 1 lá của bạn. Dưới 25%: gọi {c2}, rút 2 lá, quái của địch thêm {v} công và lượt đó không bị phá bởi hiệu ứng. | 500 / 700 / 1000 / 1400 |
| R03 | Phòng xa | Lần đầu LP của địch dưới 50%: úp {v} Phép/Bẫy từ Deck lên sân. | 1 / 1 / 1 / 2 |
| R04 | Lấy lại sức | Lần đầu LP của địch dưới 50%: địch hồi {v} LP. | 1000 / 2500 / 4000 / 5000 |
| R05 | Tính lại nước cờ | Lần đầu LP của địch dưới 50%: địch rút {v} lá. | 2 / 2 / 2 / 3 |
| R06 | Dê chắn đường | Lần đầu LP của địch dưới 50%: {v} Token Dê ra sân, thế thủ. | 1 / 2 / 2 / 3 |

R03 đến R06 dành cho đường dễ, R01 và R02 cho đường khó: xem [PACK_LINKS.md](PACK_LINKS.md).

| Kẻ địch | Lá gọi ra |
|---|---|
| Katsuya Jonouchi | Red-Eyes Black Dragon → Black Skull Dragon |
| Espa Roba | The Fiend Megacyber → Jinzo |
| Yami Bakura | Dark Necrofear → Dark Master - Zorc |
| Strings | Humanoid Worm Drake → Levia-Dragon - Daedalus |
| Rishid | Guardian Sphinx → Mystical Knight of Jackal |
| Ishizu Ishtar | Airknight Parshath → Shinato, King of a Higher Plane |
| Pandora | Dark Magician → Dark Magician of Chaos |
| Paradox Brothers | Sanga of the Thunder → Gate Guardian |
| Seto Kaiba | Blue-Eyes White Dragon → Obelisk the Tormentor |
| Yami Yugi | Dark Magician → Slifer the Sky Dragon |
| Pegasus J. Crawford | Thousand-Eyes Restrict → Reshef the Dark Being |
| Yami Marik | The Masked Beast → The Winged Dragon of Ra |

Tinh nhuệ gọi lá đầu ở tầng 1-8, lá sau từ tầng 9. Ba vị thần Ai Cập hiện thẳng lên sân nên không bị đưa xuống Mộ cuối lượt; Ra có sẵn 4000 công.

## Bộ bài và modify của kẻ địch

Từ tầng 19 (trận thường) và 17 (tinh nhuệ), kẻ địch chơi bộ `late`: bỏ các lá độn (`LATE_CUTS`), thêm các lá mạnh nhất chưa có (`LATE_POWER`).

| Loại | Đến tầng | Số lá có modify | Hạng | Lá có modify thứ 2 | thứ 3 |
|---|---|---|---|---|---|
| Thường | 5 | 0-0 | C | 0 | 0 |
| Thường | 8 | 1-2 | C/B | 0 | 0 |
| Thường | 14 | 2-4 | C/B | 0 | 0 |
| Thường | 19 | 4-6 | B/A | 0 | 0 |
| Thường | 24 | 6-8 | B/A/S | 1 | 0 |
| Tinh nhuệ | 8 | 3-5 | B/A | 0 | 0 |
| Tinh nhuệ | 16 | 4-6 | C/B/A | 1 | 0 |
| Tinh nhuệ | 24 | 5-7 | B/A | 1 | 0 |
| Trùm | 24 | 9-11 | B/A/S | 4 | 1 |
