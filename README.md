# THE WANDERING KNIGHT — Phase 1: Core Game Foundation (v0.1.0)

Game nhập vai hành động (Action RPG) thế giới mở góc nhìn top-down, phong cách pixel art trung cổ giả tưởng. Người chơi là một hiệp sĩ tự do, đi khám phá, chiến đấu thời gian thực, thu thập tài nguyên, nhận nhiệm vụ, giao dịch với NPC, rèn trang bị và xuống hang động. Game chạy hoàn toàn offline, chơi đơn, bằng tiếng Anh trong game; tài liệu dự án bằng tiếng Việt.

- Engine: **Phaser 3.90.0** · Ngôn ngữ: **TypeScript 5.7** (strict) · Build: **Vite 7**
- Góc nhìn: top-down 2D, tile **48×48**, pixel art gốc (không dùng asset bên ngoài)
- Nền tảng: **PC (web)** và **Android** (hướng dẫn đóng gói trong [docs/ANDROID.md](docs/ANDROID.md))
- Lưu game: **LocalStorage** (3 slot, checksum, backup, migration)
- Điều khiển: bàn phím + chuột, và cảm ứng đa điểm (joystick ảo + 5 nút)

![Main menu](docs/screenshots/menu.png)
![Gameplay](docs/screenshots/gameplay.png)

---

## 1. Chạy nhanh

Yêu cầu: **Node.js 20.19+** (hoặc 22.12+) và npm.

```bash
npm install          # cài dependency theo package-lock.json
npm run dev          # chạy dev server tại http://localhost:3000
npm run build        # kiểm tra TypeScript + build production vào dist/
npm run preview      # xem bản build tại http://localhost:4173
npm run typecheck    # chỉ chạy tsc --noEmit
```

- Bản build production đã có sẵn trong `dist/`. Có thể mở bằng bất kỳ static server nào (ES module cần HTTP, không mở trực tiếp bằng `file://` trên desktop).
- `vite.config.ts` dùng `base: './'` nên bản build chạy được từ thư mục con hoặc trong WebView.
- Tạo lại toàn bộ pixel art (tùy chọn): cần Python 3.10+ và Pillow.

```bash
# nếu chưa có Pillow: python3 -m pip install pillow   (hoặc dùng .venv)
python3 tools/generate_assets.py     # ~3 giây, sinh lại public/assets/
```

---

## 2. Điều khiển

### PC — bàn phím

| Hành động | Phím |
|---|---|
| Di chuyển 8 hướng | `W A S D` hoặc phím mũi tên |
| Tấn công | `Space` hoặc `J` |
| Né (lướt, bất tử ngắn) | `Shift` |
| Đỡ đòn | giữ `F` (chỉ đỡ hướng trước mặt) |
| Kỹ năng xoáy kiếm (Whirlwind, 35 stamina, hồi 6 giây) | `Q` |
| Tương tác (NPC, rương, thảo dược, cổng) | `E` |
| Dùng bình máu / bình stamina | `1` / `2` (hoặc bấm vào ô nhanh) |
| Mở bản đồ thế giới | `M` |
| Tạm dừng / đóng bảng | `Esc` |

### Android / cảm ứng

- **Bên trái:** joystick ảo 8 hướng, có deadzone 0.22 và theo ngón tay kể cả khi ngón trượt ra ngoài vùng tròn.
- **Bên phải:** `ATTACK`, `BLOCK` (giữ), `SKILL`, `DODGE`, `USE` (tương tác). Nút `USE` mờ đi khi không có gì để tương tác.
- Hỗ trợ **multi-touch**: một ngón giữ joystick, ngón khác bấm đòn đánh cùng lúc (đã kiểm thử bằng sự kiện touch thật).
- Nút `MAP` và nút tạm dừng nằm trên HUD góc phải trên. Ô nhanh nằm giữa cạnh dưới.
- Trang được khóa cuộn / phóng to (`touch-action: none`, `viewport-fit=cover`); khi xoay dọc có màn hình nhắc xoay ngang.
- Chế độ hiển thị điều khiển cảm ứng: `AUTO` (bật trên thiết bị cảm ứng), `ON`, `OFF` — đổi trong Settings.
- Game tự dò touch pointer đầu tiên để bật điều khiển cảm ứng khi đang ở `AUTO`.

