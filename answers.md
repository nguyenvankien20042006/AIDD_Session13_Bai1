# Báo cáo bài tập: [Nâng cao] Tách phần lịch ra file riêng

## 1. Bảng liệt kê đường API và trường hợp chưa có test (trước khi bổ sung)

Nguồn đối chiếu: `server/index.js` (bản gốc ở commit `d3d3a21`) và bộ test có sẵn (`tests/booking.api.test.js`, `tests/safety.api.test.js`, `tests/date.test.js`).

| Đường API | Hành vi hiện tại | Đã có test | Trường hợp chưa có test |
|---|---|---|---|
| `GET /api/health` | Trả `200 {ok: true}` | Kiểm tra status `200` trong `safety.api.test.js` và dùng để chờ server lên | Chưa có test riêng xác nhận body `{ok: true}`. |
| `GET /api/rooms` (`?date=...`) | Không có `date`: trả phòng theo `id`, không có trường `bookedSlots`. Có `date`: trả kèm `bookedSlots` chỉ gồm lịch `status = 'booked'`, sắp theo `start_time ASC`. | Gọi kèm `?date=2030-12-20` có 1 lịch đã đặt | Chưa test gọi **không kèm `date`**; chưa test loại trừ lịch `cancelled` và sắp xếp nhiều khung giờ tăng dần; chưa test `date` sai định dạng. |
| `GET /api/bookings` (`?owner=...`) | Không có `owner`: trả tất cả lịch (mọi người đặt) kèm `roomName`, `seriesId`, sắp theo `date ASC, start_time ASC, id ASC`. Có `owner`: lọc theo người đặt. | Lọc `?owner=Nam` và gọi không `owner` để tìm ID | Chưa test xác nhận danh sách tổng gồm nhiều người đặt và đúng thứ tự sắp xếp/trường dữ liệu; chưa test `?owner=` không tồn tại trả `[]`. |
| `POST /api/bookings` | Tạo lịch đơn (`201 {ok: true}`) hoặc chuỗi lặp tuần `2..12` (`201 {ok, createdCount, seriesId, dates}`). Kiểm tra JSON, phòng, nội dung/người đặt không rỗng, ngày `YYYY-MM-DD` có thật, khoảng giờ hợp lệ, trùng giờ (`409`). | Lịch đơn hợp lệ, thiếu/sai tiêu đề-ngày-giờ, phòng không tồn tại, trùng giờ/liền kề/khác phòng, lặp với `weeks: 1`, trùng một phần có/không `skipConflicts`, JSON hỏng | Chưa test **trùng tất cả các tuần** (`409`, kể cả khi `skipConflicts: true`); chưa test `weeks > 12` hoặc không phải số nguyên (`2.5`, `'3'`, `null`). |
| `PATCH` / `POST /api/bookings/:id/cancel` | Hỗ trợ cả `PATCH` và `POST`; body rỗng mặc định `scope: 'single'`. Hủy lịch tương lai (`status = 'cancelled'`), trả `cancelledIds`. Với `scope: 'following'` chỉ hủy buổi chưa bắt đầu. | Hủy đơn tương lai, hủy `following` (cả toàn tương lai lẫn vắt qua hiện tại), `404` ID không tồn tại, `409` lịch đã qua/đang diễn ra, JSON hỏng | Chưa test gọi bằng **`POST`**, body rỗng, **hủy lại lịch tương lai đã hủy** (idempotent `cancelledIds: []`), `scope: 'following'` trên **lịch lẻ** (không có `seriesId`), và `scope: 'following'` khi **tất cả các buổi còn lại đều đã qua/đang diễn ra** (`409`). |
| `PATCH /api/bookings/:id/reschedule` | Chỉ nhận `PATCH`. Kiểm tra JSON, giờ hợp lệ, tồn tại (`404`), `status === 'booked'` (`409`), chưa bắt đầu (`409`), không trùng lịch khác (`409`), cập nhật `start_time`/`end_time`. | `404` không tồn tại, giờ sai, lịch đã hủy (`409`), lịch quá khứ/đang diễn ra (`409`), đổi sang giờ trống (`200`), đổi trùng lịch khác (`409`) | Chưa test **JSON hỏng** (`400`), đổi vào **khung giờ vừa được giải phóng do hủy lịch** (và kiểm tra `GET /api/rooms?date=...`), và đổi giờ **1 buổi trong chuỗi lặp** (các buổi khác giữ nguyên). |
| `GET /api/*` không khớp | Trả `404 {error: 'Không tìm thấy'}` | Chưa có | Chưa test path không tồn tại (`/api/unknown`), ID không phải số (`/api/bookings/abc/cancel`), và method không hỗ trợ (`POST /api/bookings/1/reschedule`). |
| `GET`/`HEAD` ngoài `/api/*` | Phục vụ file tĩnh từ `dist/`, chặn path traversal (`403`), fallback `index.html` cho SPA | Chưa có | Chưa test API tĩnh (nằm ngoài phạm vi tách `server/bookings.js`). |

