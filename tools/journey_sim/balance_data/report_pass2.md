# Báo cáo cân bằng buff Hành Trình

_Tạo lúc 2026-12-12 03:20 — LP mỗi bên 4000, liều 10 bản bài/buff thẻ, mỗi test chơi gương (cùng bộ bài hai bên), bot giống nhau._

**Cách đọc:** *Δ thắng* = tỉ lệ thắng của bên có buff trừ 50% (hòa tính nửa). *±* là sai số chuẩn: Δ nhỏ hơn 2× sai số thì chưa phân biệt được với nhiễu. *Tương đương* = lượng +ATK trên cùng số bản bài (thẻ) hoặc Fervor (Ấn ký) cho ra cùng Δ — thước đo để so sánh các buff khác loại.

Kiểm chứng (hai bên không buff, 1200 ván): Δ = -0.6% ± 1.4% — nên gần 0. Số ván không ra kết quả sạch: 0. Ván kết thúc do hết lượt/prompt: 12%. Số lượt trung bình: 10.4.

## Buff thẻ bài

### Buff hạng C

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Tithe (tithe) 50 | continuous | Sát thương | +9.0% | 1.4 | +0.09 | 0 | 6.1 | ⬆ mạnh |
| Intimidate (intimidate) 500 | monster | Giảm ATK địch | +3.7% | 1.4 | +0.07 | 0 | 10.0 |  |
| Fertile Land (fertile_land) 300 | field | Hồi LP | +3.4% | 1.4 | +0.07 | 0 | 3.0 |  |
| Pack Hunter (pack) 250 | monster | ATK | +3.2% | 1.4 | +0.08 | 0 | 10.0 |  |

### Buff hạng B

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Tithe (tithe) 75 | continuous | Sát thương | +10.9% | 1.4 | +0.12 | 0 | 6.1 |  |
| Fertile Land (fertile_land) 600 | field | Hồi LP | +6.3% | 1.4 | +0.17 | 0 | 3.0 |  |
| Intimidate (intimidate) 1000 | monster | Giảm ATK địch | +5.4% | 1.4 | +0.09 | 0 | 10.0 |  |
| Pack Hunter (pack) 400 | monster | ATK | +4.8% | 1.4 | +0.10 | 0 | 10.0 |  |

### Buff hạng A

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Pack Hunter (pack) 600 | monster | ATK | +6.8% | 1.4 | +0.14 | 0 | 10.0 |  |

### Debuff hạng C

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Misplaced Mercy (mercy) 200 | spelltrap | Hồi LP | -7.1% | 1.4 | -0.10 | 0 | 10.0 |  |
| Unstable (unstable) 50 | persistent | Sát thương | -5.3% | 1.4 | -0.05 | 0 | 5.4 |  |
| Rust (rust) 150 | persistent | Giảm ATK địch | -5.2% | 1.4 | -0.07 | 0 | 5.4 |  |

### Debuff hạng B

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Bản bài | Nhận xét |
|---|---|---|---|---|---|---|---|---|
| Unstable (unstable) 100 | persistent | Sát thương | -8.3% | 1.4 | -0.11 | 0 | 5.4 |  |
| Misplaced Mercy (mercy) 300 | spelltrap | Hồi LP | -8.3% | 1.4 | -0.14 | 0 | 10.0 |  |
| Rust (rust) 300 | persistent | Giảm ATK địch | -8.0% | 1.4 | -0.13 | 0 | 5.4 |  |

## Tóm tắt theo loại hiệu ứng

### Buff thẻ bài (mọi bậc)

| Loại hiệu ứng | Số buff | Δ thắng trung vị | Δ trung bình | Δ lớn nhất |
|---|---|---|---|---|
| Sát thương | 2 | +9.9% | +9.9% | +10.9% |
| Hồi LP | 2 | +4.9% | +4.9% | +6.3% |
| ATK | 3 | +4.8% | +4.9% | +6.8% |
| Giảm ATK địch | 2 | +4.6% | +4.6% | +5.4% |

- buff thẻ bài: 0/9 mục chưa phân biệt được với nhiễu (z < 1) — với số ván hiện tại hoặc vì chúng thực sự quá yếu. Chạy thêm ván (`run --n` lớn hơn) để chắc chắn.


## Giới hạn của phép đo

- Bot là heuristic đơn giản (xem sim.cpp): triệu hồi/úp bài, dùng phép bẫy, tấn công khi có lợi; không chơi combo. Dùng để so sánh *tương đối* các buff, không để dự đoán tỉ lệ thắng thật.
- Hai bên cùng bộ bài mẫu (từ templates.json + starter) và cùng LP; buff thẻ chỉ gắn lên một số bản bài (liều), buff Ấn ký là một dòng đơn.
- Buff chỉ có ích với bộ bài hợp (hệ/chủng tộc, thẻ liên tục...) được thử trên các bộ bài hợp nhất trong templates; cột *Bản bài* cho biết thực tế gắn được bao nhiêu bản.
- Sai số chuẩn ~ 50/√n % cho mỗi test; Δ dưới 2× sai số là nhiễu. Chạy lại `run` để cộng dồn thêm ván.