---

## 3. Nội dung Phase 1

### 3.1. Ba zone có bản đồ, môi trường và cấu hình riêng

| Zone | Đặc điểm | Quái | Tài nguyên / rương |
|---|---|---|---|
| **Greenfield** (44×30 tile) | Đồng cỏ, làng có quán trọ, lò rèn, nhà dân, chợ, giếng, hồ nước, rừng nhỏ, đường mòn, cổng đá phía đông | 8 Green Slime, 1 Forest Wolf | Thảo dược, quặng sắt, rương Pondside Cache (40 vàng + bình máu + quặng) |
| **Blackwood** (46×32) | Rừng già: cây cổ thụ, mưa nhẹ, lá rơi, lều thợ săn, tàn tích miếu, khu rừng bí mật (Whispering Glade), miệng hang phía đông | 5 Forest Wolf, 3 Slime, 1 Wolf canh tàn tích, 1 Wolf trong glade | Thảo dược, quặng, tinh thể, rương |
| **Old Cavern** (44×30) | Hang động nhiều phòng nối hành lang: thạch nhũ, tinh thể phát sáng, hang thạch anh, kho báu, hốc rêu, hang ánh trăng | 9 Cave Bat, 2 Wolf | Quặng sắt, tinh thể, 2 rương kho báu |

- Mỗi zone có tilemap, bố cục, ánh sáng, thời tiết, hạt môi trường, cỏ lay, tài nguyên, quái, NPC, cổng dịch chuyển và landmarks riêng (không chỉ đổi màu nền).
- **Chuyển zone:** đi vào cổng phát sáng → lưu vị trí + trạng thái → màn chuyển cảnh → tải zone mới → đặt nhân vật tại điểm xuất hiện tương ứng → tự động lưu. Vật phẩm, vàng, trang bị, nhiệm vụ, rương đã mở, landmarks đã khám phá, ngày/giờ được giữ nguyên.
- Quái bị tiêu diệt và tài nguyên đã hái được ghi nhận theo **ngày trong game**; sang ngày mới chúng xuất hiện lại, còn **rương đã mở thì không bao giờ hồi lại**.

### 3.2. Nhân vật & chiến đấu

- Hiệp sĩ sprite 48×48, 8 hướng (S, SW, W, NW, N, NE, E, SE), animation `idle` 4 frame, `walk` 6 frame, `attack` 4 frame, `hurt` 2 frame, `death` 4 frame. Hướng nhìn theo hướng di chuyển.
- Di chuyển mượt, chuẩn hóa đường chéo (tốc độ chéo không nhanh hơn), va chạm hình tròn với tile (nước, tường hang) và hình chữ nhật với prop/công trình, có sliding, giới hạn bản đồ. Bước di chuyển dài (lướt) được chia nhỏ để không xuyên tường.
- Camera follow mượt có deadzone, bounds đúng kích thước zone, `roundPixels`, `pixelArt`, fade khi chuyển zone, rung nhẹ khi trúng đòn.
- Chiến đấu thời gian thực:
  - Đòn thường theo **hướng nhân vật** (arc dot-product + bán kính), chỉ trúng quái trong tầm và trong hình quạt trước mặt; có hitbox/hurtbox riêng, windup, cooldown, knockback, chí mạng, i-frames sau khi trúng đòn và khi lướt.
  - `Block` chỉ đỡ đòn từ phía trước, tiêu hao stamina; `Dodge` lướt nhanh + bất tử ngắn; `Skill` Whirlwind đánh mọi hướng, tốn 35 stamina, hồi 6 giây.
  - Bình máu hồi 45 HP, bình stamina hồi 55 stamina; stamina tự hồi khi không đánh/đỡ.
  - Lên cấp bằng EXP từ quái/nhiệm vụ: tăng max HP, max Stamina, hồi đầy khi lên cấp.
