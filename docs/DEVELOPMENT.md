# Hướng dẫn phát triển tiếp — THE WANDERING KNIGHT

Tài liệu dành cho lập trình viên muốn mở rộng game sau Phase 1. Mã nguồn 37 file TypeScript, khoảng 8.700 dòng, strict mode, không phụ thuộc ngoài Phaser + font.

---

## 1. Kiến trúc tổng quan

### Scene

| Scene | File | Vai trò |
|---|---|---|
| `boot` | `src/scenes/BootScene.ts` | Nạp toàn bộ texture/spritesheet theo key cố định, đăng ký animation, đọc settings & save, ẩn splash, mở menu |
| `menu` | `src/scenes/MenuScene.ts` | Nền pixel art động, New Game / Continue (chọn slot), Settings, Credits, Exit có điều kiện |
| `game` | `src/scenes/GameScene.ts` | Vòng lặp mô phỏng, tạo và nối các hệ thống, chuyển zone, lưu game, cầu debug `window.__WK__` |
| `ui` | `src/scenes/UIScene.ts` | Scene trong suốt nằm trên `game`, sở hữu `UIManager` (HUD, touch, bản đồ, NPC, pause, death) |

Game luôn chạy đồng thời `game` + `ui`. `UIScene` được `GameScene` launch sau khi mọi hệ thống đã tạo. Khi UI mở bảng (map/pause/NPC/death), `UIManager` phát `ui:blocking-changed { blocking: true }`; `GameScene` dùng `isUiBlocking()` để dừng mô phỏng (thời gian, AI, chiến đấu, di chuyển) nhưng vẫn vẽ khung hình.

### Các hệ thống độc lập (`src/systems/`)

| Hệ thống | Trách nhiệm chính |
|---|---|
| `EventBus.ts` | Bus sự kiện có kiểu (`ui:toast`, `ui:prompt`, `ui:npc`, `ui:player-died`, `ui:blocking-changed`, `zone:entered`, `day:changed`, `player:levelup`, `quest:updated`, `settings:changed`, `save:done`, `save:failed`, `combat:hit`...). Không phụ thuộc Phaser |
| `SettingsStore.ts` | Đọc/ghi `twk.settings.v1`: quality, touchControls, showFps; phát `settings:changed` |
| `SaveSystem.ts` | Envelope checksum FNV-1a, backup `.bak`, validate, migrate `v1→v2`, sanitize, 3 slot; không tự xóa save |
| `WorldState.ts` | Chủ sở hữu dữ liệu save đang chơi: inventory, vàng, quest, trạng thái zone (rương/tài nguyên/quái theo ngày), landmarks, đồng bộ player |
| `TimeSystem.ts` | Đồng hồ game (600 giây thực/ngày), 4 buổi, bảng màu ambient + độ tối, nghỉ trọ tới 07:00 hôm sau |
| `InputSystem.ts` | Gộp bàn phím (WASD/mũi tên, Space/J, Shift, F, Q, E, 1, 2) và input ảo (joystick, nút cảm ứng) thành một trạng thái thống nhất; deadzone 0.22, chuẩn hóa chéo, edge-trigger `wasPressed`, `clearPressed` |
| `MovementSystem.ts` | Di chuyển hình tròn vs tile + rect, sliding theo trục, chia bước chống xuyên tường; interface `CollisionWorld` |
| `PlayerSystem.ts` | Chỉ số, stamina, facing 8 hướng, animation, state (`idle/walk/attack/dodge/hurt/dead`), nhận sát thương/knockback/i-frames, XP/lên cấp, ghi vào save |
| `CombatSystem.ts` | Đòn thường theo hình quạt hướng nhìn, skill Whirlwind, block, dodge, potion, hitbox/hurtbox, cooldown, crit, knockback, damage numbers, gọi `EnemySystem.damageEnemy` |
| `EnemySystem.ts` | Sinh quái theo zone + ngày, AI state machine `IDLE→PATROL→DETECT→CHASE→ATTACK→RETURN` (+HURT/DEAD), giới hạn AI theo chất lượng, thanh máu, va chạm, gọi callback khi quái chết |
| `ZoneManager.ts` | Dựng zone: tilemap, prop, công trình, NPC, rương, tài nguyên, cổng, đèn, thời tiết, cỏ; cung cấp `CollisionWorld`; xử lý tương tác/gợi ý, portal, landmark, gom tài nguyên, mở rương; cập nhật ánh sáng mỗi frame |
| `CameraSystem.ts` | Follow mượt có deadzone, bounds, snap, fade, flash, shake |
| `FxSystem.ts` | Pool hiệu ứng: slash arc, ring, text nổi, flash, smoke, bụi; depth theo lớp |
| `PickupSystem.ts` | Vàng/vật phẩm rơi dạng orb, hút về người chơi, nhặt tự động, gọi `WorldState` |
| `QuestSystem.ts` | Nhận/theo dõi/trả nhiệm vụ; hook `onEnemyKilled`, `onItemGathered`, `onZoneVisited`; thưởng vàng/XP/vật phẩm; phát toast |
| `ZoneManager` + `ZoneLayout` | `src/world/ZoneLayout.ts` sinh bản đồ từ `ZoneDef`: tile nền, đường mòn, sông/hồ, rừng, công trình, prop trang trí, collision, staticRects, reserved |
| `UIManager.ts` | Sở hữu `Hud`, `TouchControls`, `WorldMapPanel`, `NpcPanel`, pause & death overlay; xử lý phím `M`/`Esc`/`E`, chặn mô phỏng, ẩn/hiện touch theo settings |

