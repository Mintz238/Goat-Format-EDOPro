# Các pack nối với nhau thế nào (2026-12-24)

Người mới từng gặp bộ bài rời rạc: mở sáu pack khác nhau thì được ba mươi lá không giúp gì nhau. Bốn phần dưới đây sửa việc đó. Dữ liệu viết tay ở `tools/pack_synergy.py`; `tools/build_journey_data.py` tạo ra `data/journey/packs.json` và `data/journey/synergy.json`; luật ở `app/src/journey/synergy.ts`; phần hiện ra màn hình ở `app/src/ui/DeckTies.tsx`.

## 1. Mỗi lá "cho" gì và "cần" gì

Trong `synergy.json`, mỗi lá có `g` (thứ nó cho), `n` (thứ nó cần) và `r` (vai trò). Hai lá **hợp nhau** khi lá này có thứ lá kia cần. Một nhu cầu là một nhãn, một Tộc, hoặc một Hệ kèm mức công tối đa.

| Nhãn | Hiện cho người chơi |
| --- | --- |
| `fodder` | Vật tế |
| `big` | Quái Cấp 5 trở lên |
| `flip` | Quái Lật |
| `equip` | Trang Bị |
| `hitter` | Quái từ 1700 công |
| `wild` | Quái to có điểm yếu |
| `crowd` | Sân đông quái |
| `grave` | Mộ nhiều quái |
| `spare` | Lá để bỏ |
| `banish` | Quái đã bị loại |
| `burn` | Bài đốt máu |
| `stall` | Lá cầm chân |
| `heal` | Lá hồi LP |
| `spell` | Bài Phép |
| `trap` | Bẫy |

Dùng ở đâu:

- Lá rút từ pack: mỗi lá hợp với bộ bài được cộng thêm trọng số (`link_weight` 0.5, tối đa `link_max` 6 lá).
- Lá nối từ lần mở thứ hai: một lá cho vai trò đang thiếu nhất, một lá hợp với nhiều lá nhất, một lá của hệ đang theo. Nếu vừa ghép được công thức thì cả ba là lá cầu nối của công thức đó.
- Phần thưởng trận và cửa hàng: lá đầu tiên luôn là lá giúp bộ bài, các lá sau có 35% (`fit_chance`). Bộ bài đã đủ quái lớn thì không mời thêm quái lớn.
- Dưới mỗi lá mời có một nhãn: `✨ công thức`, `Đang thiếu: ...`, `Hợp n lá` hoặc `Đã đủ quái lớn`.

## 2. Công thức: hai pack thành một bộ bài

Dựa trên các bộ bài GOAT đã được chơi thật. Từ lần mở thứ hai luôn có ít nhất một pack ghép được công thức với pack đã mở.