- **Hai bậc trang bị thay đổi lối chơi:** vũ khí (Worn Shortsword 12 → Tempered Blade 17 → Knightsteel Sword 24 → Dawnbreaker 33 sát thương) và giáp (Worn Plate → Reinforced Plate → Knight Plate → Warden Plate, giảm sát thương nhận vào). Rèn tại lò rèn Bran.

### 3.3. Quái vật & AI

| Quái | HP | Sát thương | Tốc độ (đi / đuổi) | Tầm phát hiện | Loot |
|---|---|---|---|---|---|
| **Green Slime** | 30 | 6 | 34 / 46 | 120 | Slime Gel (78%), hiếm khi bình máu; 3–8 vàng, 14 XP |
| **Forest Wolf** | 48 | 9 | 56 / 92 | 175 | Wolf Pelt (85%), hiếm khi bình stamina; 6–13 vàng, 26 XP |
| **Cave Bat** | 24 | 7 | 74 / 104 | 150 | Bat Wing (80%), hiếm khi bình stamina; 5–11 vàng, 20 XP; bay (bóng đổ lệch) |

- Máy trạng thái AI: `IDLE → PATROL → DETECT → CHASE → ATTACK → RETURN → IDLE` (kèm `HURT`, `DEAD`). Quái tuần tra quanh vị trí gốc, có thời gian nghỉ ngẫu nhiên, đuổi theo người chơi, tấn công có windup + hiển thị dấu hiệu, bỏ đuổi khi người chơi đi xa hoặc chết rồi quay về chỗ cũ. Có xử lý kẹt tường và giới hạn số AI hoạt động theo chế độ đồ họa.
- Quái rơi vàng và vật phẩm dạng pickup; người chơi đi qua sẽ tự nhặt. Thanh máu nhỏ hiện trên đầu quái khi bị đánh.

### 3.4. NPC, cửa hàng, lò rèn, quán trọ, nhiệm vụ

| NPC | Vai trò | Chức năng thật trong game |
|---|---|---|
| Mara (Greenfield) | Chủ quán trọ The Gilded Tankard | Nghỉ 10 vàng: hồi đầy HP/Stamina, chuyển sang 07:00 ngày hôm sau, quái & thảo dược hồi lại, rương đã mở giữ nguyên |
| Bran (Greenfield) | Thợ rèn | Rèn vũ khí/giáp: trừ vàng + quặng sắt + tinh thể + da sói theo bảng cấp, cập nhật chỉ số thật; nút bị khóa khi thiếu nguyên liệu |
| Mira (Greenfield) | Thương nhân | Mua bình máu (16 vàng), bình stamina (14 vàng), quặng sắt (18 vàng); bán slime gel, da sói, cánh dơi, thảo dược, quặng, tinh thể, cổ vật |
| Elder Rowan (Greenfield) | Trưởng làng | Bảng nhiệm vụ: nhận → theo dõi tiến độ → nhận thưởng (vàng, XP, vật phẩm) |
| Pell (Greenfield) | Lữ khách | Hội thoại nhiều câu |

- Nhiệm vụ: **Slime Trouble** (diệt 5 slime → 60 vàng, 70 XP, 1 bình máu), **A Healer's Request** (hái 3 thảo dược → 45 vàng, 55 XP, 1 bình stamina), **Shadows of Blackwood** (khám phá Blackwood → 80 vàng, 90 XP).
- Mở bảng NPC bằng `E`/nút `USE`; đóng bằng `Esc`, nút `CLOSE` hoặc `E` lần nữa. Khi bảng mở, game tạm dừng mô phỏng, HUD và điều khiển cảm ứng được ẩn.

### 3.5. HUD, bản đồ thế giới, thời gian

