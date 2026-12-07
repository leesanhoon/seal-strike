# Seal Strike — Kết Ấn Diệt Quỷ

Game AR chạy trên trình duyệt: camera trước làm nền, quái 3D (three.js) bước ra từ cổng tím, người chơi kết ấn tay thật để tung thuật.

Chơi: https://seal-strike.tanninh.id.vn

- Nhận ấn tay: YOLOX-Nano của [Kazuhito00/NARUTO-HandSignDetection](https://github.com/Kazuhito00/NARUTO-HandSignDetection) (MIT, xem `tools/MODEL_LICENSE_Kazuhito00.txt`), chạy trong Web Worker bằng onnxruntime-web (wasm). Hình camera không rời khỏi máy.
- `?nocam=1` chơi bằng bàn phím; `?debug=1` cho phép phím Q..] = Tý..Hợi, G = Hợp chưởng khi đang dùng camera.
- Thông số chỉnh nhanh: `game/config.js`. Thuật, quái, đợt: `game/data.js`.

Kiểm thử (cần `cd tools && npm i --ignore-scripts onnxruntime-web@1.22.0 playwright-core`, server tĩnh ở cổng 8777):
- `node camtest.cjs <fakecam.y4m> shots`: camera giả → mô hình → tung thuật.
- `node playtest.cjs bot|lazy|boss shots`: chạy thử cân bằng.
- `node shots.cjs shots`: chụp màn hình PC + điện thoại.

Quái 3D: Quaternius "Ultimate Monsters" (CC0, poly.pizza) — Demon, Ghost Skull, Orc, Dragon Evolved.

Phụ thuộc đi kèm: three.js r186 (MIT), onnxruntime-web 1.22.0 (MIT), font Be Vietnam Pro + Playfair Display (OFL-1.1).
