# Ấn ký riêng của từng pack (B82–B135, v1.16)

Mỗi pack khởi đầu có 3 ấn ký riêng. Chúng nằm trong 2 lần quà combo (2 ấn ký khác nhau chưa có + 1 quà boss/modify) và xuất hiện giữa run với tỉ lệ thấp (`economy.json` → `start_packs.pack_sigil`: 8% / 12% / 16% theo số combo). Ấn ký tính cả lá bài lẫn ấn ký khi đếm sát thương hiệu ứng; mọi sát thương cộng thêm đi qua `damage()` trong `engine/journey/journey_env.lua` nên không lặp vô hạn.
Giá trị theo 4 bậc: Thường / Hiếm / Cực hiếm / Huyền thoại. Ấn ký có `race` chỉ xuất hiện khi bộ bài có đúng tộc đó.

## Long tộc (dragon)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B70 | Long hống | Quái Rồng của ta đánh quái thế thủ gây xuyên giáp, thêm X sát thương. | 400 / 550 / 750 / 1000 |
| B112 | Hơi thở rồng | 1 lần mỗi lượt, khi ta triệu hồi Rồng cấp 5 trở lên: phá 1 quái mặt ngửa ngẫu nhiên của địch có công không quá X. | 1600 / 2000 / 2400 / 9999 |
| B113 | Kho báu rồng | 1 lần mỗi lượt, khi Rồng của ta bị phá: ta hồi X% LP tối đa và thêm 1 Rồng cấp 4 trở xuống ngẫu nhiên từ Deck lên tay. | 8 / 11 / 14 / 20 |

## Chiến binh (warrior)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B71 | Huyết chiến | Mỗi khi quái Chiến Binh của ta phá quái trong chiến đấu: nó thêm X công đến hết trận. | 200 / 300 / 450 / 700 |
| B114 | Đội hình | Ta có từ 2 Chiến Binh mặt ngửa: Chiến Binh của ta thêm X công khi tấn công. | 500 / 800 / 1100 / 1600 |
| B115 | Viện quân | 1 lần mỗi lượt, khi Chiến Binh của ta bị phá trong chiến đấu: thêm 1 Chiến Binh cấp không quá X ngẫu nhiên từ Deck lên tay. | 3 / 4 / 5 / 7 |

## Pháp sư (caster)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B72 | Dòng ma lực | Mỗi lần ta kích hoạt Phép: quái Pháp Sư của ta thêm X công đến hết lượt. | 600 / 750 / 950 / 1250 |
| B116 | Vọng chú | 1 lần mỗi lượt, khi Phép của ta giải quyết xong, ta có Pháp Sư mặt ngửa và tay không quá X lá: ta rút 1 lá. | 4 / 5 / 6 / 8 |
| B117 | Phản chú | Khi địch kích hoạt Phép trong lúc ta có Pháp Sư mặt ngửa: địch mất X LP. | 600 / 800 / 1050 / 1400 |

## Ác ma (fiend)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B73 | Khế ước máu | Mỗi quái Ác Ma của ta bị phá: địch mất X LP. | 300 / 500 / 700 / 1000 |
| B118 | Tra tấn | 1 lần mỗi lượt, khi Ác Ma của ta gây sát thương chiến đấu: địch bỏ 1 lá ngẫu nhiên. Tay địch trống thì mất X LP. | 300 / 500 / 800 / 1200 |
| B119 | Hiến hồn | Ác Ma của ta thêm X công cho mỗi Ác Ma trong Mộ của ta (tối đa 5). | 100 / 150 / 220 / 320 |

## Cỗ máy (machine)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B74 | Nâng cấp | Đầu lượt ta: quái Máy mặt ngửa của ta thêm X công đến hết trận. | 200 / 300 / 400 / 550 |
| B120 | Tự hủy | 1 lần mỗi lượt, khi Máy của ta bị phá: phá 1 quái mặt ngửa ngẫu nhiên của địch có công không quá X. | 1800 / 2200 / 2600 / 9999 |
| B121 | Tái chế | Đầu lượt ta, nếu không có Máy trên sân: 1 Máy cấp không quá X ngẫu nhiên từ Mộ lên tay. | 4 / 5 / 6 / 8 |

## Dã thú (beast)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B75 | Bầy sói | Quái Thú và Thú Chiến Binh của ta thêm X công cho mỗi quái Thú/Thú Chiến Binh khác của ta trên sân. | 200 / 300 / 400 / 550 |
| B122 | Vồ mồi | Thú/Thú Chiến Binh của ta thêm X công trong lượt chúng được triệu hồi. | 500 / 750 / 1000 / 1400 |
| B123 | Nổi giận | Thú/Thú Chiến Binh của ta bị phá: các Thú/Thú Chiến Binh mặt ngửa khác của ta thêm X công đến hết trận. | 200 / 300 / 450 / 650 |