- HUD phong cách trung cổ pixel: chân dung hiệp sĩ, tên, cấp, vàng, thanh HP (có vạch chia), thanh Stamina, thanh XP mảnh, ngày, đồng hồ, buổi trong ngày, tên zone, minimap (địa hình + landmarks + cổng + quái gần + vị trí người chơi nhấp nháy), 2 ô nhanh, nút MAP và tạm dừng, dòng gợi ý tương tác, banner tên zone, toast thông báo, lớp nháy đỏ khi trúng đòn, bộ đếm FPS (tùy chọn).
- **Bản đồ thế giới** (`M` hoặc nút MAP): hiển thị 3 zone (vùng đã khám phá có địa hình thu nhỏ, tên, landmarks; vùng chưa khám phá hiện `?` và "Unexplored/Mysterious Land"), đường nối vàng giữa vùng đã đi, đường nét đứt tới vùng kế bên, vị trí người chơi nhấp nháy, thống kê zone/landmark. Zone mới thêm vào `ZONES` sẽ tự xuất hiện trên bản đồ.
- **Ngày/đêm:** một ngày game dài 600 giây thực (1440 phút game). Bốn buổi Morning / Noon / Evening / Night; bảng màu ambient (multiply), độ tối, đèn halo (đuốc, lò rèn, quán trọ, tinh thể, cổng, đèn người chơi), đom đóm ban đêm thay đổi liên tục. Thời gian chạy trong lúc chơi, dừng khi mở bảng/menu, được lưu vào save.

### 3.6. Main Menu & cài đặt

- **New Game:** chọn 1 trong 3 slot; slot trống bắt đầu ngay; slot đã có dữ liệu hỏi xác nhận ghi đè; slot lỗi hiện "Damaged save data" và có thể ghi đè.
- **Continue:** chỉ bật khi có save; chọn slot để tải, hiển thị cấp, zone, ngày, vàng, thời gian chơi, thời điểm lưu.
- **Settings:** Graphics `LOW / MEDIUM / HIGH`, Touch controls `AUTO / ON / OFF`, Show FPS `ON / OFF` — lưu ngay vào LocalStorage.
- **Credits:** thông tin dự án, font, engine, giấy phép.
- **Exit:** chỉ hiện trong môi trường desktop có thể tự đóng cửa sổ (Electron/Tauri); trình duyệt và Android WebView ẩn mục này (Android dùng nút Back/HOME của hệ thống).
- Nền menu là tranh pixel art tĩnh được vẽ bằng script, có ánh sáng lò/village, sương trôi, đom đóm, tàn lửa chuyển động nhẹ.

![World map](docs/screenshots/world-map.png)
![Shop](docs/screenshots/shop.png)

---

## 4. Lưu game & tương thích

- 3 slot: `twk.save.slot.1`, `twk.save.slot.2`, `twk.save.slot.3`; slot đang chơi: `twk.activeSlot`; cài đặt: `twk.settings.v1`.
- Mỗi save là envelope `{ version, checksum, data }`:
  - `checksum`: FNV-1a trên JSON của `data`. Khi đọc, sai checksum → coi là hỏng.
  - `backup`: mỗi lần ghi đè slot, bản cũ được giữ ở `<key>.bak`. Nếu bản chính hỏng hoặc thiếu, game tự tải từ `.bak` và sửa lại bản chính.
  - Dữ liệu hỏng cả bản chính lẫn backup **không bị tự xóa**; slot hiển thị "Damaged save data". Người chơi phải chủ động ghi đè.
  - `version`: hiện tại là `2`. Bản `v1` (chưa có tầng trang bị, stamina, nhiệm vụ, landmarks) được tự động nâng cấp lên `v2` khi tải, giữ nguyên dữ liệu cũ; file save chỉ được ghi lại ở dạng v2 ở lần lưu kế tiếp. Không có bước nào xóa save khi cập nhật.
  - Kiểm tra hợp lệ + chuẩn hóa giá trị (máu, vàng, cấp, tọa độ, inventory...) sau khi tải.
- Dữ liệu được lưu: nhân vật (vị trí, hướng, HP, stamina, cấp, XP, vàng, cấp vũ khí/giáp, số quái đã hạ), zone hiện tại, ngày, phút trong ngày, inventory, trạng thái từng zone (rương đã mở, tài nguyên đã hái, quái đã diệt theo ngày, đã khám phá), danh sách zone đã thăm, landmarks, nhiệm vụ + tiến độ, tổng thời gian chơi.
- **Thời điểm lưu:** tự động mỗi 25 giây khi đang chơi; khi chuyển zone; khi sang ngày mới (kể từ khi ngủ trọ); khi hồi sinh; khi đóng tab/ẩn trang (`pagehide`/`visibilitychange`); khi bấm Save Game trong menu tạm dừng; khi trở về Main Menu.
- Nếu LocalStorage không khả dụng (chế độ riêng tư), game báo toast "Save failed" và vẫn chạy tiếp trong phiên.

