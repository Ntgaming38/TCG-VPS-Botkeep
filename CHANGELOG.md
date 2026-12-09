# Lịch sử bản vá TCG Manager

## 1.2.29 — 2026-12-09

Thanh viên thuốc chỉ hiện ở trang Thống kê, ẩn hẳn ở mọi trang khác theo yêu cầu của chủ app (điều hướng ở các trang khác qua menu thanh bên); khoảng đệm đáy dành cho thanh cũng chỉ giữ ở Thống kê. `server/mobileUiUpgrade.test.ts` thêm kiểm tra khóa quy tắc này. Tăng bộ đệm giao diện PWA lên v28.

## 1.2.28 — 2026-12-09

Thanh viên thuốc dưới cùng ẩn/hiện theo chiều vuốt kiểu Facebook theo yêu cầu của chủ app: vuốt xuống để lướt nội dung thì thanh trượt ẩn xuống dưới mép màn hình, vuốt lên hoặc về gần đầu trang thì hiện lại; chuyển trang luôn hiện. `server/mobileUiUpgrade.test.ts` thêm kiểm tra khóa hành vi này. Tăng bộ đệm giao diện PWA lên v27.

## 1.2.27 — 2026-12-09

Dọn thùng rác tự động và dọn nhật ký nhạy cảm cũng bị sót như sao lưu tự động: chỉ chạy khi cron bên ngoài gọi /api/scheduled/*, mà Botkeep không có cron đó. Nay bộ lập lịch nội bộ tự chạy cả hai mỗi giờ (mỗi hàm tự kiểm tra hạn lưu trữ đã cấu hình, chỉ ghi log khi thật sự dọn được mục nào). `server/internalScheduler.test.ts` thêm kiểm tra khóa lỗi này.

## 1.2.26 — 2026-12-09

Đồng bộ giá Marketplace theo yêu cầu của chủ app: tăng nhịp từ 6 giờ/lần lên mỗi giờ một lần và đồng bộ tất cả sản phẩm còn hàng có gắn link SNKRDUNK trong một lần chạy, thay vì lô xoay vòng tối đa 12 sản phẩm khiến giá từng sản phẩm vài ngày mới tươi lại. Bỏ ô chọn kích thước lô trong Cài đặt; chữ hiển thị ở Marketplace/Cài đặt cập nhật theo nhịp mới. Tăng bộ đệm giao diện PWA lên v26.

## 1.2.25 — 2026-12-09

Sao lưu tự động không chạy trên Botkeep: bộ lập lịch nội bộ chỉ thử lại các bản sao lưu đã lỗi (retryFailedBackups) mà không hề gọi tạo bản sao lưu theo lịch — việc tạo bản mới chỉ chờ cron bên ngoài gọi /api/scheduled/auto-backup, mà Botkeep không có cron đó. Nay mỗi nhịp lập lịch (5 phút) gọi thêm runScheduledAutoBackup("selfhost-cron"); hàm này tự kiểm tra tài khoản nào đã bật và đã tới hạn tuần/tháng chưa nên không tạo thừa. `server/internalScheduler.test.ts` thêm kiểm tra khóa lỗi này.

## 1.2.24 — 2026-12-07

Nút chat hỗ trợ nổi ("Cần hỗ trợ?") từ nay chỉ hiển thị ở mục Thống kê, ẩn ở mọi mục khác theo yêu cầu của chủ app. `server/supportSuggestions.test.ts` thêm kiểm tra khóa quy tắc này.

## 1.2.23 — 2026-12-07

Di chuyển Trợ lý AI từ thanh bên vào trong hộp thoại Hỗ trợ theo yêu cầu của chủ app: thẻ "Trợ lý AI" nằm trên cùng, ngay trên kênh Telegram, thiết kế cùng kiểu thẻ kênh liên hệ đang dùng trong hộp thoại (ô biểu tượng, tiêu đề, dòng mô tả, nút Chat — tông tím). Bấm Chat mở cửa sổ trò chuyện AI như cũ (lịch sử phiên, câu hỏi gợi ý, xóa lịch sử giữ nguyên); công tắc bật/tắt Trợ lý AI trong Cài đặt vẫn điều khiển việc hiện thẻ. `server/aiChat.test.ts` cập nhật kiểm tra vị trí mới. Tăng bộ đệm giao diện PWA lên v25.

## 1.2.22 — 2026-12-07

Rà soát toàn app sau lỗi nút Chyusen to nhỏ không đều (1.2.13): luật reset font của khối .ux trong các file lucian có độ ưu tiên CSS 0-2-1, thắng luật cỡ chữ của từng nút nên nhiều nút bị đội lên 16px thay vì cỡ thiết kế — nút chọn tháng và hàng giá trị Box/Card/Pack ở Thống kê (14px/12.5px), thanh lọc ở Sản phẩm (13px), chip lọc và nút thao tác ở Lịch sử bốc thăm (11px/12px), nút chọn kỳ ở Bán hàng (13.5px), nút Tắt tất cả ở Cài đặt (14.5px). Nay hạ độ ưu tiên của luật reset bằng :where() trong cả 11 file lucian để luật cỡ chữ của từng thành phần thắng trở lại, sửa tận gốc thay vì vá từng nút. Thanh lọc Sản phẩm thu gọn luôn bằng thanh lọc Chyusen đã duyệt (thanh cao 40px, chữ 11px). `server/lucianFontReset.test.ts` khoá lỗi này. Tăng bộ đệm giao diện PWA lên v24.

## 1.2.21 — 2026-12-07

Đổi khung giao diện theo mẫu app Facebook (chủ app gửi ảnh so sánh và chốt): thanh trên phẳng dính đỉnh, bỏ hộp kính quanh các nút (menu, chọn bố cục, sáng/tối, chuông thành icon trần 24px), tiêu đề trang thành chữ đỏ đậm 22px; thanh tab dưới thành viên thuốc trắng nổi tách khỏi mép màn hình (cao 56px, cách đáy vùng an toàn + 10px, lề hai bên 10px), chỉ còn icon, tab đang mở nằm trong viên nền đỏ nhạt trượt theo lò xo như trước, bỏ bong bóng đỏ nhô lên và chữ dưới tab (tên tab chuyển thành aria-label). Nút hỗ trợ vẫn nổi trên viên thuốc; khoảng trống dưới nội dung giảm 7rem → 5.5rem theo chiều cao mới. `server/floatingBarsFit.test.ts` và `server/mobileUiUpgrade.test.ts` cập nhật theo khung mới. Tăng bộ đệm giao diện PWA lên v23.

## 1.2.20 — 2026-12-07

Thu gọn phần Quản lý nơi bán trong form tạo đơn lẻ. Ghim, sửa và xóa nằm trên cùng một hàng, với tên dài được rút gọn để các nút luôn nằm trong khung. Các ô phí xếp hai cột trên màn hình hẹp và ba cột khi đủ rộng. Giá hòa vốn nằm đầu bảng dự tính, tiếp theo là thực nhận và lãi dự kiến. `server/transactionLocationQuickAddUi.test.ts` kiểm tra bố cục mới. Tăng bộ đệm giao diện PWA lên v22.

## 1.2.19 — 2026-12-07

Thêm bảng dự tính cho đơn lẻ và combo trong Bán Hàng. Bảng lấy giá vốn từng sản phẩm từ kho, cộng phí đã nhập để ra tổng giá bán hòa vốn, rồi tính tiền thực nhận và lãi theo giá dự bán. Bản nháp offline dùng dữ liệu kho lưu trên thiết bị. `server/salePricing.test.ts` kiểm tra số tiền, cách làm tròn và kết quả khi chia phí combo. Tăng bộ đệm giao diện PWA lên v21.

## 1.2.18 — 2026-12-07

Thêm nhãn “Cần hỗ trợ?” cạnh nút chat trong khu vực đã đăng nhập và ba câu hỏi mở rộng trong bảng hỗ trợ về mã đặt lại mật khẩu, mã vận đơn và kết quả bốc thăm. Các nút liên hệ xuống dòng khi khung hẹp để bảng cuộn dọc gọn. `server/supportSuggestions.test.ts` kiểm tra nhãn và mục gợi ý. Tăng bộ đệm giao diện PWA lên v20.

## 1.2.17 — 2026-12-07

Sửa lỗi thanh tab dưới che nút chat hỗ trợ, kể cả khi chọn bố cục Điện thoại trên máy tính. Nút nằm phía trên cả thanh tab lẫn bong bóng đang chọn, có tính vùng an toàn của iPhone. `server/floatingBarsFit.test.ts` kiểm tra khoảng cách của nút theo chiều cao thanh tab. Tăng bộ đệm giao diện PWA lên v19.

## 1.2.16 — 2026-12-06

Thêm nút chọn bố cục cạnh nút sáng/tối. Có ba lựa chọn Tự động, Điện thoại và Máy tính, lưu theo trình duyệt. Bố cục Điện thoại dùng thanh tab dưới và menu mở phủ. Bố cục Máy tính dùng thanh bên cố định khi đủ rộng, tự mở phủ trên màn hình hẹp để dành chỗ cho nội dung. Dùng một nút menu ở mọi kích thước và đóng menu phủ sau khi chọn trang. `server/deviceLayout.test.ts` kiểm tra cách chọn bố cục; các test `server/mobileUiUpgrade.test.ts` và `server/floatingBarsFit.test.ts` kiểm tra thanh tab cùng khoảng trống phía dưới. Tăng bộ đệm giao diện PWA lên v18.

## 1.2.15 — 2026-12-06

Sửa phần đầu bảng mở từ nút chuông có thể bị che khi không gian hiển thị trên iPhone bị thu hẹp. Bảng dùng vùng an toàn của màn hình, kể cả khi mở từ màn hình chính, và chỉ cuộn danh sách để giữ tiêu đề cùng nút “Xem tất cả” trong khung. `server/notificationCenterSafeArea.test.ts` kiểm tra khung vùng an toàn và vùng cuộn. Tăng bộ đệm giao diện PWA lên v17.

## 1.2.14 — 2026-12-06

Thiết kế lại trang Quản lý hàng đang giao. CSS cũ ghi đè màu chữ của nút lọc, làm nhãn như “Tất cả” và “Chờ gửi” khó đọc khi được chọn. Thanh lọc mới có màu chữ và nền riêng cho từng giao diện, kèm số đơn theo trạng thái. Thẻ đơn chia rõ hạn gửi, đơn vị vận chuyển, mã vận đơn và cảnh báo quá hạn. `server/shippingUi.test.ts` kiểm tra độ tương phản của nút được chọn trong hai giao diện. Tăng bộ đệm giao diện PWA lên v16.

## 1.2.13 — 2026-12-06

Thu gọn giao diện theo yêu cầu của chủ app (ảnh chụp từ điện thoại): thanh tab dưới cùng chiếm quá nhiều chiều cao màn hình, các nút thao tác trên thẻ Chyusen (Chờ công bố, Đã trượt, Hủy lượt, Sửa, Xóa) hiển thị quá to và thanh lọc trạng thái (Tất cả trạng thái, Chờ kết quả…) cũng quá khổ — thanh lọc nay giảm chiều cao 52px → 40px và cỡ chữ 16px (bị reset font đội lên) → 11px. Nay: chiều cao thân thanh tab giảm 84px → 62px, bong bóng đỏ của tab đang chọn giảm 62px → 40px và phần nhô lên trên giảm 35px → 21px (tổng chiều cao chiếm màn hình giảm khoảng 20%), icon tab giảm 26px → 22px; nút thao tác trên thẻ Chyusen giảm chiều cao 32px → 23px và cỡ chữ 12px → 10.5px, đồng thời sửa lỗi các nút không đều nhau (luật reset font của khối .ux thắng luật .abtn theo độ ưu tiên CSS nên các nút dạng <button> hiển thị 16px trong khi nút dạng <a> chỉ 11px — nay luật nút được khoanh vùng dưới .eactions để thắng reset, và hàng nút chuyển sang lưới 3 cột đều nhau, mỗi ô dài 108px — riêng hai nút nhãn dài ở trạng thái đã trúng chiếm 2 ô để không bị cắt chữ); các ô trong thẻ (ô ngày tháng, dải thông báo, huy hiệu trạng thái, đệm thẻ) cũng thu gọn một nấc. `server/chyusenCardOverflow.test.ts` khoá thêm lỗi cỡ chữ nút. Chỉ đổi kích thước hiển thị, không đổi hành vi. Tăng APP_SHELL_CACHE lên v15.

## 1.2.12 — 2026-12-06

Sửa lỗi thẻ Chyusen tràn màn hình ngang trên điện thoại (chủ app báo về): danh sách bốc thăm là lưới CSS, mà ô lưới có chiều rộng tối thiểu tự động bằng min-content của nội dung. Tên sản phẩm bốc thăm là tiếng Nhật dài và được cắt bằng ellipsis (white-space: nowrap) nên min-content của nó là cả tên trên một dòng — thẻ phình ra ~720px trên màn hình 375px, đẩy cụm huy hiệu trạng thái văng khỏi mép phải và làm cả trang cuộn ngang. Nay khai `min-width: 0` cho `.ecard` để ô lưới co đúng cột và cơ chế cắt tên bằng dấu … hoạt động. Tăng APP_SHELL_CACHE lên v14. `server/chyusenCardOverflow.test.ts` khoá lỗi này.

## 1.2.11 — 2026-12-05

Sửa lỗi vỡ bố cục toàn app sau bản 1.2.10 (chủ app chụp màn hình báo về): tiêu đề và nhãn thống kê bị bóp thành cột hẹp, chữ xuống dòng từng từ một, thanh tab dưới chạy lên đầu màn hình. Nguyên nhân: rule gốc `.u041` trong lucian-khung-app.css khai `position: relative` và `display` — CSS không nằm trong layer thắng utility đã layer hoá của Tailwind, nên nó đè class `fixed` và `md:hidden` của thanh tab dưới. Thanh tab thành một flex item thường của hàng sidebar wrapper và ép SidebarInset (toàn bộ nội dung trang) xuống gần 0px chiều rộng. Nay bỏ position/display khỏi rule `.u041` và `.lx-khung.u041` — các phần tử con của thanh tab đều position absolute và neo theo chính `fixed` của thanh. Tăng APP_SHELL_CACHE lên v13 để app đã cài bỏ bộ đệm cũ ngay. `server/tabBarPositionGuard.test.ts` khoá lỗi này: rule .u041 không được khai position/display, và host thanh tab phải giữ class fixed.

## 1.2.10 — 2026-12-05

Hoàn tất chương trình thiết kế lại: Bốc thăm, Lịch sử bốc thăm, Thống kê, Báo cáo, Khung app (sidebar có viên highlight trượt, thanh tab dưới dạng bong bóng trượt) và Hàng đang giao theo mẫu lucian đã duyệt. Trang Đăng nhập giữ nguyên giao diện, chỉ thêm hiệu ứng chuyển động cho nút gửi/nhãn/tab và thiết kế lại ô OTP thành 6 ô nhập trên cùng state otpCode như chủ app yêu cầu. Welcome và Chọn dòng thẻ giữ nguyên theo quyết định của chủ app. Khẳng định tab đang chọn trong `server/mobileUiUpgrade.test.ts` cập nhật theo marker bong bóng u041-bub mới.

## 1.2.9 — 2026-12-05

Mở rộng hiệu ứng chữ RGB: trước đây hiệu ứng cầu vồng chảy chỉ áp cho logo và chữ hạng/độ hiếm trên huy hiệu. Theo quyết định của chủ app, nay áp thêm cho tiêu đề chính của 16 trang (class page-title-rgb, cùng nhóm được điều khiển bởi cài đặt data-rgb-effects) — bật/tắt, tốc độ và màu trong Cài đặt điều khiển cả tiêu đề; tắt RGB thì tiêu đề trở lại bình thường. Các test `server/rgbEffects.test.ts`, `server/tcgLogoRgb.test.ts` và `server/dashboardProfitRgb.test.ts` đạt.

## 1.2.8 — 2026-12-05

Thiết kế lại 4 màn hình Sản phẩm, Kho hàng, Mua hàng và Bán hàng theo mẫu lucian đã duyệt (đợt 1): tab lọc loại dạng viên thuốc trượt và thẻ sản phẩm mới, thẻ chỉ số đầu trang Kho hàng, danh sách đơn mua sắp xếp với hàng bay về vị trí mới, khối doanh thu theo kỳ ở Bán hàng. Thứ tự sắp xếp mặc định theo ngày mua mới nhất và các quy tắc kế toán giữ nguyên; toàn bộ test liên quan gồm `server/comboSale.test.ts` và `server/purchaseLedgerConsistency.test.ts` đạt.

## 1.2.7 — 2026-12-05

Thiết kế lại 6 màn hình Marketplace, Cửa hàng SNKR, Thông báo, Nhật ký hoạt động, Thùng rác và Cài đặt theo các mẫu lucian đã được chủ app duyệt (đợt 2): biểu đồ giá vuốt xem từng điểm ở Marketplace, thẻ theo dõi SNKR kèm sparkline, danh sách thông báo và dòng thời gian hoạt động mới, công tắc kiểu mới ở Cài đặt. Chỉ thay trình bày, toàn bộ logic và dữ liệu giữ nguyên. Trong lúc port, nút xóa ở lưới SNKR bị mất màu đỏ cảnh báo — đã khôi phục bằng class lx-del và cập nhật khẳng định trong `server/snkrShopGridDetailUi.test.ts` theo marker mới.

## 1.2.6 — 2026-12-05

Từ bản 1.2.2 đến 1.2.5 không bản nào tăng bộ nhớ đệm giao diện (APP_SHELL_CACHE) — nó kẹt ở v11 từ thời 1.2.1, nên app đã cài trên điện thoại nhận giao diện mới chậm và dễ hiện bản cũ sau mỗi lần đồng bộ. Nay tăng APP_SHELL_CACHE lên v12 để app cài sẵn bỏ bộ đệm cũ và nhận bản mới ngay lần mở tới. `server/appLoadSpeed.test.ts` kiểm tra đúng tên bộ đệm v12 trong sw.js.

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
