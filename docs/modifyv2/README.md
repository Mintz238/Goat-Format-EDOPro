# Nhánh modifyv2: trau chuốt giao diện

Nhánh này tách ra từ v2.6.0. Không thêm tính năng hay chủ đề mới, không đổi cân bằng, file lưu dùng chung được với bản cũ.
Đã gộp vào `main` và phát hành trong v2.7.0.

## Lỗi nặng đã sửa

| Lỗi trước đây | Bây giờ |
|---|---|
| PC: vào trận thì cửa sổ sảnh tắt đi, một cửa sổ khác mở ra | Chỉ một cửa sổ: trận hiện ngay trong sảnh, xong trận thì sảnh trở lại |
| PC: đổi cỡ cửa sổ giữa trận thì chữ và khung giữ cỡ cũ, có bảng bị tràn | Chữ, nút, khung và mọi hộp hỏi co giãn theo cửa sổ |
| PC: bấm X giữa trận là thoát và thua luôn | Game hỏi lại trước khi đầu hàng |
| Đang đấu Hành Trình mà game bị tắt (hết pin, máy treo, hệ điều hành dọn bộ nhớ) thì mất cả hành trình | Được đấu lại trận đó từ đầu, 1 lần mỗi hành trình; tự thoát trận vẫn tính thua |
| Android: điện thoại chuyển sang nền tối giữa trận thì trận bị tắt, mất luôn Hành Trình | Trận chạy tiếp |
| Android: mở game từ nút "Mở" sau khi cài, bấm Home rồi chạm biểu tượng thì có hai sảnh chồng lên trận | Quay lại đúng trận đang đấu |
| Android: máy ít RAM có thể tắt sảnh giữa trận, thắng mà không có DP và RP | Sảnh được giữ lại suốt trận |
| Android: điện thoại dài (20:9) có hai vạch đen hai bên | Dùng hết màn hình |
| Đấu 3 ván: không đổi được Side Deck bằng cảm ứng | Có màn đổi bài riêng |
| Xem lại trận: bấm lùi một bước thì game treo; nhiều trận bị ngược sân | Lùi được, sân đúng chiều |
| Phần thưởng có thể ra hai lá giống nhau | Không trùng, lá mới có nhãn "Mới" |

## Trong trận

- Mọi hộp hỏi được vẽ lại: nói rõ đang hỏi lá nào, chọn một chạm, vuốt được danh sách bài.
- Ảnh lá bài lớn nét hơn (lấy từ ảnh gốc).
- Lần đầu vào trận, ô trống bên trái giải thích viền vàng, nút diễn biến và nút tốc độ.
- Vào trận trên Android không còn chớp trắng hay màn đen; thanh tải chạy đúng tiến độ.
- Tên các Pha, Hệ, Chủng Tộc thống nhất trên bài, nút bấm, ấn ký và câu hỏi.

## Ở sảnh

- Đấu Tự Do là bảng chọn nhân vật; đối thủ bị khoá thì có nút đưa tới chỗ mở khoá.
- Tìm bài không cần gõ dấu, tìm được theo loại, cấp, ATK. Bảo tàng hiện đủ mọi lá.
- Trang chọn pack của Hành Trình gọn còn một dòng thông tin, hình pack to gấp đôi.
- Bàn Draft: lá to hơn, người chơi có hình riêng.
- Màn kết quả nói đúng số RP mất hoặc được.
- Nút Back của Android, phím Esc và nút cạnh chuột đóng cửa sổ đang mở hoặc quay lại trang trước.
- Chữ nhỏ nhất 12px, nút nhỏ nhất 36px.
- Người mới có ba lối vào thay cho danh sách tin tức.

## Ảnh

Trước và sau: [sảnh 1](sanh-1.jpg), [sảnh 2](sanh-2.jpg), [sảnh 3](sanh-3.jpg), [trong trận](tran-1.jpg). Phần mới: [ảnh](moi.jpg).