---

## 5. Đồ họa, hiệu ứng & tối ưu Android

- Toàn bộ art là **pixel art gốc** sinh bằng Python + Pillow trong `tools/`:
  - 9 sprite sheet 48×48 (hiệp sĩ, 3 loại quái, 5 NPC), tileset 28 tile (8×4 tile 48px), 31 prop (nhà, cây, đá, rương, tinh thể, hàng rào, cổng...), 9 icon vật phẩm, 12 icon UI, 12 hiệu ứng FX, nền menu 640×360.
  - Không dùng asset ngoài, không CDN; font Cinzel + Pixelify Sans được đóng gói cục bộ qua `@fontsource` (SIL OFL 1.1).
- Hiệu ứng môi trường có kiểm soát: cỏ lay (tween), tán cây đung đưa, nước đổi 3 frame, bụi/phấn hoa, mưa, lá rơi, đom đóm, đèn halo nhấp nháy, bóng đổ, slash arc/ring/flash/smoke/số sát thương. Số lượng hạt và AI giới hạn theo chất lượng.
- **Ba chế độ chất lượng** (đổi trong Settings, áp dụng ngay):

| | LOW | MEDIUM | HIGH |
|---|---|---|---|
| Hệ số hạt (`PARTICLE_SCALE`) | 0.25 | 0.6 | 1.0 |
| Số AI hoạt động tối đa | 6 | 10 | 18 |
| Cỏ lay (`GRASS_COUNT`) | 0 | 26 | 64 |
| Đom đóm / lá rơi | Tắt | Có | Có |

- Tối ưu khác: tilemap layer dựng sẵn (không tạo object mỗi frame cho địa hình), đối tượng UI/Graphics được tái sử dụng, pool cho FxSystem/PickupSystem, tầm cập nhật AI giới hạn theo khoảng cách + ngân sách AI, texture minimap cache theo zone, không nạp toàn bộ thế giới cùng lúc (chỉ zone hiện tại), canvas logic 640×360 phóng to bằng FIT + `pixelArt`/`roundPixels` nên chi phí GPU thấp trên điện thoại.

---

## 6. Cấu trúc thư mục

```text
the-wandering-knight/
├─ index.html                 # Trang gốc + splash + meta viewport mobile
├─ package.json / package-lock.json
├─ vite.config.ts / tsconfig.json
├─ README.md
├─ docs/
│  ├─ ANDROID.md              # Hướng dẫn đưa game lên Android
│  ├─ DEVELOPMENT.md          # Kiến trúc & hướng dẫn phát triển tiếp
│  └─ screenshots/            # Ảnh chụp từ bản build production
├─ public/assets/             # Toàn bộ art đã sinh (56 file PNG)
├─ tools/                     # Pipeline sinh art bằng Python + Pillow
│  ├─ generate_assets.py      # Entry point: chạy cả hai script dưới
│  ├─ gen_sprites.py          # Nhân vật, quái, NPC, icon, FX
│  ├─ gen_world.py            # Tile, prop, nền menu
│  └─ art_common.py           # Tiện ích vẽ pixel
├─ src/
│  ├─ main.ts                 # Khởi tạo Phaser.Game, font, scene
│  ├─ style.css               # CSS toàn màn hình, chống cuộn/zoom
│  ├─ config/constants.ts     # Hằng số cân bằng, bảng cấp trang bị, chất lượng
│  ├─ types/index.ts          # Interface dùng chung
│  ├─ data/                   # items, enemies, quests, zones, animations
│  ├─ world/                  # Tiles, ZoneLayout (sinh bản đồ từ data)
│  ├─ systems/                # 15 hệ thống độc lập (xem docs/DEVELOPMENT.md)
│  ├─ scenes/                 # BootScene, MenuScene, GameScene, UIScene
│  ├─ ui/                     # UiKit, Hud, TouchControls, WorldMapPanel, NpcPanel
│  └─ utils/math.ts
├─ dist/                      # Bản build production (đã tạo sẵn)
└─ .gitignore
```