| Pack | Công thức | Cách chơi |
| --- | --- | --- |
| Long tộc + Trang bị | Rồng Giáp Sắt | Trang bị cho Rồng rồi đánh xuyên thủ. |
| Long tộc + Bầu trời | Bá Chủ Bầu Trời | Núi cho Rồng, Chim và Sấm thêm 200 công cùng lúc. |
| Long tộc + Đế vương | Long Đế | Rồng nhỏ làm vật tế, Rồng lớn và Đế vương dọn sân. |
| Chiến binh + Hỗn mang | Chiến Binh Hỗn Mang | Chiến binh Sáng và Tối đánh trước, rồi vào Mộ gọi Hỗn mang. |
| Chiến binh + Trang bị | Một Nhát Quyết Định | Dồn Trang Bị lên một chiến binh rồi kết thúc trong một lượt. |
| Chiến binh + Ninja thứ nguyên | Đội Đặc Nhiệm | Quái nào đụng vào cũng bị loại khỏi trận. |
| Pháp sư + Lật úp | Ảo Thuật Lật Bài | Lật pháp sư để phá quái và dùng lại Phép. |
| Pháp sư + Ác ma | Bóng Đêm | Yami cho cả Pháp sư lẫn Ác ma thêm 200 công. |
| Pháp sư + Trang bị | Kiếm Phép | Càng dùng Phép, pháp sư càng mạnh. |
| Ác ma + Phong ấn | Quỷ Đứt Xích | Skill Drain xóa điểm yếu của những con quái to rẻ. |
| Ác ma + Xác sống | Nghĩa Địa Thức Giấc | Quái nhỏ chết đi gọi quái to ra thay. |
| Cỗ máy + Đế vương | Cỗ Máy Đế Chế | Cướp quái địch làm vật tế cho cỗ máy lớn. |
| Cỗ máy + Phong ấn | Cỗ Máy Vô Cảm | Rồng Máy 2800 công ra sân không cần vật tế khi có Skill Drain. |
| Cỗ máy + Hỏa công | Pháo Đài | Máy bắn mỗi lượt, địch cháy dần. |
| Dã thú + Côn trùng & Cây cỏ | Rừng Rậm | Forest cho Thú, Côn trùng và Cây thêm 200 công. |
| Dã thú + Mãnh thú | Bầy Thú Hoang | Bò Nổi Giận cho cả đàn đánh xuyên thủ. |
| Dã thú + Phong ấn | Thú Dữ Đứt Cương | Toàn quái từ 1700 công, đánh từ lượt đầu. |
| Biển cả + Đế vương | Thủy Triều Đế Vương | Quái Nước tự gọi nhau làm vật tế cho Đế vương. |
| Biển cả + Lật úp | Vực Sâu | Lật chim cánh cụt, trả cả sân địch về tay. |
| Biển cả + Côn trùng & Cây cỏ | Đầm Lầy | Đại Dương giảm cấp mọi quái Nước, kể cả thằn lằn to. |
| Côn trùng & Cây cỏ + Pacman | Bọ Úp Lật | Mỗi lượt lật một con bọ, mỗi lượt phá một lá. |
| Thiên thần + Hỗn mang | Thiên Thần Sa Ngã | Thiên thần Sáng nuôi Mộ cho Hỗn mang. |
| Thiên thần + Hỏa công | Lửa Thiên Đường | Mỗi lần bạn hồi LP, địch bị đốt. |
| Thiên thần + Dê kiểm soát | Kỵ Sĩ Trời | Dọn đường cho Kỵ Sĩ Trời đánh để rút bài. |
| Xác sống + Đá & Lửa | Hoang Mạc | Hoang Mạc cho Xác sống, Đá và Khủng long thêm 200 công. |
| Xác sống + Pacman | Kim Tự Tháp | Úp rồi lật mỗi lượt: rút bài, trả quái, đốt máu. |
| Bầu trời + Đế vương | Sấm Sét Đế Vương | Chim nhỏ làm vật tế, Sấm Đế phá quái ngay khi ra sân. |
| Bầu trời + Hỗn mang | Bão Hỗn Mang | Rồng Sấm vừa thêm bài vừa bỏ quái Sáng vào Mộ. |
| Đá & Lửa + Mãnh thú | Đất Nổi Giận | Chuột gọi quái Đất, quái Đất đánh liên tục. |
| Đá & Lửa + Hỏa công | Núi Lửa | Rùa gọi Rồng Mặt Trời, mỗi lượt địch cháy thêm. |
| Hỏa công + Mãnh thú | Gấu Trúc Đốt Nhà | Địch càng đông quái, Gấu Trúc càng khỏe và càng cháy đau. |
| Hỏa công + Pacman | Khóa Và Đốt | Cầm chân địch, Chim Tàng Hình đốt 1000 mỗi lần lật. |
| Lật úp + Dê kiểm soát | Dê Lật Bài | Dê che cho quái Lật, quái Lật kéo bài về tay. |
| Lật úp + Pacman | Lật Không Ngừng | Quái tự úp lại, lượt nào cũng lật. |
| Đế vương + Dê kiểm soát | Đế Vương Cướp Hồn | Dùng chính quái địch làm vật tế. |
| Hỗn mang + Dê kiểm soát | Hỗn Mang Kiểm Soát | Đổi từng lá với địch, kết thúc bằng Hỗn mang. |
| Hỗn mang + Ninja thứ nguyên | Trở Về Từ Dị Giới | Loại quái của mình ra ngoài rồi gọi tất cả về một lúc. |
| Ninja thứ nguyên + Mãnh thú | Thú Dị Giới | Bazoo ăn Mộ để to lên, Dimension Fusion gọi chúng về. |

## 3. Kiểm tra bộ bài

Bộ bài thuộc một trong bốn kiểu: đánh nhanh, quái lớn, điều khiển, đốt máu. Số lá cần cho mỗi vai trò, tính trên 30 lá:

| Vai trò | Cần |
| --- | --- |
| Diệt quái | 6 |
| Phá Phép/Bẫy | 2 |
| Thêm bài | 4 |
| Quái mạnh | 6 |
| Phòng thủ | không bắt buộc |
| Đốt máu | không bắt buộc |