## 2. Các trường hợp đã chọn viết test giữ hành vi (commit trước khi refactor)

Đã bổ sung **8 test** trong [bookings.characterization.test.js](./tests/bookings.characterization.test.js) (vượt yêu cầu tối thiểu 3 trường hợp) và commit riêng tại **`3e0f91d`** trước khi đụng vào `server/`:

1. `GET /api/rooms` không có `?date` (không trả `bookedSlots`) và có `?date` (loại lịch `cancelled`, sắp tăng dần).
2. `GET /api/bookings` không có `?owner` (đủ nhiều người đặt, đúng thứ tự và trường dữ liệu) và `?owner=KhongTonTai` trả `[]`.
3. `POST /api/bookings` lặp tuần khi **mọi tuần đều trùng** → `409` (`Tất cả các tuần được chọn đều đã có lịch đặt`) kể cả khi `skipConflicts: true`.
4. `POST /api/bookings` lặp tuần với `weeks` là `13`, `2.5`, `'3'`, `null` → `400`.
5. `POST /api/bookings/:id/cancel` với body rỗng mặc định `single`; hủy lại lịch tương lai đã hủy là idempotent (`cancelledIds: []`); `scope: 'following'` trên lịch lẻ vẫn hủy buổi lẻ đó.
6. `PATCH /api/bookings/:id/cancel` với `scope: 'following'` khi toàn bộ buổi còn lại đã bắt đầu/đã qua → `409`.
7. `PATCH /api/bookings/:id/reschedule` với JSON hỏng → `400`; dời vào slot vừa trống do hủy lịch → `200` (cập nhật lại `GET /api/rooms`); dời 1 buổi trong chuỗi lặp không ảnh hưởng buổi khác.
8. Trả `404 {error: 'Không tìm thấy'}` cho `/api/unknown`, `/api/bookings/abc/cancel`, và `POST /api/bookings/1/reschedule`.

## 3. Hành vi lạ phát hiện được (chỉ ghi lại, KHÔNG sửa trong commit refactor)

| STT | Vị trí | Hành vi lạ | Lý do chưa sửa |
|---|---|---|---|
| 1 | `POST /api/bookings` | Kiểm tra `owner` và `title` bằng `.trim()`, nhưng khi `INSERT` lại ghi giá trị gốc chưa `.trim()`. | Giữ nguyên hành vi hiện tại trong commit refactor. |
| 2 | `POST /api/bookings` | Cho phép đặt lịch ở **quá khứ** hoặc **đang diễn ra** (không kiểm tra `isBookingNotStarted`). | Bộ test gốc (`booking.api.test.js`) đang dựa vào hành vi này để tạo lịch quá khứ/hiện tại cho test hủy và đổi giờ. |
| 3 | `POST /api/bookings` | Lịch đơn trả `{ok: true}`, không trả `id` vừa tạo (trong khi chuỗi lặp trả `createdCount`, `seriesId`, `dates`). | Giữ nguyên contract hiện tại. |
| 4 | `POST /api/bookings` | `roomId` ép kiểu `Number(roomId) || 0` khi kiểm tra phòng tồn tại, nhưng câu `INSERT` truyền thẳng `roomId` gốc. | Giữ nguyên hành vi hiện tại. |
| 5 | `/api/bookings/:id/cancel` vs `/reschedule` | `/cancel` chấp nhận cả `PATCH` và `POST`, còn `/reschedule` chỉ chấp nhận `PATCH` (`POST` trả `404`). | Giữ nguyên hành vi hiện tại. |
| 6 | `/api/bookings/:id/cancel` | Với `scope` khác `'following'` hoặc lịch lẻ truyền `scope: 'following'`, API lặng lẽ rơi về hủy đơn. Hủy lại lịch tương lai đã hủy trả `200` với `cancelledIds: []`. Nếu toàn bộ chuỗi đã hủy (`candidates.length === 0`), API vẫn trả `200` kể cả khi buổi được chọn ở quá khứ. | Giữ nguyên hành vi hiện tại (và đã khóa bằng test giữ hành vi). |
| 7 | `/api/bookings/:id/reschedule` | Chỉ kiểm tra lịch **hiện tại** chưa bắt đầu, **không** kiểm tra `startTime` mới có nằm trong quá khứ (trong cùng ngày hôm nay) hay không. Ngoài ra bỏ qua `date`/`roomId` nếu client gửi kèm. | Giữ nguyên hành vi hiện tại. |
| 8 | `/api/bookings/:id/cancel` | ID không phải số (vd `/api/bookings/abc/cancel`) không khớp regex nên trả `404 {error: 'Không tìm thấy'}` thay vì `'Không tìm thấy lịch đặt'`. | Giữ nguyên hành vi hiện tại (và đã khóa bằng test). |
| 9 | `GET /api/rooms?date=...` | Không kiểm tra định dạng `date`; nếu gửi ngày sai định dạng vẫn trả `200` với `bookedSlots: []`. | Giữ nguyên hành vi hiện tại. |
| 10 | Frontend (`favicon.ico`) | Khi mở web trên trình duyệt có request `GET /favicon.ico` trả `404`, và trình duyệt cảnh báo 4 form field thiếu `id`/`name`. | Ngoài phạm vi tách `server/bookings.js`. |