---

## 7. Kiểm thử đã thực hiện

Các kiểm tra dưới đây chạy trên **Chromium (Playwright) với bản dev và bản build production**, dùng `window.__WK__` (cầu debug chỉ tồn tại trong GameScene) để đọc trạng thái thật và mô phỏng input.

| Hạng mục | Kết quả | Cách kiểm tra / ghi chú |
|---|---|---|
| TypeScript strict | ✅ 0 lỗi | `npx tsc --noEmit` |
| Build production | ✅ thành công | `npm run build` → `dist/` (Phaser tách chunk riêng) |
| Boot & Main Menu | ✅ | Boot tải đủ 56 asset, splash ẩn, menu hiển thị, Continue bật/tắt đúng |
| New Game + ghi đè slot | ✅ | Slot trống bắt đầu ngay; slot có dữ liệu hỏi xác nhận; slot hỏng ghi đè được |
| Continue | ✅ | Tải đúng slot, đúng vị trí/HP/XP/vàng/inventory/thời gian/trạng thái zone |
| Di chuyển 8 hướng | ✅ | Joystick ảo và debug: đổi hướng, animation walk/idle, đường chéo chuẩn hóa (dx≈dy) |
| Va chạm | ✅ | Đẩy vào tile nước bị chặn đúng (dừng ở 1476 < giới hạn 1478); không xuyên tường/prop |
| Camera | ✅ | Follow mượt, scroll thay đổi theo nhân vật, có góc camera trong debug |
| Chiến đấu | ✅ | Slime 30 HP: 3 đòn (12 sát thương/đòn) → chết; trạng thái HURT, XP +14, rơi vàng + gel, tự nhặt |
| Block / Dodge / Skill | ✅ | Block bật/tắt; Dodge bất tử + dịch 81px; Skill trừ 35 stamina, vào cooldown ~6s |
| AI quái | ✅ | Chuỗi trạng thái quan sát được: IDLE → PATROL → DETECT → CHASE → ATTACK, HURT, DEAD; bỏ đuổi: RETURN → IDLE |
| 5 slime bị diệt | ✅ | Tăng đúng `defeatedHere`, lên cấp 2 (max HP 100→114), nhặt đủ loot |
| Chuyển zone | ✅ | Greenfield → Blackwood → Old Cavern → Blackwood → Greenfield; xuất hiện đúng điểm spawn; tự lưu khi chuyển |
| Giữ trạng thái zone | ✅ | Rương đã mở, inventory, vàng, XP, cấp, trang bị, thời gian giữ nguyên qua nhiều lần chuyển zone và qua save/load |
| Quái hồi theo ngày | ✅ | Sang ngày mới, `defeated` reset và quái xuất hiện lại; rương vẫn giữ trạng thái đã mở |
| NPC: cửa hàng | ✅ | Mua bình máu 16 vàng, bán slime gel +6 vàng, mua quặng sắt 18 vàng; số lượng và vàng cập nhật đúng |
| NPC: lò rèn | ✅ | Rèn vũ khí tier 0→1 (−80 vàng, −2 quặng); rèn giáp tier 0→1 (−70 vàng, −1 quặng, −1 da sói); nút khóa khi thiếu nguyên liệu |
| NPC: quán trọ | ✅ | Nghỉ 10 vàng: ngày 2→3, 07:00 sáng, HP/Stamina đầy, quái hồi, rương giữ nguyên, tự lưu |
| NPC: nhiệm vụ | ✅ | Nhận Slime Trouble → diệt đủ 5 → trạng thái completed → nhận thưởng +60 vàng, +70 XP, +1 bình máu |
| Bản đồ thế giới | ✅ | Mở/đóng bằng `M`, nút HUD và nút CLOSE; hiển thị 3 zone, đường nối, landmarks, vị trí người chơi |
| Ngày/đêm & ánh sáng | ✅ | Morning/Noon/Evening/Night đổi màu ambient + đèn; đèn người chơi không còn rò rỉ ban ngày (đã sửa lỗi phát hiện khi test) |
| Multi-touch | ✅ | Sự kiện touch thật (CDP): ngón 1 giữ joystick → nhân vật đi; ngón 2 bấm ATTACK khi đang giữ joystick → nhân vật tấn công, trừ stamina; nhả phím dừng đúng |
| Nút USE cảm ứng | ✅ | Chạm USE cạnh Bran mở bảng lò rèn |
| Save/load & autosave | ✅ | Lưu tay, tự động 25 giây, khi thoát trang, khi về menu; reload trang rồi Continue vẫn đúng dữ liệu |
| Backup save | ✅ | Làm hỏng bản chính của slot 3 → tự khôi phục từ `.bak`, sửa lại bản chính, tải được |
| Save hỏng không backup | ✅ | Hiện "Damaged save data", nút UNREADABLE bị khóa, dữ liệu hỏng **không bị xóa** khỏi LocalStorage |
| Migration v1→v2 | ✅ | Tạo save v1 (thiếu trường mới) → hiện trong Continue → tải được với giá trị mặc định, lưu lần sau thành v2 |
| Cài đặt | ✅ | Đổi Graphics/Touch/FPS ở menu và pause, lưu LocalStorage, áp dụng lại sau reload |
| Về Main Menu | ✅ | Tạm dừng → Return to Main Menu: lưu game, menu hiện, Continue tải lại đúng trạng thái |
| Tử vong & hồi sinh | ✅ | Hết HP → overlay "You Have Fallen"; Rise Again → Greenfield, 75% HP, giữ vàng/XP/đồ |
| Pipeline asset | ✅ | `tools/generate_assets.py` chạy 2.7 giây, sinh lại 56 file giống hệt từng byte (md5 khớp) |

