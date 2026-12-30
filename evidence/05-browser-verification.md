# Kết quả kiểm tra trên web (`http://localhost:5190`)

Video ghi lại toàn bộ thao tác: [browser-verification.mp4](./browser-verification.mp4).

| Bước | Thao tác | Kết quả quan sát được | Trạng thái |
|---|---|---|---|
| 1 | Mở trang `http://localhost:5190` | Tiêu đề `"Đặt phòng họp"`, 3 tab `"Đặt phòng"`, `"Phòng họp"`, `"Lịch của tôi"`, mặc định mở tab `"Đặt phòng"` với Phòng `"Phòng Sen"`, Ngày `17/03/2027`, Từ `09:00`, Đến `10:00`. | PASS |
| 2 | Đặt 1 lịch đơn (`Phòng Sen`, `"Hop test don"`, `2027-04-05` hiển thị `05/04/2027`, `09:00–10:00`, không lặp) | Hiện thông báo `"Đã đặt phòng"`. | PASS |
| 3 | Đặt 1 chuỗi lặp hằng tuần (`Phòng Trúc`, `"Hop chuoi lap"`, `2027-04-12` hiển thị `12/04/2027`, `14:00–15:00`, 3 tuần) | Hiện thông báo `"Đã đặt 3 buổi hằng tuần"`. | PASS |
| 4 | Mở tab `"Lịch của tôi"` | Thấy `"Hop test don"` (`05/04/2027 · 09:00–10:00`, `"Đã đặt"`) và 3 thẻ `"Hop chuoi lap"` (`12/04/2027`, `19/04/2027`, `26/04/2027 · 14:00–15:00`, badge `"Lặp hằng tuần"`, `"Đã đặt"`). | PASS |
| 5 | Hủy 1 lịch đơn (`"Hop test don"`) | Hiện hộp thoại `"Xác nhận hủy lịch"`, nút `"Quay lại"` và `"Xác nhận hủy"`. Sau khi bấm `"Xác nhận hủy"`, thẻ đổi sang `"Đã hủy"` và mất nút `"Hủy lịch"`. | PASS |
| 6 | Hủy chuỗi lặp (`"Hop chuoi lap"`, buổi đầu `12/04/2027`) | Hiện hộp thoại `"Xác nhận hủy lịch"`, có `"Quay lại"`, `"Chỉ hủy buổi này"`, `"Hủy các buổi còn lại"`. Sau khi bấm `"Hủy các buổi còn lại"`, cả 3 buổi (`12/04/2027`, `19/04/2027`, `26/04/2027`) đổi sang `"Đã hủy"` và mất nút `"Hủy lịch"`. | PASS |
| 7 | Tải lại trang (`F5`), quay lại `"Lịch của tôi"` | `"Hop test don"` và cả 3 buổi `"Hop chuoi lap"` vẫn ở trạng thái `"Đã hủy"`. | PASS |
| 8 | Mở tab `"Phòng họp"` | Ngày `15/03/2027`: Phòng Sen `09:00–10:00 đã đặt`, Phòng Trúc `13:30–14:30 đã đặt`, Phòng Mai `Còn trống cả ngày`. Ngày `05/04/2027`: Phòng Sen đã `"Còn trống cả ngày"` (mở lại khung giờ sau khi hủy). | PASS |

## Ghi chú console khi kiểm tra trên trình duyệt

- Không có lỗi runtime JS hay cảnh báo React.
- `GET http://localhost:5190/favicon.ico [404]` (không ảnh hưởng chức năng).
- Gợi ý HTML/a11y của trình duyệt: `A form field element should have an id or name attribute (count: 4)`.
- Ghi chú công cụ tự động: thao tác `fill_form` không kích hoạt sự kiện cập nhật cho overlay `DD/MM/YYYY` trên `<input type="date">` và `<input type="time">`; khi thao tác trực tiếp bằng date picker/bàn phím thì hoạt động bình thường.
