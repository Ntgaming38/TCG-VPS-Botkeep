# Lịch sử bản vá TCG Manager

## 1.2.5 — 2026-12-03

Link pack mặc định của SNKRDUNK luôn trả ¥1,000 — đó không phải giá thị trường thật của pack, nhưng luồng đồng bộ giá trước đây ghi thẳng ¥1,000 làm giá thị trường, làm sai giá trị kho của mọi pack đã đồng bộ. Nay khi SNKRDUNK trả đúng ¥1,000 cho sản phẩm loại pack, app để giá thị trường là 0; giá pack thấp hơn hoặc cao hơn ¥1,000 vẫn được ghi làm giá thị trường như thường. Box và card không thay đổi. `server/snkrdunkPackDefaultPrice.test.ts` kiểm tra quy tắc giá mặc định của pack.

## 1.2.4 — 2026-12-03

Thêm Quản lý hàng đang giao cho đơn lẻ và combo, với hạn gửi, đơn vị vận chuyển, mã vận đơn và ba trạng thái. Đơn cũ chỉ xuất hiện khi người dùng chọn theo dõi. Áp dụng migration `0049_shipping.sql` sau migration combo. `server/shipping.test.ts` kiểm tra gộp combo, giữ riêng đơn lẻ và xác thực hạn gửi.

## 1.2.3 — 2026-12-03

Bán hàng hỗ trợ đơn combo nhiều sản phẩm với một tổng giá và phí chung. Doanh thu và phí phân bổ theo số lượng đến từng yên. Các dòng được ghi trong cùng transaction và liên kết bằng mã combo. Trước khi triển khai, áp dụng migration `0048_combo_sales.sql`. Kiểm thử phân bổ và chọn trùng sản phẩm trong `server/comboSale.test.ts`.

## 1.2.2 — 2026-12-03

Trong Kho hàng và Sản phẩm, chạm số lượng để xem các đơn mua/bán, mức tăng giảm và liên kết đến đơn gốc. Khi sổ khớp với tồn hiện tại, mỗi dòng hiển thị tồn sau giao dịch. Kiểm thử thứ tự và tồn chưa đối chiếu trong `server/productStockHistory.test.ts`.

## 1.2.1 — 2026-12-02

| Tình huống gây lỗi | Cách sửa | Kiểm thử hồi quy |
|---|---|---|
| Sổ bán vượt 2.000 giao dịch hoặc JSON lớn hơn 8 MB khiến tệp đã xuất bị từ chối khi nhập lại. | Tải theo từng phần gắn với tài khoản. Chỉ khôi phục sau khi nhận đủ các phần và kiểm tra toàn bộ tệp. | `server/backupUpload.test.ts` kiểm tra 2.001 đơn, tệp hơn 8 MB, gửi lại một phần và thiếu phần. |
| Sau khi đổi giá vốn trong kho, sửa ghi chú một đơn bán cũ làm thay đổi lãi đã ghi. | Giữ nguyên lãi khi chỉ sửa ghi chú. Khi đổi số lượng, tính từ giá vốn lịch sử suy ra từ doanh thu, phí và lợi nhuận của đơn. | `server/activityLogWrites.test.ts` sửa cả ghi chú và số lượng sau khi giá vốn trong kho thay đổi. |
| Lần sao lưu thất bại được dùng làm mốc cho chu kỳ kế tiếp, khiến tài khoản có thể phải chờ thêm 7 hoặc 28 ngày. | Tác vụ nền thử lại sau 15 phút. Cài đặt hiển thị thời điểm sao lưu tự động thành công gần nhất. | `server/autoBackupSchedule.test.ts` kiểm tra lịch tuần, lịch tháng và mốc 15 phút. |

[Bản sửa nghiệp vụ trong PR #14](https://github.com/Ntgaming38/TCG-VPS-Botkeep/pull/14)

Trong Cài đặt, khôi phục sao lưu hiển thị số phần máy chủ đã nhận rồi chuyển sang trạng thái đang khôi phục. Trong Bán hàng, mở **Chi tiết lợi nhuận** trên từng đơn để xem doanh thu, giá vốn khi bán, phí sàn, phí vận chuyển, chi phí khác và lãi cuối cùng.