**Chưa kiểm tra / giới hạn đã biết:**

- Chưa build APK và chưa chạy trên thiết bị Android thật (môi trường này không có Android SDK/thiết bị). Joystick, nút cảm ứng và multi-touch đã được kiểm bằng sự kiện touch mô phỏng trong Chromium; cần kiểm lại trên máy thật theo [docs/ANDROID.md](docs/ANDROID.md).
- Chưa kiểm tra trên Firefox/Safari thật; code dùng API chuẩn (WebGL/Canvas, LocalStorage, Pointer/Touch) và Phaser 3.90.
- FPS đo trong trình duyệt headless của môi trường test chỉ đạt ~30–40 FPS do render bằng phần mềm (SwiftShader); chưa có số đo trên GPU điện thoại thật.
- Phase 1 **không có âm thanh** (không nằm trong yêu cầu bắt buộc); chữ trong game là tiếng Anh.
- Mục Exit bị ẩn trên web/Android; nếu đóng gói Capacitor và muốn có nút Exit thật, xem ghi chú trong docs/ANDROID.md.

---

## 8. Tài liệu liên quan

- [docs/ANDROID.md](docs/ANDROID.md) — đóng gói bằng Capacitor, cấu hình WebView, xoay ngang, kiểm thử cảm ứng, build APK/AAB và các lưu ý offline.
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) — kiến trúc từng hệ thống, luồng dữ liệu, cách thêm zone/quái/NPC/vật phẩm/nhiệm vụ, cách thay art, cân bằng và debug.

## 9. Credits & giấy phép

- Thiết kế, mã nguồn, pixel art: thực hiện cho dự án này (art sinh bởi `tools/`).
- Phaser 3 — MIT License. TypeScript, Vite — giấy phép tương ứng của dự án.
- Font **Cinzel** (Natanael Gama) và **Pixelify Sans** (Stefie Justprince) — SIL Open Font License 1.1, đóng gói offline qua `@fontsource`.
- Không có asset hình ảnh/âm thanh bên ngoài, không CDN, không gọi mạng khi chạy.
