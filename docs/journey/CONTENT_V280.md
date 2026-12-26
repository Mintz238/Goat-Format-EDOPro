# Nội dung Hành Trình v2.8.0 (2026-12-26)

50 modify và 25 ấn ký mới. Yêu cầu của người chơi: không lặp với cái đã có, dùng được ở cả hành trình thường lẫn tháp vô tận, và thật độc đáo.

Số liệu nằm ở `data/journey/` (modify sinh từ `tools/build_journey_data.py`, ấn ký sửa tay ở `environments.json`). Luật nằm ở `engine/journey/journey_mods2.lua` và `journey_sigils2.lua`, hai tệp này được nạp ở cuối `journey_mods.lua` và `journey_env.lua`. Kiểm tra từng cái, mỗi mức, cả hai phe: `tools/journey_sim/tests_n_mods4.py` và `tests_n_sig3.py`.

Số ghi ở đây là số lúc đầu. Ở tháp vô tận, modify và ấn ký có `scale` mạnh lên theo kẻ địch (xem AI_MODIFY.md, mục “Endless growth”).

## Modify mới

| id | Tên | Nhóm | Tác dụng | Mức |
|---|---|---|---|---|
| aftershock | Đòn Vọng | monster | Khi lá này gây sát thương chiến đấu: đầu lượt kế của bạn, đối thủ chịu thêm {v}% sát thương đó. | 50C / 80B / 130A |
| aging | Ủ Lâu Năm | monster | Đầu mỗi lượt của bạn, nếu lá này ở trên tay: +{v} ATK trong trận này. | 200C / 350B / 600A |
| cannibal | Ăn Thịt Đồng Loại | monster | Đầu lượt của bạn: phá hủy quái khác yếu nhất của bạn nếu nó yếu hơn lá này, lá này +{v}% ATK của nó. | 100C / 160B / 250A |
| corpse_eater | Ăn Xác | monster | Khi lá này được triệu hồi thành công: loại bỏ quái mạnh nhất trong Mộ của hai bên, lá này +{v}% ATK cuối cùng của nó. | 25C / 45B / 80A |
| curse_touch | Lời Nguyền Cuối | monster | Khi lá này bị phá hủy trong chiến đấu: quái đã giao chiến với nó mất {v}% ATK vĩnh viễn. | 30C / 50B / 80A |
| double_tribute | Vật Tế Kép | monster | Lá này được tính là 2 vật hiến tế khi bạn Triệu hồi bằng hiến tế. | 1B |
| evolve | Tiến Hóa | monster | Sau {v} lượt của bạn ở trên sân mặt ngửa: ATK của lá này nhân đôi. | 3C / 2B / 1A |
| guardian | Thế Mạng | monster | Khi quái khác của bạn sắp bị phá hủy trong chiến đấu: lá này bị phá hủy thay. | 1C |
| hibernate | Ngủ Đông | monster | Cuối mỗi lượt của cả hai bên, nếu lá này đang úp trên sân: +{v} ATK và DEF trong trận này. | 250C / 450B / 800A |
| kin_call | Gọi Đồng Tộc | monster | Khi lá này bị phá hủy trong chiến đấu: Triệu hồi Đặc biệt từ Deck ngẫu nhiên 1 quái cùng Loại có Cấp thấp hơn, ở thế thủ. | 1A |
| lucky_die | Số May | monster | Khi lá này tấn công: tung xúc xắc, +{v} ATK nhân số chấm trong trận đánh đó. | 150C / 250B / 400A |
| mentor | Sư Phụ | monster | Mỗi khi lá này phá hủy quái trong chiến đấu: 1 quái ngẫu nhiên trong Deck của bạn +{v} ATK mãi mãi. | 150C / 300B / 500A |
| mirage | Ảo Ảnh | monster | Khi lá này bị tấn công: tung xu, ngửa thì đòn tấn công bị vô hiệu. | 1B |
| momentum | Đà Tiến | monster | Mỗi lượt liên tiếp của bạn mà lá này tấn công: +{v} ATK. Bỏ một lượt không tấn công thì mất hết. | 300C / 500B / 900A |
| overheat | Quá Nhiệt | monster | Lá này tấn công được 3 lần mỗi Pha Chiến Đấu; sau mỗi đòn, ATK của nó chỉ còn {v}% đến hết lượt. | 50A / 75S |
| petrify | Ánh Mắt Hóa Đá | monster | Quái giao chiến với lá này mà còn sống không thể tấn công trong lượt kế của người điều khiển nó. | 1B |
| possess | Nhập Hồn | monster | Khi lá này bị phá hủy trong chiến đấu: bạn điều khiển quái đã giao chiến với nó đến hết lượt kế của bạn. | 1A |
| rainbow | Ngũ Sắc | monster | +{v} ATK cho mỗi Thuộc tính khác nhau của các quái mặt ngửa trên sân (cả hai bên). | 250C / 400B / 650A |
| reborn_deck | Luân Hồi | monster | Khi lá này từ sân vào Mộ: xáo nó về Deck, với thêm {v} ATK trong trận này. | 600C / 1000B / 1600A |
| silent_strike | Đòn Câm Lặng | monster | Khi lá này tấn công: đối thủ không thể kích hoạt Phép/Bẫy đến hết trận đánh đó. | 1A |
| survivor | Tôi Luyện | monster | Mỗi khi lá này sống sót sau một trận đánh: +{v} ATK và DEF mãi mãi. (đã tích: +{n} ATK/DEF) | 60C / 120B / 200A |
| swarm | Đông Đảo | monster | +{v} ATK cho mỗi bản sao khác của lá này trong bộ bài của bạn (tính lúc vào trận). | 100C / 180B / 300A |
| taunt | Khiêu Khích | monster | Khi lá này mặt ngửa trên sân: quái của đối thủ chỉ có thể tấn công nó. | 1B |
| wanted | Truy Nã | monster | Khi lá này được triệu hồi thành công: đánh dấu quái mạnh nhất của đối thủ. Khi quái đó rời sân: rút {v} lá. | 1B / 2A |
| legend | Huyền Thoại | normal_monster | +{v} ATK cho mỗi modify trên lá này. | 150C / 250B / 400A |
| dread_lord | Uy Áp | tribute_monster | Khi lá này được triệu hồi bằng hiến tế: mọi quái mặt ngửa của đối thủ mất {v} ATK vĩnh viễn. | 600C / 1000B / 1700A |
| flip_call | Phục Binh | flip_monster | Khi lá này được lật mặt ngửa: Triệu hồi Đặc biệt từ Deck ngẫu nhiên 1 quái Lật cấp 4 trở xuống, úp ở thế thủ. | 1A |
| flip_curse | Đòn Ngược | flip_monster | Khi lá này bị tấn công và lật mặt ngửa: ATK của quái tấn công thành 0 đến hết lượt. | 1A |
| fusion_legacy | Tinh Hoa | fusion_monster | Khi lá này được Triệu Hồi Dung Hợp: +{v}% tổng ATK của các nguyên liệu. | 15C / 25B / 45A |
| unfuse | Tách Thể | fusion_monster | Khi lá này bị phá hủy trên sân: Triệu hồi Đặc biệt tối đa {v} nguyên liệu Dung Hợp của nó từ Mộ của bạn. | 1B / 3A |
| ritual_echo | Vọng Nghi Lễ | ritual_monster | Khi lá này được Triệu Hồi Nghi Lễ: thêm ngẫu nhiên 1 lá Phép Nghi Lễ từ Mộ của bạn lên tay. | 1B |
| spirit_gift | Truyền Linh | spirit_monster | Khi lá này từ sân trở về tay: 1 quái khác ngẫu nhiên trên tay bạn +{v} ATK mãi mãi. | 100C / 200B / 350A |
| spirit_tide | Thủy Triều | spirit_monster | Khi lá này từ sân trở về tay: trả ngẫu nhiên 1 quái của đối thủ về tay. | 1A |
| barricade | Chướng Ngại | continuous | Khi lá này mặt ngửa trên sân: mỗi lượt quái của đối thủ chỉ tấn công được tối đa {v} lần. | 2B / 1A |
| relief | Tiếp Viện | continuous | Khi lá này mặt ngửa trên sân: mỗi lượt 1 lần, khi quái của bạn bị phá hủy, Triệu hồi Đặc biệt ngẫu nhiên 1 quái cấp 4 trở xuống từ tay bạn. | 1B |
| reflect | Giáp Phản | equip | Đối thủ chịu thay sát thương chiến đấu bạn phải nhận từ các trận đánh của quái được trang bị lá này. | 1A |
| soul_blade | Ma Kiếm | equip | Quái được trang bị lá này được thêm ATK bằng {v}% ATK của quái mạnh nhất của đối thủ. | 20C / 35B / 60A |
| collapse | Sụp Đổ | persistent | Khi lá này rời sân lúc đang mặt ngửa: phá hủy ngẫu nhiên 1 lá trên sân của đối thủ. | 1A |
| alchemy | Giả Kim | spelltrap | Sau khi lá này giải quyết xong: nhận {v} vàng sau trận (mỗi trận tối đa 3 lần). | 6C / 12B / 20A |
| drop_in | Nhảy Dù | spelltrap | Sau khi lá này giải quyết xong: Triệu hồi Đặc biệt ngẫu nhiên 1 quái cấp 4 trở xuống từ tay bạn. | 1B |
| flock | Thả Dê | spelltrap | Sau khi lá này giải quyết xong: Triệu hồi Đặc biệt {v} Token Dê ở thế thủ. | 1C / 2B / 3A |
| grave_theft | Trộm Mộ | spelltrap | Sau khi lá này giải quyết xong: lấy ngẫu nhiên 1 lá Phép từ Mộ của đối thủ lên tay bạn. | 1A |
| mulligan | Chia Lại Bài | spelltrap | Sau khi lá này giải quyết xong: đặt cả tay xuống đáy Deck, rồi rút lại chừng ấy lá và thêm {v} lá. | 1B / 2A |
| null_ward | Kết Giới Câm | spelltrap | Sau khi lá này giải quyết xong: lá Phép/Bẫy kế tiếp mà đối thủ kích hoạt bị vô hiệu; lá đáng lẽ ở lại sân thì vào Mộ. | 1A |
| omen | Điềm Gở | spelltrap | Sau khi lá này giải quyết xong: cuối lượt thứ 2 của đối thủ kể từ đó, đối thủ mất {v}% LP lúc vào trận của họ. | 4C / 7B / 11A |
| propagate | Nhân Giống | spelltrap | Sau khi lá này giải quyết xong: cuối lượt đó, úp 1 bản sao không có modify của nó xuống sân của bạn. | 1A |
| return_exile | Gọi Về | spelltrap | Sau khi lá này giải quyết xong: thêm ngẫu nhiên 1 lá đang bị loại bỏ của bạn lên tay. | 1B |
| sanctuary | Thánh Địa | spelltrap | Sau khi lá này giải quyết xong: bạn không nhận sát thương chiến đấu đến hết lượt kế tiếp. | 1A |
| storm | Bão Phép | spelltrap | Sau khi lá này giải quyết xong: gây {v} sát thương cho mỗi lá Phép/Bẫy đã được kích hoạt trong lượt này. | 150C / 250B / 400A |
| swap_atk | Tráo Gươm | spelltrap | Sau khi lá này giải quyết xong: quái yếu nhất của bạn và quái mạnh nhất của đối thủ đổi ATK cho nhau đến hết lượt. | 1A |

