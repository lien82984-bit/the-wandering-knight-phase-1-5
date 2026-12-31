# Đưa THE WANDERING KNIGHT lên Android

Game đã được chuẩn bị sẵn cho WebView:

- Bản build dùng đường dẫn tương đối (`base: './'`) và nằm gọn trong `dist/` (khoảng 1.8 MB, không gọi mạng).
- Font, hình ảnh, Phaser đều nằm trong bundle; chơi hoàn toàn offline.
- Điều khiển cảm ứng tự bật trên thiết bị cảm ứng (`Settings → Touch controls: AUTO`), joystick trái + 5 nút phải, multi-touch, chống cuộn/zoom trang.
- `index.html` đã có `viewport-fit=cover`, `user-scalable=no`; có màn hình nhắc xoay ngang khi cầm dọc.

> **Trạng thái trong repo này:** chưa có thư mục `android/` và chưa có file APK/AAB, vì môi trường build hiện tại không có Android SDK/Android Studio. Các thao tác dưới đây là hướng dẫn đầy đủ để tạo và build trên máy của bạn.

---

## Cách 1 (khuyến nghị): Capacitor

Capacitor bọc bản build web vào một app Android gốc, phục vụ file qua scheme `https://localhost` nên ES module, font, LocalStorage đều hoạt động đúng mà không cần sửa code.

### Yêu cầu

- Node.js 20.19+ và npm (đã dùng để build dự án).
- Android Studio (bản mới, kèm JDK 17 hoặc 21 và Android SDK 34/35+).
- Thiết bị Android hoặc emulator (API 23+; nên dùng WebView/Chrome bản mới).

### Các bước

```bash
# 1. Trong thư mục gốc dự án, cài Capacitor (chỉ làm một lần)
npm install @capacitor/core @capacitor/cli @capacitor/android

# 2. Khởi tạo cấu hình Capacitor (tạo capacitor.config.ts)
npx cap init "The Wandering Knight" "com.wanderingknight.game" --web-dir dist

# 3. Build bản production rồi thêm nền tảng Android
npm run build
npx cap add android
npx cap sync android

# 4. Mở trong Android Studio
npx cap open android
```

Trong Android Studio: chọn thiết bị/emulator → **Run**. Hoặc build APK bằng dòng lệnh:

```bash
cd android
./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk

# Bản phát hành (cần cấu hình signing trong Android Studio):
./gradlew assembleRelease      # APK
./gradlew bundleRelease        # AAB để đưa lên Google Play
```

Mỗi lần sửa code/asset, chỉ cần:

```bash
npm run build && npx cap sync android
```

### Cấu hình Android nên chỉnh

Mở `android/app/src/main/AndroidManifest.xml`:

```xml
<activity
    android:name=".MainActivity"
    android:screenOrientation="sensorLandscape"
    android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"
    android:hardwareAccelerated="true"
    android:exported="true"
    ... >
```

- `sensorLandscape`: game 16:9 nằm ngang, tự đảo trái/phải theo cảm biến; xoay dọc sẽ hiện màn hình nhắc xoay ngang.
- `hardwareAccelerated="true"`: bật tăng tốc GPU cho WebGL (template Capacitor đã bật sẵn).
- **Offline:** Capacitor có thể thêm quyền `android.permission.INTERNET` trong template; game không cần mạng. Nếu muốn khóa tuyệt đối, xóa quyền đó khỏi manifest (WebView phục vụ asset cục bộ vẫn chạy).
- **Toàn màn hình (ẩn thanh trạng thái / thanh điều hướng):** có thể dùng `@capacitor/status-bar` (ẩn) kết hợp theme `Theme.AppCompat.NoActionBar` trong `res/values/styles.xml`, hoặc để mặc định.
- **Nút Exit trên menu:** theo thiết kế, mục Exit chỉ hiện trên Electron/Tauri (nơi `window.close()` đóng được cửa sổ). Trong Capacitor nó bị ẩn; người chơi thoát bằng nút Back/Home của Android. Nếu muốn thêm nút Exit thật trong bản Android:
  1. `npm install @capacitor/app`
  2. Trong `src/scenes/MenuScene.ts`, đổi `canExitApp()` để trả về `true` khi `(window as any).Capacitor?.isNativePlatform?.()`.
  3. Trong `onClick` của Exit, gọi `(window as any).Capacitor?.Plugins?.App?.exitApp?.()` trước khi gọi `window.close()`.

### Lưu ý khi chạy trên máy thật