## Biển cả (sea)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B77 | Sóng ngầm | Mỗi lần quái Thủy tộc, Cá hoặc Hải Long của ta tấn công: địch mất X LP. | 350 / 450 / 600 / 850 |
| B126 | Triều rút | Đầu lượt ta, có từ 2 Thủy tộc/Cá/Hải Long: 1 quái mặt ngửa ngẫu nhiên của địch có công không quá X về tay. | 2000 / 2300 / 2600 / 9999 |
| B127 | Áp lực nước | Quái của địch mất X công cho mỗi Thủy tộc/Cá/Hải Long mặt ngửa của ta. | 250 / 300 / 350 / 450 |

## Côn trùng & Cây cỏ (swarm)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B78 | Nọc độc | Sau mỗi trận chiến của quái Côn Trùng, Thực Vật hoặc Bò Sát của ta: quái của địch đã chiến đấu mất X công và thủ đến hết trận. | 500 / 650 / 800 / 1100 |
| B128 | Sinh sôi | 1 lần mỗi lượt, khi Côn Trùng/Thực Vật/Bò Sát của ta bị phá trong chiến đấu: đặt úp thế thủ 1 quái cùng nhóm cấp không quá X từ Deck. | 3 / 4 / 5 / 6 |
| B129 | Ký sinh | Cuối lượt ta: địch mất X LP cho mỗi quái của địch có công thấp hơn công gốc. | 350 / 500 / 700 / 950 |

## Thiên thần (fairy)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B79 | Thánh vịnh | Đầu lượt ta: ta hồi X% LP tối đa cho mỗi quái Thiên Thần mặt ngửa của ta. | 2 / 3 / 5 / 8 |
| B130 | Phán xét | Mỗi lần ta hồi LP: địch mất X LP (tối đa 3 lần mỗi lượt). | 200 / 300 / 400 / 550 |
| B131 | Khiên thánh | 1 lần mỗi lượt, Thiên Thần của ta không bị phá, và ta hồi X% LP tối đa. | 5 / 7 / 10 / 14 |

## Xác sống (zombie)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B76 | Bất tử | Đầu lượt ta, nếu ta không có quái: Triệu hồi Đặc biệt 1 quái Xác Sống cấp X trở xuống ngẫu nhiên từ Mộ của ta. | 4 / 5 / 6 / 8 |
| B124 | Dịch bệnh | 1 lần mỗi lượt, khi Xác Sống của ta phá quái cấp không quá X của địch: quái đó về sân ta khi hết Battle Phase. | 4 / 5 / 6 / 8 |
| B125 | Trở dậy | Mỗi lần Xác Sống của ta được triệu hồi từ Mộ: địch mất X LP. | 400 / 600 / 850 / 1200 |

## Bầu trời (sky)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B80 | Không kích | Quái Điểu Thú và Lôi tộc của ta tấn công trực tiếp: gây thêm X sát thương. | 500 / 650 / 800 / 1000 |
| B132 | Bổ nhào | Điểu Thú/Lôi tộc của ta được tấn công trực tiếp dù địch có quái. Khi đó chỉ gây X% sát thương. | 60 / 75 / 90 / 100 |
| B133 | Thiên lôi | 1 lần mỗi lượt, khi ta triệu hồi Điểu Thú/Lôi tộc: quái có công cao nhất của địch mất X công đến hết trận. | 500 / 700 / 900 / 1200 |

## Đá & Lửa (earth)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B81 | Dung nham | Đầu lượt địch: địch mất X LP cho mỗi quái Đá, Hỏa tộc hoặc Khủng Long mặt ngửa của ta. | 300 / 400 / 500 / 700 |
| B134 | Động đất | 1 lần mỗi lượt, khi ta Triệu hồi Hiến tế hoặc lật Đá/Hỏa/Khủng Long: phá 1 Phép/Bẫy ngẫu nhiên của địch, địch mất X LP. | 500 / 700 / 900 / 1200 |
| B135 | Khiên đá | 1 lần mỗi lượt, khi Đá/Hỏa/Khủng Long thế thủ của ta bị tấn công: nó không bị phá trong trận đó, địch mất X LP. | 600 / 800 / 1000 / 1400 |

