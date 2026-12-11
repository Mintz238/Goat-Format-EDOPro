# Báo cáo cân bằng buff Hành Trình

_Tạo lúc 2026-12-12 02:54 — LP mỗi bên 4000, liều 10 bản bài/buff thẻ, mỗi test chơi gương (cùng bộ bài hai bên), bot giống nhau._

**Cách đọc:** *Δ thắng* = tỉ lệ thắng của bên có buff trừ 50% (hòa tính nửa). *±* là sai số chuẩn: Δ nhỏ hơn 2× sai số thì chưa phân biệt được với nhiễu. *Tương đương* = lượng +ATK trên cùng số bản bài (thẻ) hoặc Fervor (Ấn ký) cho ra cùng Δ — thước đo để so sánh các buff khác loại.

Kiểm chứng (hai bên không buff, 300 ván): Δ = -2.3% ± 2.9% — nên gần 0. Số ván không ra kết quả sạch: 0. Ván kết thúc do hết lượt/prompt: 13%. Số lượt trung bình: 10.5.

## Ấn ký (môi trường)

### Ấn ký có lợi — bậc Thường

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Lifesteal (B11) 25 | pool | Sát thương | -0.2% | 2.9 | +0.03 | 0 |  |

### Ấn ký có lợi — bậc Hiếm

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Lifesteal (B11) 35 | pool | Sát thương | +0.7% | 2.9 | +0.06 | 0 |  |

### Ấn ký có lợi — bậc Sử thi

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Lifesteal (B11) 50 | pool | Sát thương | +1.5% | 2.9 | +0.11 | 0 |  |

### Ấn ký có lợi — bậc Huyền thoại

| Buff | Nhóm | Loại | Δ thắng | ± | Biên LP | Tương đương ATK | Nhận xét |
|---|---|---|---|---|---|---|---|
| Lifesteal (B11) 70 | pool | Sát thương | +2.2% | 2.9 | +0.17 | 0 |  |

## Tóm tắt theo loại hiệu ứng

### Ấn ký có lợi (mọi bậc)

| Loại hiệu ứng | Số buff | Δ thắng trung vị | Δ trung bình | Δ lớn nhất |
|---|---|---|---|---|
| Sát thương | 4 | +1.1% | +1.0% | +2.2% |

- Ấn ký có lợi: 4/4 mục chưa phân biệt được với nhiễu (z < 1) — với số ván hiện tại hoặc vì chúng thực sự quá yếu. Chạy thêm ván (`run --n` lớn hơn) để chắc chắn.


## Giới hạn của phép đo

- Bot là heuristic đơn giản (xem sim.cpp): triệu hồi/úp bài, dùng phép bẫy, tấn công khi có lợi; không chơi combo. Dùng để so sánh *tương đối* các buff, không để dự đoán tỉ lệ thắng thật.
- Hai bên cùng bộ bài mẫu (từ templates.json + starter) và cùng LP; buff thẻ chỉ gắn lên một số bản bài (liều), buff Ấn ký là một dòng đơn.
- Buff chỉ có ích với bộ bài hợp (hệ/chủng tộc, thẻ liên tục...) được thử trên các bộ bài hợp nhất trong templates; cột *Bản bài* cho biết thực tế gắn được bao nhiêu bản.
- Sai số chuẩn ~ 50/√n % cho mỗi test; Δ dưới 2× sai số là nhiễu. Chạy lại `run` để cộng dồn thêm ván.