# Báo cáo cân bằng buff Hành Trình

_Tạo lúc 2026-12-12 03:25 — LP mỗi bên 4000, liều 10 bản bài/buff thẻ, mỗi test chơi gương (cùng bộ bài hai bên), bot giống nhau._

**Cách đọc:** *Δ thắng* = tỉ lệ thắng của bên có buff trừ 50% (hòa tính nửa). *±* là sai số chuẩn: Δ nhỏ hơn 2× sai số thì chưa phân biệt được với nhiễu. *Tương đương* = lượng +ATK trên cùng số bản bài (thẻ) hoặc Fervor (Ấn ký) cho ra cùng Δ — thước đo để so sánh các buff khác loại.

Kiểm chứng (hai bên không buff, 1200 ván): Δ = -0.6% ± 1.4% — nên gần 0. Số ván không ra kết quả sạch: 0. Ván kết thúc do hết lượt/prompt: 12%. Số lượt trung bình: 10.4.

## Buff thẻ bài

### Buff hạng C

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Hex (hex) 400 | spelltrap | Giảm ATK địch | +3.2% | 1.4 | +0.05 | 0 | 10.0 |  |
| Pack Hunter (pack) 250 | monster | ATK | +3.2% | 1.4 | +0.08 | 0 | 10.0 |  |
| Tactician (hand_power) 200 | monster | ATK | +2.9% | 1.4 | +0.07 | 0 | 10.0 |  |
| Lone Wolf (lone_wolf) 700 | monster | ATK | +2.8% | 1.4 | +0.07 | 0 | 10.0 |  |

### Buff hạng B

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Pack Hunter (pack) 400 | monster | ATK | +4.8% | 1.4 | +0.10 | 0 | 10.0 |  |
| Tactician (hand_power) 300 | monster | ATK | +4.8% | 1.4 | +0.11 | 0 | 10.0 |  |
| Growth (growth) 400 | monster | ATK | +4.3% | 1.4 | +0.09 | 0 | 10.0 |  |
| Lone Wolf (lone_wolf) 1200 | monster | ATK | +3.9% | 1.4 | +0.10 | 0 | 10.0 |  |
| Hex (hex) 900 | spelltrap | Giảm ATK địch | +2.8% | 1.4 | +0.06 | 0 | 10.0 |  |
| Dread (dread) 700 | spelltrap | Giảm ATK địch | +2.1% | 1.4 | +0.04 | 0 | 10.0 |  |
| Morale (morale) 400 | spelltrap | ATK | +1.8% | 1.4 | +0.04 | 0 | 10.0 |  |

### Buff hạng A

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Pack Hunter (pack) 750 | monster | ATK | +6.6% | 1.4 | +0.15 | 0 | 10.0 |  |
| Tactician (hand_power) 400 | monster | ATK | +6.5% | 1.4 | +0.13 | 0 | 10.0 |  |
| Lone Wolf (lone_wolf) 1800 | monster | ATK | +6.0% | 1.4 | +0.13 | 0 | 10.0 |  |
| Growth (growth) 700 | monster | ATK | +4.5% | 1.4 | +0.10 | 0 | 10.0 |  |
| Hex (hex) 1400 | spelltrap | Giảm ATK địch | +4.2% | 1.4 | +0.08 | 0 | 10.0 |  |
| Dread (dread) 1200 | spelltrap | Giảm ATK địch | +3.0% | 1.4 | +0.06 | 0 | 10.0 |  |
| Morale (morale) 800 | spelltrap | ATK | +2.5% | 1.4 | +0.06 | 0 | 10.0 |  |

## Tóm tắt theo loại hiệu ứng

### Buff thẻ bài (mọi bậc)

| Loại hiệu ứng | Số buff | Δ thắng trung vị | Δ trung bình | Δ lớn nhất |
|---|---|---|---|---|
| ATK | 13 | +4.3% | +4.2% | +6.6% |
| Giảm ATK địch | 5 | +3.0% | +3.1% | +4.2% |

- buff thẻ bài: 0/18 mục chưa phân biệt được với nhiễu (z < 1) — với số ván hiện tại hoặc vì chúng thực sự quá yếu. Chạy thêm ván (`run --n` lớn hơn) để chắc chắn.


## Giới hạn của phép đo

- Bot là heuristic đơn giản (xem sim.cpp): triệu hồi/úp bài, dùng phép bẫy, tấn công khi có lợi; không chơi combo. Dùng để so sánh *tương đối* các buff, không để dự đoán tỉ lệ thắng thật.
- Hai bên cùng bộ bài mẫu (từ templates.json + starter) và cùng LP; buff thẻ chỉ gắn lên một số bản bài (liều), buff Ấn ký là một dòng đơn.
- Buff chỉ có ích với bộ bài hợp (hệ/chủng tộc, thẻ liên tục...) được thử trên các bộ bài hợp nhất trong templates; cột *Bản bài* cho biết thực tế gắn được bao nhiêu bản.
- Sai số chuẩn ~ 50/√n % cho mỗi test; Δ dưới 2× sai số là nhiễu. Chạy lại `run` để cộng dồn thêm ván.