## Hỏa công (burn)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B82 | Châm dầu | Trong mỗi lượt, mỗi lần địch nhận sát thương hiệu ứng do bài hoặc ấn kí của ta gây ra: lần đó mạnh thêm X%, cộng dồn tối đa 3 lần. Hết lượt tính lại từ đầu. | 8 / 12 / 16 / 22 |
| B83 | Bỏng rát | Mỗi lần địch hồi LP: địch mất X LP (tối đa 3 lần mỗi lượt). | 300 / 500 / 700 / 1000 |
| B84 | Tro tàn | 1 lần mỗi lượt, khi tổng sát thương hiệu ứng địch nhận trong lượt đạt X: ta rút 1 lá. | 1800 / 1500 / 1200 / 800 |

## Lật úp (flip)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B85 | Phục kích | 1 lần mỗi lượt, khi quái của ta được lật ngửa: phá 1 quái mặt ngửa ngẫu nhiên của địch có công không quá X. | 1900 / 2300 / 2700 / 9999 |
| B86 | Ẩn mình | Cuối lượt ta: úp lại (thế thủ) tối đa X quái Lật mặt ngửa của ta. | 2 / 3 / 4 / 5 |
| B87 | Mật thư | 1 lần mỗi lượt, khi quái của ta được lật ngửa và tay ta có không quá X lá: ta rút 1 lá. | 4 / 5 / 6 / 8 |

## Đế vương (monarch)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B88 | Chiếu chỉ | Khi ta Triệu hồi Hiến tế: phá 1 Phép/Bẫy ngẫu nhiên của địch, địch mất X LP. | 300 / 600 / 900 / 1300 |
| B89 | Ngai vàng | 1 lần mỗi lượt, khi ta Triệu hồi Hiến tế: ta rút 1 lá, quái đó thêm X công. | 200 / 400 / 600 / 900 |
| B90 | Cống phẩm | Mỗi quái của ta bị hiến tế: ta hồi X% LP tối đa. | 5 / 8 / 11 / 16 |

## Hỗn mang (chaos)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B91 | Song cực | Mộ của ta có cả quái QUANG và TỐI: quái của ta thêm X công. | 600 / 800 / 1050 / 1400 |
| B92 | Hư không | Mỗi lá của ta bị loại khỏi cuộc chơi: địch mất X LP (tối đa 3 lá mỗi lượt). | 450 / 600 / 800 / 1100 |
| B93 | Hoàn dương | Đầu lượt ta: tối đa X quái ngẫu nhiên của ta đang bị loại trở về Mộ. | 2 / 3 / 4 / 6 |

## Trang bị (equip)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B94 | Song đao | Quái của ta có Trang bị được đánh 2 lần mỗi Battle Phase. Đòn thứ 2 gây X% sát thương chiến đấu. | 25 / 50 / 75 / 100 |
| B95 | Rèn lại | 1 lần mỗi lượt, tối đa X lần mỗi trận: Trang bị của ta từ sân vào Mộ thì về tay. | 2 / 4 / 6 / 99 |
| B96 | Giáp sống | Quái của ta có Trang bị thêm X thủ, và 1 lần mỗi lượt không bị phá. | 300 / 500 / 800 / 1200 |

## Mãnh thú (zoo)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B97 | Săn đuổi | 1 lần mỗi lượt, khi quái của ta phá quái của địch trong chiến đấu: nó được đánh tiếp và thêm X công đến hết lượt. | 200 / 400 / 700 / 1000 |
| B98 | Gầm thét | Khi quái có công từ X trở lên của ta tấn công: địch không được kích hoạt Bẫy đến hết Damage Step. | 2500 / 2200 / 1900 / 0 |
| B99 | Khát máu | Quái của ta gây sát thương chiến đấu cho địch: nó thêm X công đến hết trận. | 250 / 400 / 600 / 900 |

## Ninja thứ nguyên (ninja)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B100 | Ám sát | 1 lần mỗi lượt, sau khi quái của ta chiến đấu: loại khỏi cuộc chơi quái của địch vừa chiến đấu nếu công gốc không quá X. | 1900 / 2200 / 2500 / 9999 |
| B101 | Khe nứt | Mỗi lá bị loại khỏi cuộc chơi, của bất kỳ ai: địch mất X LP (tối đa 3 lá mỗi lượt). | 300 / 400 / 500 / 700 |
| B102 | Phân thân | 1 lần mỗi lượt, cuối lượt: 1 quái cấp không quá X của ta bị loại trong lượt đó trở lại sân. | 4 / 5 / 6 / 12 |