## Ấn ký mới

Mức theo thứ tự Thường, Hiếm, Cực hiếm, Huyền thoại. “Chỉ bạn” = địch không bao giờ có.

| id | Tên | Tác dụng | Mức | |
|---|---|---|---|---|
| B158 | Giờ thứ 25 | Cứ {v} lượt của bạn: địch mất lượt kế tiếp. | 7 / 6 / 5 / 4 | chỉ bạn, chỉ một |
| B159 | Hợp xướng sắc màu | Quái của bạn thêm {v} ATK cho mỗi thuộc tính khác nhau trong các quái mặt ngửa của bạn. | 100 / 150 / 220 / 350 | mạnh lên ở tháp |
| B160 | Vay nặng lãi | Đầu trận: bạn rút {v} lá. 2 lượt đầu của bạn không có Pha Rút Bài. | 3 / 4 / 5 / 6 | chỉ bạn, chỉ một |
| B161 | Tay không bắt giặc | Khi trên tay bạn không còn lá nào: quái của bạn thêm {v}% ATK gốc. | 30 / 45 / 65 / 100 |  |
| B162 | Hồi kết | Từ lượt thứ {v} của bạn: địch chịu sát thương gấp đôi. | 9 / 8 / 7 / 6 | chỉ bạn, chỉ một |
| B163 | Kẻ giật dây | Đầu lượt bạn: quái mặt ngửa yếu nhất của địch sang phe bạn đến hết lượt ({v} lần mỗi trận). | 1 / 2 / 3 / 5 | chỉ bạn |
| B164 | Thợ vá | Phép/Bẫy của bạn bị địch phá: cuối lượt đó trở về tay ({v} lá mỗi trận). | 1 / 2 / 3 / 5 |  |
| B165 | Tổng tiến công | Đòn tấn công thứ 2 của bạn trong một lượt: bạn rút 1 lá, quái của bạn thêm {v} ATK đến hết lượt. | 300 / 450 / 700 / 1100 | mạnh lên ở tháp |
| B166 | Tro giấy | Mỗi lá bạn bỏ từ tay xuống Mộ: địch mất {v} LP (tối đa 5 lá mỗi lượt). | 250 / 400 / 600 / 900 | mạnh lên ở tháp |
| B167 | Đại phục sinh | 1 lần mỗi trận, đầu lượt bạn mà Mộ của bạn có ít nhất {v} quái: quái mạnh nhất trong Mộ trở lại sân. | 9 / 7 / 6 / 5 | chỉ một |
| B168 | Phong ấn mở màn | Phép/Bẫy đầu tiên địch kích hoạt trong một lượt bị vô hiệu; lá đáng lẽ ở lại sân thì vào Mộ ({v} lần mỗi trận). | 1 / 2 / 3 / 5 | chỉ bạn |
| B169 | Thùng phá sảnh | Đầu Pha Chiến Đấu của bạn, xét cấp các quái của bạn: một đôi thì chúng thêm {v} ATK đến hết lượt; sảnh 3 quái: gấp 2; 3 quái cùng cấp: gấp 3; 4 quái cùng cấp: gấp 5. | 150 / 250 / 350 / 500 | mạnh lên ở tháp |
| B170 | Tốc chiến tốc thắng | Mỗi trận thắng trong 8 lượt trở xuống: mọi quái của bạn thêm {v} ATK mãi mãi (đang +{n}). | 60 / 100 / 140 / 200 | chỉ bạn, mạnh lên ở tháp |
| B171 | Giận âm ỉ | Đầu lượt bạn: quái của bạn thêm ATK bằng {v}% số LP bạn mất từ đầu lượt trước của bạn, đến hết lượt. | 20 / 35 / 50 / 80 | chỉ bạn |
| B172 | Quay ngược đồng hồ | 1 lần mỗi trận, khi LP của bạn xuống dưới một nửa mức đầu lượt gần nhất của bạn, kể cả về 0: lấy lại {v}% số LP vừa mất, và bạn không nhận sát thương đến hết lượt. | 20 / 35 / 55 / 80 | chỉ bạn |
| B173 | Rương không đáy | Đầu lượt bạn, cứ {v} lượt 1 lần: 1 lá ngẫu nhiên trong toàn bộ trò chơi lên tay bạn. | 4 / 3 / 2 / 1 | chỉ bạn, chỉ một |
| B174 | Độc cô cầu bại | Khi bạn chỉ có 1 quái trên sân: nó thêm {v}% ATK gốc, và lần đầu mỗi lượt không bị phá trong chiến đấu. | 30 / 45 / 65 / 100 |  |
| B175 | Đồng xu hai mặt | Tung đồng xu hoặc xúc xắc cho bài của bạn: mỗi kết quả xấu có {v}% cơ hội thành kết quả tốt nhất. | 35 / 50 / 65 / 85 | chỉ bạn, hẹp, chỉ một |
| B176 | Huyết tế | LP mà bài của bạn bắt bạn trả hoặc mất: quái của bạn thêm {v}% lượng đó thành ATK đến hết trận. | 20 / 30 / 45 / 70 | chỉ bạn |
| B177 | Sương mù chiến tranh | Quái của địch mất {v} ATK cho mỗi lá đang úp trên sân của bạn. | 100 / 150 / 200 / 300 | mạnh lên ở tháp |
| B178 | Thường dân nổi dậy | Quái Thường (không hiệu ứng) của bạn thêm {v} ATK/DEF và không chịu tác dụng Bẫy của địch. | 400 / 600 / 900 / 1300 | chỉ bạn, hẹp, chỉ một, mạnh lên ở tháp |
| B179 | Cặn dung hợp | Khi bạn Triệu Hồi Dung Hợp: 1 nguyên liệu ngẫu nhiên từ Mộ về tay bạn ({v} lần mỗi trận). | 1 / 2 / 3 / 5 | chỉ bạn, hẹp |
| B180 | Chén tràn | Lượt của bạn kết thúc khi LP của bạn còn từ 60% LP tối đa: cho tới đầu lượt sau của bạn, mọi sát thương bạn nhận giảm {v}%. | 25 / 35 / 45 / 60 |  |
| B181 | Tương khắc | Quái của bạn đấu với quái thuộc tính khắc nhau (LỬA–NƯỚC, GIÓ–ĐẤT, ÁNH SÁNG–BÓNG TỐI) thêm {v} ATK trong trận chiến đó. Phá được quái đó: bạn rút 1 lá (1 lần mỗi lượt). | 500 / 800 / 1200 / 2000 | mạnh lên ở tháp |
| B182 | Sao chổi | 1 lần mỗi trận, đầu lượt thứ {v} của bạn: phá mọi lá trên sân địch. | 9 / 8 / 7 / 6 | chỉ bạn, chỉ một |

## Ghi chú luật

- Tốc Chiến Tốc Thắng (B170): `growOnWin` trong `run.ts` chỉ cộng khi trận thắng trong `max_turns` lượt; trận không rõ số lượt thì không cộng.
- Rương Không Đáy (B173): trang chọn sẵn 40 lá (`runtimeModData`), mở lại trận thì vẫn là những lá đó.
- Giờ Thứ 25 (B158) và Đồng Xu Hai Mặt (B175): bản thứ hai không thêm gì, nên Gương Song Sinh không nhân đôi chúng (`ONE_IS_ENOUGH`).
- Kết Giới Câm và Phong Ấn Mở Màn dùng chung `Journey.cancel`: lá đáng lẽ ở lại sân (Duy Trì, Môi Trường, Trang Bị) thì vào Mộ.