### Luồng một frame `GameScene.update`

1. Nếu UI đang chặn hoặc đang chuyển zone → `simActive = false`.
2. `TimeSystem.update` (chỉ chạy khi `simActive` và người chơi còn sống) → có thể phát `day:changed`.
3. `ZoneManager.update` (ánh sáng, nước, cổng, landmark, tương tác, portal). Nếu một hội thoại vừa mở, dừng phần còn lại của frame.
4. Nếu vẫn active: đọc phím potion, `CombatSystem.update`, `PlayerSystem.update`, `EnemySystem.update`, `PickupSystem.update`.
5. Tự động lưu mỗi 25 giây (`AUTOSAVE_INTERVAL_MS`).

### Dữ liệu & điều khiển theo hướng data-driven

- `src/data/zones.ts`: toàn bộ định nghĩa 3 zone (kích thước, seed, môi trường, spawn, portal + `spawnByPortal`, buildings, props, NPC, chests, resources, enemies, landmarks, caveRooms/caveCorridors, mapX/mapY/mapW/mapH).
- `src/data/enemies.ts`, `items.ts`, `quests.ts`: chỉ số quái/loot, vật phẩm/giá, nhiệm vụ/thưởng.
- `src/config/constants.ts`: cân bằng chiến đấu, bảng cấp vũ khí/giáp, tốc độ, chất lượng đồ họa, hằng số thời gian.
- `src/world/ZoneLayout.ts`: thuật toán dựng bản đồ từ `ZoneDef` (không cần vẽ tay tilemap).

---

## 2. Thêm zone mới (ví dụ: `sunken_marsh`)

1. Mở `src/types/index.ts`: thêm `'sunken_marsh'` vào `ZoneId` (và `Environment` nếu muốn phong cách mới, ví dụ `'swamp'`).
2. Thêm `ZoneDef` vào `ZONES` trong `src/data/zones.ts`:
   - `id`, `name`, `subtitle`, `environment` (`meadow | forest | cavern`), `width`, `height`, `seed`, `spawn`.
   - `portals`: cổng đi (tọa độ tile) và `to`, `toPortal`; thêm cổng quay lại ở zone cũ; khai báo `spawnByPortal` ở zone mới (khóa `from_<zone_cũ>`).
   - `mapX, mapY, mapW, mapH`: vị trí/kích thước trên bản đồ thế giới (bản đồ vẽ ở hệ tọa độ 640×360; xem 3 zone hiện có để canh).
   - `buildings`, `props`, `npcs`, `chests`, `resources`, `enemies`, `landmarks` (id landmark nên có tiền tố zone, duy nhất toàn cục).
   - Với hang động: `caveRooms`, `caveCorridors`, `cavePropSpots` (xem Old Cavern).
