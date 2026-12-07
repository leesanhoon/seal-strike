# SEAL STRIKE — Kết Ấn Diệt Quỷ

## Pitch
Trò chơi AR chạy trên trình duyệt. Camera trước làm nền, quái 3D bước ra từ phía sau phòng người chơi và tiến lại gần. Người chơi kết ấn tay thật trước camera; kết đúng chuỗi ấn thì thuật bắn ra đánh quái.

## Điều khiển
- Chính: ấn tay thật qua camera. Mô hình YOLOX-Nano (Kazuhito00/NARUTO-HandSignDetection, giấy phép MIT) chạy trong Web Worker bằng onnxruntime-web (wasm). Nhận được 14 ấn: 12 con giáp, Hợp chưởng và Nhâm.
- Một ấn được tính khi máy thấy nó đủ chắc chắn trong 2 lần nhận liên tiếp. Ngừng kết quá 3 giây thì chuỗi ấn đang kết bị xoá.
- Chế độ thử (`?debug=1`): phím Q..] = Tý..Hợi, G = Hợp chưởng, N = Nhâm. `?nocam=1` thay camera bằng nền tối.

## Thuật (bản 1)
- Hỏa Cầu: Tỵ → Mùi → Dần. Quả cầu lửa nổ lan, gây sát thương vùng.
- Thủy Long: Thìn → Sửu → Mão. Rồng nước lao thẳng, xuyên qua mọi quái trên đường và đẩy lùi.
- Lôi Điểu: Sửu → Mão → Thân. Sét nảy qua 4 quái và làm choáng.
- Phong Nhận: Hợi → Tuất → Dậu. Ba lưỡi gió đánh 3 quái gần nhất.
- Kết Giới: Hợp chưởng. Khiên chặn sát thương 4 giây và hồi một ít máu. Hồi chiêu 12 giây.
- Thiên Hỏa Long (tuyệt kỹ): Tý → Ngọ → Tỵ → Thìn. Cần đầy chakra; đánh tất cả quái trên sân.

## Quái
Mỗi loại có dáng riêng và báo trước khi đánh:
- Quỷ Lùn: chạy nhảy tới gần rồi cào.
- Dơi Lửa: bay zíc zắc, nhanh, máu ít.
- Hồn Ma: đứng xa bắn cầu ma; mắt sáng lên trước khi bắn.
- Giáp Quỷ: to, chậm, máu trâu.
- Boss Đại Quỷ Vương: giơ chùy lên 1,5 giây rồi đập; khi còn nửa máu thì gọi thêm Quỷ Lùn.

## Một phút đầu
Màn hình tiêu đề có bảng ấn kèm ảnh mẫu → bấm Bắt đầu → trình duyệt xin quyền camera → tải mô hình → đợt 1 gồm 3 Quỷ Lùn đi chậm để người chơi tập Hỏa Cầu.

## Độ khó tăng dần
Có 6 đợt: 1-2 chỉ có Quỷ Lùn và Dơi Lửa; 3 thêm Hồn Ma; 4-5 thêm Giáp Quỷ và quái đông hơn; đợt 6 là Boss.

## Hình ảnh
Hình camera được lật như soi gương; three.js vẽ trong suốt đè lên trên. Quái dựng từ khối hình cơ bản. Hiệu ứng phát sáng dùng sprite cộng sáng, tia lửa dùng hạt. Mỗi quái có bóng đổ trên sàn để trông như đứng trong phòng.

## Ngoài phạm vi bản 1
Chơi nhiều người, bảng xếp hạng, bắt mặt phẳng sàn thật bằng WebXR, tự dạy máy bằng tay người chơi.

## Tránh
Không dùng tên nhân vật hay tên thuật gốc của Naruto, cũng không dùng hình ảnh trong phim. Ấn con giáp là chung, không thuộc riêng tác phẩm nào.
