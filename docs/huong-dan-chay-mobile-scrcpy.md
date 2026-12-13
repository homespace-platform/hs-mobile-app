# Chạy dev trên điện thoại thật bằng scrcpy

Dành cho máy đã có môi trường dev HomeSpace. Giữ `.env` đang dùng ở gốc repo; trên điện thoại thật, để trống `EXPO_PUBLIC_ANDROID_API_HOST`.

## Lần đầu clone: build và cài APK dev

Máy cần có Node.js ≥ 22, JDK 21 và Android Studio/SDK 36. Chạy `npm ci`, đặt `.env` và `google-services.json` của Firebase ở gốc repo, cắm điện thoại và chấp nhận quyền USB debugging. Sau đó chạy:

```powershell
npm run run:android -- --device
```

Chọn điện thoại thật khi được hỏi. Lệnh sẽ build, cài app và mở Metro. Khi build/cài xong, bấm **Ctrl+C**, chạy `npm run start:dev-client -- --localhost` rồi bấm **a** để dùng USB thay cho IP LAN. APK beta/release không dùng để chạy Metro.

## Đã build: chạy lại hoặc đổi sang điện thoại khác

1. **Rút điện thoại cũ, cắm máy mới**, bật **USB debugging** và chấp nhận cấp quyền. Nếu dùng lại máy cũ thì giữ kết nối USB.
2. **Dừng Metro cũ bằng Ctrl+C**.
3. **Cài APK dev đã build vào máy mới — chỉ lần đầu**:

   ```powershell
   cd D:\Projects\homespace\hs-mobile-app
   & 'D:\AppData\Android\platform-tools\adb.exe' -d install -r .\android\app\build\outputs\apk\debug\app-debug.apk
   ```

   **Máy đã cài APK dev phù hợp thì bỏ bước 3.** Thay đường dẫn `adb.exe` nếu Android SDK nằm ở nơi khác.

4. **Chạy Metro** tại thư mục `hs-mobile-app`:

   ```powershell
   npm run start:dev-client -- --localhost
   ```

5. Metro sẵn sàng thì bấm **a**. Nếu dev launcher hỏi địa chỉ, nhập `http://localhost:4000`.
6. **Mở terminal khác để chiếu màn hình**:

   ```powershell
   scrcpy -d
   ```

Chỉ để một điện thoại USB kết nối; đóng phiên RDB/emulator cũ. Giữ USB và terminal Metro mở, sửa code rồi lưu để app tự cập nhật. Kết thúc thì **Ctrl+C** và đóng scrcpy.

Lệnh chạy Metro tự đọc `.env` và gọi script `android:connect` có sẵn để nối cổng **4000**, cùng các cổng Gateway/Keycloak nếu URL trong `.env` là localhost. Backend local vẫn phải đang chạy; API deploy cần Internet.

Dùng lại APK dev hiện có khi chỉ đổi điện thoại. Khi đổi thư viện/cấu hình native hoặc Firebase config, chạy `npx expo prebuild --platform android --no-install` rồi build lại; prebuild cập nhật native nên giữ bản sao các chỉnh sửa native thủ công. Chỉ sửa JS/TS/UI thì không cần build lại.

## Khi gặp lỗi

- **Rút/cắm lại USB khi Metro vẫn chạy:** mở terminal khác tại repo và chạy `npm run android:connect`, rồi mở lại HomeSpace.
- **Đổi `.env` nhưng app còn dùng URL cũ:** dừng Metro, chạy lại `npm run start:dev-client -- --localhost --clear`. Kiểm tra `.env.local` nếu có.
- **Điện thoại không được nhận:** chạy `adb devices -l`, kiểm tra cáp dữ liệu và chấp nhận USB debugging. Nếu PowerShell không tìm thấy `adb`, dùng `adb.exe` trong thư mục `platform-tools` của Android SDK.
- **Có nhiều thiết bị:** đóng phiên RDB/emulator hoặc ngắt thiết bị không dùng trước khi bấm **a**.
- **Lần đầu mở báo timeout:** bundle đầu tiên có thể lâu hơn thời gian chờ của app. Đợi Metro tạo bundle xong rồi bấm **a** để mở lại; không cần build lại APK.
- **Cài APK báo khác chữ ký:** bản beta và dev có thể dùng khóa khác nhau. Gỡ bản cũ sẽ mất dữ liệu local; không tự gỡ nếu chưa chấp nhận điều đó.

scrcpy chỉ chiếu/điều khiển điện thoại; HomeSpace chạy trên điện thoại và lấy code từ Metro. Nếu `.env` trỏ production, dùng tài khoản test để tránh tác động dữ liệu thật.

Xem riêng: [Remote Test Lab](huong-dan-chay-mobile-remote-test-lab.md) · [Build APK beta](huong-dan-build-mobile.md).