3. Thêm liên kết trong `WORLD_MAP_LINKS` (cùng file) và thêm id vào `ZONE_ORDER`.
4. Nếu muốn tile riêng: thêm tile vào `Tiles.ts` + `tools/gen_world.py` (tileset 8 cột × 4 hàng, 48px) + map tile trong `ZoneLayout.buildZoneLayout` (hiện có `buildMeadow`, `buildForest`, `buildCavern`).
5. Nếu môi trường mới: thêm nhánh trong `ZoneManager.setupWeather()` / `updateLighting`, bảng màu trong `TimeSystem.getLook`, và (tùy chọn) màu minimap trong `Hud.updateMinimapBase`.
6. Chạy `npm run build`; zone mới sẽ tự xuất hiện trên bản đồ thế giới (đã khám phá/chưa khám phá) và trong minimap.

> Không cần sửa `ZoneManager.loadZone`, `GameScene.enterZone`, `WorldMapPanel` hay `Hud` cho zone mới nếu dùng lại tile/environment có sẵn.

---

## 3. Thêm quái vật mới

1. `src/types/index.ts`: thêm vào `EnemyKind`.
2. `src/data/enemies.ts`: thêm `EnemyDef` (hp, damage, speed, chaseSpeed, detectRange, loseRange, attackRange/cooldown/windup/radius/knockback, patrolRadius, idleTime, bodyRadius, hurtRadius, scale, shadowWidth, depthOffset, canFly, xp, goldMin/Max, loot[]).
3. Sprite: tạo sheet 1 hàng × 20 cột frame 48×48 (idle 0–3, move 4–9, attack 10–13, hurt 14–15, death 16–19) đặt tại `public/assets/sprites/<kind>.png`. Có thể viết thêm hàm vẽ trong `tools/gen_sprites.py`.
4. `src/scenes/BootScene.ts`: thêm `<kind>` vào danh sách load spritesheet.
5. `src/data/animations.ts`: thêm `<kind>` vào mảng `enemyKinds` trong `registerAnimations`; `enemyAnim()` tự sinh key.
6. `src/systems/EnemySystem.ts`: kiểm tra nhánh đặc biệt nếu cần (bay, tầm đánh, sprite size trong `renderY`/vẽ hp bar). Với loại đi bộ cơ bản, chỉ cần dữ liệu là đủ.
7. Đặt quái trong zone: `enemies: [{ id: 'sm_thing_1', kind: '<kind>', x: ..., y: ... }]` (tọa độ tile; nên chừa chỗ trống quanh vị trí spawn).
8. Loot: thêm item tương ứng vào `items.ts` nếu cần (xem mục 4).

---

## 4. Thêm vật phẩm / cửa hàng / rương

- `src/types/index.ts`: thêm vào `ItemId`.
- `src/data/items.ts`: thêm `ITEMS[id]` (name, description, sellPrice, buyPrice tùy chọn) và `ITEM_FRAME[id]` (chỉ số frame trong `ui/items.png`, hiện có 9 frame 24×24; nếu thêm frame mới, sửa `tools/gen_sprites.py` và sinh lại).
- Muốn bán trong shop: thêm id vào `SHOP_STOCK` hoặc `SHOP_BUYS`.
- Muốn rơi từ quái: thêm vào `loot` của quái.
- Muốn nằm trong rương: thêm vào `items` của `ChestDef` (ví dụ `{ id: 'gf_chest_pond', gold: 40, items: { herb: 1 } }`).
- Thu thập từ môi trường: thêm `ResourceDef` vào zone (`kind`: `'herb' | 'iron_node' | 'crystal'` — xem `ZoneManager` phần resource).

---

## 5. Thêm NPC / nhiệm vụ

- **NPC mới:** thêm vào `npcs` của zone (`id`, `name`, `title`, `sprite` — một trong 5 sheet `npc_*` —, `lines[]`, `service`: `'talk' | 'shop' | 'forge' | 'inn' | 'quests'`, tọa độ tile). `NpcPanel.render()` rẽ nhánh theo `service`; muốn dịch vụ mới (ví dụ `'stable'`) hãy thêm `case` và hàm `renderStable()` trong `src/ui/NpcPanel.ts`.
- **NPC sprite mới:** thêm tên vào `NPC_SPRITES` trong `animations.ts`, load trong `BootScene`, tạo file PNG 4 hàng × 4 cột (hàng S, W, E, N; idle cột 0–1, đi 2–3).
- **Nhiệm vụ mới:** thêm `QuestDef` vào `QUESTS` trong `src/data/quests.ts` (`type: 'kill' | 'gather' | 'explore'`, `target`, `count`, thưởng). `QuestSystem` đã hook sẵn:
  - `kill`: `onEnemyKilled(kind)` — target là `EnemyKind`.
  - `gather`: `onItemGathered(itemId)` — gọi từ callback khi hái tài nguyên.
  - `explore`: `onZoneVisited(zoneId)` — target là `ZoneId`.
  - Nếu cần loại nhiệm vụ mới, thêm hàm hook tương ứng trong `QuestSystem.ts` và gọi từ nơi phát sinh sự kiện.

