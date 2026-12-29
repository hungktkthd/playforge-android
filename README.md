# 🎮 PlayForge — App Android Chơi All Game Online Tự Tạo

Ứng dụng Android đa năng (Capacitor + React + HTML5 Canvas + Node.js/Socket.io Realtime Server) tích hợp sẵn nhiều game online chơi chung và **PlayForge Game Studio** giúp bạn tự thiết kế, lập trình hoặc nhúng mọi game tự tạo và chia sẻ ngay trong cùng 1 app!

---

## ✨ Tính năng nổi bật

1. **Kho Game Online Có Sẵn (Realtime Multiplayer + Chơi Đơn)**:
   - **⭕ Cờ Caro Online (Gomoku 15×15)**: Đấu 1v1 thời gian thực qua mã phòng 4 ký tự hoặc luyện tập cùng Bot AI thông minh.
   - **🐍 Đấu Trường Rắn Neon**: Hỗ trợ 2–4 người chơi cùng lúc trong 1 đấu trường 20Hz Realtime, điều khiển vuốt màn hình hoặc cụm phím D-Pad Android, có chế độ chơi đơn leo top.
   - **🧠 Đố Vui Tốc Độ (Quiz Arena)**: Tối đa 8 người/phòng, tính điểm thưởng theo tốc độ trả lời, bảng xếp hạng trực tiếp.
2. **Kho Game Tự Tạo & Cộng Đồng** (có sẵn 4 game mẫu chơi ngay):
   - *Cyber Flap Neon* (HTML5 Canvas), *Neon Brick Breaker*, *Đảo Dung Nham (Map Tự Tạo)*, *Tap Blitz 20 Giây*.
   - **Đua điểm Online cho mọi game tự tạo**: Bấm nút **Đua** trên bất kỳ game tự tạo nào để mở phòng đua điểm 60 giây trực tiếp!
3. **🛠️ PlayForge Game Studio (Tự tạo game ngay trên Android)**:
   - **Map Kéo-Thả (Visual Builder)**: Vẽ lưới 15×11 đặt tường, xu vàng, dung nham, robot tuần tra, cổng đích → Chơi thử & đăng Online 1 chạm.
   - **Code HTML5 / JS + PlayForge Online SDK**: Tự động tích hợp `window.PlayForge.submitScore()`, `reportLiveScore()`, `sendEvent()`, `onEvent()` cho game tự code.
   - **Nhúng Link Game Web**: Gắn URL bất kỳ game HTML5 nào bạn tự host (Vercel, GitHub Pages, itch.io...) gom hết vào 1 app Android.
4. **🏆 Bảng Xếp Hạng, Phòng Chơi & Hồ Sơ**:
   - Tạo phòng Công khai / Riêng tư, mã mời 4 ký tự, chat trực tiếp trong phòng.
   - Tùy chỉnh tên, Avatar và cấu hình địa chỉ IP Server LAN/Cloud ngay trong app.

---

## 🚀 Cách chạy nhanh trên máy tính & điện thoại (Cùng Wi-Fi)

```powershell
cd C:\Users\MCC\.gemini\antigravity\scratch\playforge-android
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

- Mở trình duyệt tại: `http://localhost:4000`
- Mở trên điện thoại Android cùng Wi-Fi bằng địa chỉ LAN in ra ở terminal (ví dụ: `http://192.168.1.x:4000`). Có thể chọn **Thêm vào màn hình chính (Add to Home Screen)** để chạy full-screen như app native.

---

## 📱 Cách đóng gói & xuất file APK Android (Capacitor)

Dự án Android Studio hoàn chỉnh đã được tạo sẵn tại `app/android/`:

1. Cài đặt **Android Studio** (có sẵn JDK & Android SDK).
2. Nếu bạn có chỉnh sửa mã nguồn giao diện trong `app/src`, chạy lệnh đồng bộ:
   ```powershell
   cd app
   npm run android:sync
   ```
3. Mở thư mục `app/android` bằng **Android Studio** (hoặc chạy `npm run android:open`).
4. Trong Android Studio, chọn **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
5. Cài file `app/android/app/build/outputs/apk/debug/app-debug.apk` lên điện thoại Android!
6. Mở app → tab **Hồ Sơ** → nhập địa chỉ IP LAN server (ví dụ `http://192.168.1.x:4000`) hoặc URL server bạn đã deploy lên Cloud (Render/Railway/VPS) rồi bấm **Kết nối**.