Bộ đốt máu cần 8 lá đốt, 4 lá phòng thủ và chỉ 2 quái mạnh. Bộ điều khiển cần thêm một lá "thêm bài". Màn chọn pack hiện một dòng tóm tắt; cửa sổ Bộ bài hiện đủ, kèm bộ bài mạnh trước ai, ngại ai và nên tìm lá nào.

## 4. Vá các pack

Pack nào cũng có ít nhất 2 lá diệt quái, 1 lá phá Phép/Bẫy và 2 lá "thêm bài". Mỗi lần mở luôn có ít nhất 1 lá diệt quái và 1 lá thêm bài. Lần mở đầu luôn có ít nhất 2 pack dễ chơi.

| Pack | Kiểu | Dễ chơi | Số lá |
| --- | --- | --- | --- |
| Long tộc | Quái lớn | có | 26 |
| Chiến binh | Đánh nhanh | có | 26 |
| Pháp sư | Điều khiển |  | 26 |
| Ác ma | Quái lớn |  | 25 |
| Cỗ máy | Quái lớn |  | 26 |
| Dã thú | Đánh nhanh | có | 26 |
| Biển cả | Quái lớn |  | 26 |
| Côn trùng & Cây cỏ | Điều khiển |  | 26 |
| Thiên thần | Quái lớn |  | 27 |
| Xác sống | Điều khiển |  | 26 |
| Bầu trời | Đánh nhanh | có | 26 |
| Đá & Lửa | Quái lớn |  | 26 |
| Hỏa công | Đốt máu | có | 27 |
| Lật úp | Điều khiển |  | 25 |
| Đế vương | Quái lớn |  | 25 |
| Hỗn mang | Điều khiển |  | 23 |
| Trang bị | Đánh nhanh | có | 27 |
| Mãnh thú | Đánh nhanh | có | 23 |
| Ninja thứ nguyên | Đánh nhanh |  | 22 |
| Phong ấn | Đánh nhanh | có | 27 |
| Pacman | Đốt máu |  | 23 |
| Dê kiểm soát | Điều khiển |  | 24 |

## Ấn ký của kẻ địch: nhẹ lúc đầu, nặng ở cuối

Số ấn ký của địch tăng theo tầng và theo mức Bóng tối (`enemy_slots` trong `environments.json`, `lands` và danh sách Bóng tối trong `tune.ts`). Kẻ địch chỉ có một ấn ký thì ấn ký đó luôn ngắn, dưới 64 chữ.

| | Thường | Tinh anh | Trùm | Trùm cuối |
| --- | --- | --- | --- | --- |
| Mức 0 | 1 | 2 | 2 | 3 |
| Mức 15 | 4 đến 6 | khoảng 7 | khoảng 8 | khoảng 9 |

## Bảo hiểm của kẻ địch: nhỏ ở đường dễ, lật kèo ở đường khó

LP của người chơi đi theo từ trận này sang trận khác, nên ở đường dễ, một cú lật kèo của địch là đủ kết thúc chuyến đi. Vì vậy mỗi ấn ký cứu nguy của địch thuộc một trong hai loại.

| Loại | Ấn ký |
| --- | --- |
| Nhỏ (có `mild`) | Phòng xa (R03, úp 1 Phép/Bẫy từ Deck), Lấy lại sức (R04, hồi 1000 đến 5000 LP), Tính lại nước cờ (R05, rút 2 lá), Dê chắn đường (R06, gọi Token Dê) |
| Lật kèo (`hard_tier` hoặc R01, R02) | Tung hết sức, Nổi cơn thịnh nộ, Bất tử thân, Cán cân, Phản công từ bậc Cực hiếm, quyền năng của Marik và Yugi từ bậc Cực hiếm |

Tinh anh luôn mang một ấn ký loại này, trùm mang khi có ô ấn ký. Loại nhỏ không bao giờ trùng tác dụng với ấn ký riêng của kẻ địch.

Từ tầng nào được dùng loại lật kèo (`rageFrom` trong `tune.ts`): lấy mức Bóng Tối cộng độ khó của chương (Vương Quốc 0, Thành Phố và Học Viện 1, Ký Ức 4, Trang Cuối 5).

| Tổng | Loại lật kèo | Trùm gọi hai quái (R02) |
| --- | --- | --- |
| 0 đến 3 | không có | không có |
| 4 | 10% cuối đường | không có |
| 8 | nửa sau của đường | 10% cuối đường |
| 13 trở lên | cả đường | 60% cuối đường, thêm 10% mỗi mức |

Tháp Vô Tận và Võ Đài: từ độ sâu 17, R02 từ 26. Đường Xưa: từ tầng 17, R02 ở trùm cuối. Trùm của tuần luôn dùng loại lật kèo.