---

## 6. Thay thế / nâng cấp art

Game chỉ phụ thuộc **tên texture, kích thước frame và thứ tự frame**; thay PNG cùng tên là đủ, không phải sửa gameplay.

| Texture key | Kích thước | Bố cục |
|---|---|---|
| `knight` | 20 cột × 8 hàng, frame 48×48 | Hàng theo hướng: 0 S, 1 SW, 2 W, 3 NW, 4 N, 5 NE, 6 E, 7 SE. Cột: idle 0–3, walk 4–9, attack 10–13, hurt 14–15, death 16–19 |
| `slime`, `wolf`, `bat` | 20 cột × 1 hàng, frame 48×48 | idle 0–3, move 4–9, attack 10–13, hurt 14–15, death 16–19 |
| `npc_innkeeper`, `npc_blacksmith`, `npc_merchant`, `npc_elder`, `npc_trader` | 4 cột × 4 hàng, frame 48×48 | Hàng S, W, E, N; idle 0–1, đi 2–3 |
| `terrain` | 8 cột × 4 hàng, tile 48×48 (384×192) | 28 tile theo thứ tự trong `src/world/Tiles.ts` (`TILE` index = số thứ tự tile từ trái sang phải, trên xuống dưới) |
| `items`, `icons` | frame 24×24 | `ITEM_FRAME` trong `items.ts`; icon UI: 0 kiếm, 1 khiên, 2 dodge, 3 skill, 4 khiên đỡ, 5 pause, 8 coin, 9 tim, 10 stamina, 11 bàn tay (tương tác) — xem `TouchControls.ts`, `Hud.ts`, `NpcPanel.ts` |
| `prop-<kind>` | Kích thước tùy ý, gốc tọa độ giữa-cạnh dưới | 31 prop trong `public/assets/props/`; vùng va chạm khai báo trong `PROP_SPECS` (`src/world/ZoneLayout.ts`) |
| `fx-*` | Xem `BootScene.FX_IMAGES`; `fx-leaves` 8×8 (2 frame), `fx-grass_tuft` 16×20 | Dùng bởi `FxSystem`, `ZoneManager` |
| `menu_bg` | 640×360 | Nền menu |

- Nhân vật dùng gốc tọa độ `PLAYER_ORIGIN_Y = 0.875` (chân nhân vật) trong `constants.ts`; khi thay sprite cần giữ chân nhân vật nằm gần cạnh dưới khung 48×48.
- Sau khi thay art thủ công, không cần chạy `generate_assets.py` (script này sẽ ghi đè các file do nó sinh). Nếu muốn giữ art tự sinh, sửa `tools/gen_sprites.py` / `gen_world.py` rồi chạy lại.
- Muốn thêm animation mới cho hiệp sĩ: mở rộng `CHAR_COLS` + `registerAnimations` + `PlayerSystem.playAnim`.

---

## 7. Lưu game: thêm trường dữ liệu mới

1. Thêm trường vào interface trong `src/types/index.ts` (`SaveData` / `PlayerSave` / `WorldSave` / `ZoneStateSave`).
2. Tăng `SAVE_VERSION` trong `src/config/constants.ts` (hiện tại `2`).
3. Trong `SaveSystem.migrate(raw)`: thêm khối `if (version < 3) { ... gán mặc định ...; version = 3; }`. Chỉ thêm/đổi giá trị, không xóa dữ liệu cũ.
4. Trong `SaveSystem.validateSaveData`: kiểm tra kiểu/giá trị hợp lệ của trường mới (dữ liệu sai → coi là hỏng, sẽ thử backup).
5. Trong `SaveSystem.sanitize`: clamp/chuẩn hóa giá trị sau khi tải.
6. `createNewSaveData`: khởi tạo giá trị mặc định cho save mới.
7. Nếu trường phản ánh thực thể runtime (vị trí, HP...), cập nhật `PlayerSystem.writeToSave` hoặc `WorldState.syncPlayer`.