- Save nằm trong LocalStorage của WebView (`twk.save.slot.1..3`). Gỡ app hoặc xóa dữ liệu ứng dụng sẽ xóa save; cập nhật app (cài đè) giữ nguyên save.
- Khi app bị đẩy xuống nền hoặc đóng, sự kiện `pagehide` / `visibilitychange` kích hoạt lưu khẩn cấp; game cũng tự lưu mỗi 25 giây và mỗi lần chuyển zone.
- Nên khóa xoay dọc bằng `sensorLandscape` và bật chế độ toàn màn hình để có trải nghiệm tốt nhất.

### Kiểm thử trên máy thật (checklist)

1. Mở app → splash tắt → Main Menu hiện đủ 4 nút (New Game, Continue, Settings, Credits) và nền có hiệu ứng chuyển động.
2. New Game → chọn slot trống → vào Greenfield; joystick trái di chuyển 8 hướng; nhân vật không xuyên tường/nước.
3. Giữ joystick một ngón + bấm ATTACK bằng ngón khác → nhân vật vừa đi vừa đánh, không mất input.
4. Thử BLOCK (giữ), SKILL, DODGE, USE (đứng cạnh NPC/rương/thảo dược).
5. Không có hiện tượng cuộn trang, phóng to, bôi đen chữ hay bàn phím ảo bật lên.
6. Mở rương Pondside Cache → chuyển sang Blackwood → quay lại → rương vẫn mở, vật phẩm còn nguyên.
7. Tắt hẳn app → mở lại → Continue → đúng vị trí, cấp, vàng, ngày/giờ.
8. Settings: thử LOW / MEDIUM / HIGH; bật Show FPS để theo dõi khung hình trên máy.
9. Xoay dọc → hiện màn hình nhắc xoay ngang; xoay ngang lại → chơi tiếp bình thường.
10. Thử các tỉ lệ màn hình phổ biến (16:9, 19.5:9, 20:9, máy tính bảng 4:3): HUD và nút cảm ứng phải nằm gọn trong vùng an toàn, không bị tai thỏ/thanh điều hướng che khuất nghiêm trọng.

Gỡ lỗi trên thiết bị: bật USB Debugging, mở Chrome trên PC → `chrome://inspect` → chọn WebView của app để xem console, network, FPS.

---

## Cách 2: WebView thủ công trong Android Studio (không dùng Capacitor)

Nếu bạn muốn tự viết Activity:

1. Tạo project Android trống (Kotlin), copy toàn bộ nội dung `dist/` vào `app/src/main/assets/` (giữ nguyên thư mục `assets/` và `static/`).
2. **Không dùng `file:///android_asset/...`** vì WebView chặn ES module và CORS với origin `file://`. Hãy phục vụ asset qua `WebViewAssetLoader` (thư viện `androidx.webkit:webkit`) theo origin `https://appassets.androidplatform.net`.
3. Thêm dependency `implementation("androidx.webkit:webkit:1.12.1")` và đoạn code tương tự:

```kotlin
class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val webView = WebView(this)
        setContentView(webView)

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, url: Uri): WebResourceResponse? =
                loader.shouldInterceptRequest(url)
        }

        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.mediaPlaybackRequiresUserGesture = false
        webView.setBackgroundColor(0xFF0A0812.toInt())
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html")
    }
}
```

4. Trong `AndroidManifest.xml`, đặt cho Activity:

```xml
android:screenOrientation="sensorLandscape"
android:configChanges="orientation|screenSize|keyboardHidden|smallestScreenSize|screenLayout|uiMode"
android:hardwareAccelerated="true"
```

5. Chạy thử như cách 1.

---

## Cách 3: PWA / TWA (tùy chọn)

Bản build tĩnh có thể đưa lên bất kỳ hosting HTTPS nào rồi thêm `manifest.webmanifest` + service worker nếu muốn cài như PWA hoặc bọc bằng Trusted Web Activity (Bubblewrap) để có APK. Cách này cần mạng cho lần cài đặt/hosting; nếu muốn chơi hoàn toàn offline ngay trong app, hãy dùng Capacitor (cách 1).

---

## Câu hỏi thường gặp

**Tại sao không mở trực tiếp `dist/index.html` bằng `file://`?**
Vì trình duyệt/WebView chặn `<script type="module">` và font từ `file://` do CORS. Luôn phục vụ `dist/` qua HTTP(S) (Capacitor/WebViewAssetLoader/static server).

**Game có cần Internet không?**
Không. Bundle chứa đủ Phaser, font, hình ảnh; không có CDN hay API ngoài.

**Muốn giảm dung lượng / tăng FPS trên máy yếu?**
Đặt mặc định chất lượng trong `src/systems/SettingsStore.ts` (`DEFAULTS.quality = 'LOW'`) hoặc hướng dẫn người chơi chọn LOW; xem thêm `MAX_ACTIVE_AI`, `GRASS_COUNT`, `PARTICLE_SCALE` trong `src/config/constants.ts`.