## 4. So sánh số test trước và sau & danh sách file đổi

| Mốc | Commit | Tổng test | Pass | Fail | Suite | Bằng chứng |
|---|---|---:|---:|---:|---:|---|
| Ban đầu (starting point) | `d3d3a21` | 27 | 27 | 0 | 3 | [01-tests-baseline.txt](./evidence/01-tests-baseline.txt) |
| Sau khi thêm test giữ hành vi (trước refactor) | `3e0f91d` | 35 | 35 | 0 | 4 | [02-tests-after-adding-tests.txt](./evidence/02-tests-after-adding-tests.txt) |
| Sau khi tách `server/bookings.js` | `47bc45e` | 35 | 35 | 0 | 4 | [03-tests-after-refactor.txt](./evidence/03-tests-after-refactor.txt) |

**Kiểm tra danh sách file đổi** (xem chi tiết tại [04-git-diff-refactor.txt](./evidence/04-git-diff-refactor.txt)):

- Trong commit refactor `47bc45e`:
  - `server/bookings.js` (mới, `+239` dòng): chứa 4 đường API về lịch (`GET /api/bookings`, `POST /api/bookings`, `PATCH|POST /api/bookings/:id/cancel`, `PATCH /api/bookings/:id/reschedule`) qua hàm `handleBookingRoutes(request, response, url, send)`.
  - `server/index.js` (`+3 / -202` dòng): giữ phục vụ giao diện tĩnh, `GET /api/health`, `GET /api/rooms`, và gọi `handleBookingRoutes(...)`.
  - **Thư mục `tests/`: không có thay đổi nào** (`git diff HEAD~1 HEAD -- tests/` rỗng).
- Tổng file mã nguồn đổi so với mốc `d3d3a21`:
  - `server/bookings.js` (`+239`)
  - `server/index.js` (`-202`)
  - `tests/bookings.characterization.test.js` (`+346`)

## 5. Kết quả mở web kiểm tra thực tế

Chi tiết từng bước: [05-browser-verification.md](./evidence/05-browser-verification.md), video ghi hình: [browser-verification.mp4](./evidence/browser-verification.mp4), snapshot API sau thao tác: [06-api-after-ui-test.txt](./evidence/06-api-after-ui-test.txt).

- Đặt lịch đơn (`Phòng Sen`, `"Hop test don"`, `05/04/2027 · 09:00–10:00`) → `"Đã đặt phòng"` → PASS.
- Đặt chuỗi lặp 3 tuần (`Phòng Trúc`, `"Hop chuoi lap"`, `12/04/2027`, `19/04/2027`, `26/04/2027 · 14:00–15:00`) → `"Đã đặt 3 buổi hằng tuần"` → PASS.
- Hủy một lịch đơn (`"Hop test don"`) qua hộp thoại xác nhận → đổi sang `"Đã hủy"`, tải lại trang vẫn giữ trạng thái, khung giờ `05/04/2027` ở `Phòng Sen` trở về `"Còn trống cả ngày"` → PASS.
- Hủy chuỗi lặp (`"Hop chuoi lap"`, chọn `"Hủy các buổi còn lại"` từ buổi `12/04/2027`) → cả 3 buổi đổi sang `"Đã hủy"`, tải lại trang vẫn giữ trạng thái → PASS.
- Dữ liệu mẫu tuần `15/03/2027` còn nguyên vẹn (`Phòng Sen 09:00–10:00 đã đặt`, `Phòng Trúc 13:30–14:30 đã đặt`).