Không đổi tên key LocalStorage (`twk.save.slot.N`) để bản cũ vẫn đọc được. Không thêm logic xóa save tự động.

---

## 8. Cân bằng & cấu hình nhanh

| Muốn đổi | Sửa ở |
|---|---|
| Máu/sát thương/tốc độ/cooldown/tầm đánh | `COMBAT`, `PLAYER_*`, `STAMINA_*` trong `src/config/constants.ts` |
| Cấp vũ khí/giáp, giá rèn | `WEAPON_TIERS`, `ARMOR_TIERS` trong `constants.ts` |
| Chỉ số quái, loot, XP, vàng | `src/data/enemies.ts` |
| Giá mua/bán | `src/data/items.ts` (`buyPrice`, `sellPrice`), `INN_REST_COST` |
| Độ dài ngày, chu kỳ autosave | `DAY_LENGTH_SECONDS`, `AUTOSAVE_INTERVAL_MS` trong `constants.ts` |
| Chất lượng đồ họa | `PARTICLE_SCALE`, `MAX_ACTIVE_AI`, `GRASS_COUNT` trong `constants.ts`; `SettingsStore.DEFAULTS` |
| Độ khó/cấp độ nhân vật | `xpForLevel`, `XP_BASE`, `XP_GROWTH`, `PlayerSystem.addXp` |

---

## 9. Debug & kiểm thử tự động

Trong `GameScene.create()`, `window.__WK__` được cài đặt (tồn tại cả ở bản production; nếu muốn ẩn, bọc `installDebugBridge()` bằng `if (import.meta.env.DEV)`):

```ts
window.__WK__.getState()             // snapshot trạng thái: player, enemies, time, inventory, quests, zone, camera, portals...
window.__WK__.teleport(x, y)         // dịch chuyển theo pixel thế giới
window.__WK__.teleportTile(tx, ty)   // dịch chuyển theo tile
window.__WK__.pressAction('attack', true|false)  // 'attack'|'dodge'|'block'|'skill'|'interact'|'potionHealth'|'potionStamina'
window.__WK__.joystick(x, y, active) // đặt joystick ảo
window.__WK__.usePotion('health'|'stamina')
window.__WK__.save()                 // lưu tay
window.__WK__.getTileAt(tx, ty)      // { tile, collision }
window.__WK__.setTime(minutes)       // đặt giờ trong ngày (0..1439)
```

Ngoài ra `window.__WK_GAME__` là instance `Phaser.Game` (truy cập scene, hệ thống, registry...). Dùng Playwright/Puppeteer để kiểm thử theo cách đã làm ở Phase 1 (xem bảng trong README). Có thể dùng các đoạn script tương tự để viết bộ test hồi quy.

Trước khi phát hành, luôn chạy:

```bash
npx tsc --noEmit && npm run build
```

và kiểm tra thủ công ít nhất: New Game → di chuyển/va chạm → đánh quái → mở rương → chuyển zone → quay lại → Continue sau reload.

---

## 10. Quy ước & gợi ý mở rộng

- Giữ các hệ thống trong `systems/` độc lập với UI; giao tiếp qua `EventBus` hoặc tham chiếu có kiểm soát. UI không sửa trực tiếp state của enemy/zone mà gọi API của hệ thống.
- Không thêm vòng lặp tạo object mới mỗi frame (đặc biệt Graphics/Text/Particle); tái sử dụng Graphics, pool trong `FxSystem`/`PickupSystem`, cache minimap.
- Pixel-perfect: mọi tọa độ vẽ thế giới nên `Math.round`; cửa sổ logic cố định 640×360, phóng to bằng FIT.
- Chữ hiển thị trong game dùng tiếng Anh (font Pixelify Sans / Cinzel chỉ có bộ ký tự Latin); muốn thêm tiếng Việt cần font hỗ trợ dấu và mở rộng `UiKit.addText`.
- Tính năng gợi ý cho Phase sau: âm thanh (Phaser Sound/Music), save export/import, nhiều loại vũ khí/kỹ năng, NPC đi lại theo lịch, thời tiết theo mùa, thêm zone (xem mục 2), bảng inventory đầy đủ, controller, APK release, đa ngôn ngữ.
- Cập nhật tài liệu này và README khi thêm hệ thống/zone mới.