## Phong ấn (skilldrain)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B103 | Câm lặng | Mỗi khi địch kích hoạt hiệu ứng quái: địch mất X LP. | 200 / 260 / 330 / 450 |
| B104 | Giải phóng | Quái của ta có công gốc từ X trở lên không bị ảnh hưởng bởi hiệu ứng Bẫy của địch. | 2400 / 2200 / 1900 / 1600 |
| B105 | Cưỡng chế | Mỗi lần địch Triệu hồi Đặc biệt: địch mất X LP. | 250 / 350 / 450 / 600 |

## Pacman (pacman)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B106 | Bóng ma | 1 lần mỗi lượt, khi quái úp của ta bị tấn công: nó không bị phá trong trận đó, quái tấn công mất X công đến hết trận. | 200 / 350 / 500 / 800 |
| B107 | Mê lộ | Mỗi lần địch tấn công quái úp của ta: địch mất X LP. | 400 / 600 / 800 / 1100 |
| B108 | Tái ẩn | Mỗi quái mặt ngửa của ta chuyển sang mặt úp: địch mất X LP (tối đa 3 lần mỗi lượt). | 250 / 350 / 450 / 600 |

## Dê kiểm soát (goat)

| Mã | Tên | Hiệu ứng | Giá trị |
|---|---|---|---|
| B109 | Bầy dê | Đầu trận: X Token Dê trên sân ta, thế thủ. | 2 / 2 / 3 / 4 |
| B110 | Sừng dê | Token của ta thêm X công và thủ. | 800 / 1200 / 1600 / 2100 |
| B111 | Hiến dê | Token của ta rời sân: ta hồi X% LP tối đa mỗi Token. Lần đầu mỗi lượt, ta rút 1 lá. | 5 / 7 / 10 / 14 |

# Hệ của các pack (B136–B141, 2026-12-22)

Mỗi pack thuộc 2 trong 6 hệ (`PACK_TRAITS` trong `tools/build_journey_data.py`). Mở 3 / 5 pack **khác nhau** cùng hệ thì cuối lượt chọn pack nhận ấn ký hệ ở bậc Thường / Cực hiếm (`economy.json` → `start_packs.traits`). Mở lại pack cũ không tính thêm. Từ vòng 2, lá thứ 5 của pack là lá nối: chọn 1 trong 3 lá của hệ đang theo. Mở một pack đủ 6 lần thì nhận các ấn ký riêng còn thiếu ở bậc Thường (`start_packs.awaken`). Khi sinh dữ liệu, mỗi pack phải có ít nhất 5 lá hợp với từng hệ (`trait_fit`).

| Hệ | Pack | Mã | Ấn ký | Hiệu ứng | Giá trị |
|---|---|---|---|---|---|
| Giao chiến | Long tộc, Chiến binh, Dã thú, Bầu trời, Trang bị, Mãnh thú, Ninja thứ nguyên, Phong ấn | B136 | Giao chiến | Mỗi khi quái của ta phá quái trong chiến đấu: nó thêm X công đến hết trận. | 200 / 300 / 400 / 600 |
| Úp lật | Pháp sư, Dã thú, Biển cả, Côn trùng & Cây cỏ, Xác sống, Lật úp, Pacman, Dê kiểm soát | B137 | Thủ thế | Khi quái úp của ta bị tấn công: nó thêm X thủ đến hết trận. | 300 / 500 / 700 / 1000 |
| Phép thuật | Pháp sư, Hỏa công, Lật úp, Đế vương, Hỗn mang, Trang bị, Dê kiểm soát | B138 | Dưỡng thuật | 1 lần mỗi lượt, khi Phép của ta giải quyết xong: ta hồi X LP. | 200 / 350 / 500 / 800 |
| Hiến tế | Long tộc, Cỗ máy, Biển cả, Thiên thần, Bầu trời, Đá & Lửa, Đế vương | B139 | Hoàn tế | 1 lần mỗi lượt, tối đa X lần mỗi trận, khi ta Triệu hồi Hiến tế: 1 quái ngẫu nhiên vừa bị hiến tế về tay. | 1 / 2 / 4 / 99 |
| Mộ địa | Chiến binh, Ác ma, Côn trùng & Cây cỏ, Xác sống, Hỗn mang, Mãnh thú, Ninja thứ nguyên | B140 | Vong linh | 1 lần mỗi lượt, khi quái của ta vào Mộ: địch mất X LP. | 200 / 350 / 500 / 800 |
| Thiêu đốt | Ác ma, Cỗ máy, Thiên thần, Đá & Lửa, Hỏa công, Phong ấn, Pacman | B141 | Lửa lan | Cuối mỗi lượt: địch mất thêm X% tổng sát thương hiệu ứng mà bài và ấn ký của ta đã gây ra trong lượt đó. | 8 / 12 / 16 / 24% |
