import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { clamp, formatTime } from '../utils/math';
import { TILE, isWaterTile } from '../world/Tiles';
import { addText, DEPTH_UI, drawPanel, UI_COLORS, UiButton } from './UiKit';

interface ToastEntry {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  text: Phaser.GameObjects.Text;
  expireAt: number;
  height: number;
}

const HP_BAR = { x: 54, y: 24, w: 128, h: 8 };
const ST_BAR = { x: 54, y: 35, w: 112, h: 6 };
const XP_BAR = { x: 54, y: 44, w: 128, h: 3 };
const QUICK_SLOTS = [
  { kind: 'health' as const, x: 286, y: 331, frame: 0, key: '1' },
  { kind: 'stamina' as const, x: 318, y: 331, frame: 1, key: '2' },
];
const TOAST_COLORS: Record<string, number> = {
  info: 0x8fb8e0, good: 0x98e09a, gold: 0xf0c56a, danger: 0xff8f84,
};

export interface HudCallbacks {
  onOpenMap: () => void;
  onOpenPause: () => void;
  onQuickSlot: (kind: 'health' | 'stamina') => void;
}

/** In-game heads-up display: bars, clock, minimap, quick slots, prompt, banner, toasts. */
export class Hud {
  private scene: Phaser.Scene;
  private game: GameScene;
  private callbacks: HudCallbacks;

  private root: Phaser.GameObjects.Container;
  private panelG: Phaser.GameObjects.Graphics;
  private barsG: Phaser.GameObjects.Graphics;
  private minimapMarkersG: Phaser.GameObjects.Graphics;
  private minimapImage: Phaser.GameObjects.Image;
  private minimapBg: Phaser.GameObjects.Graphics;

  private hpText: Phaser.GameObjects.Text;
  private levelText: Phaser.GameObjects.Text;
  private goldText: Phaser.GameObjects.Text;
  private dayText: Phaser.GameObjects.Text;
  private clockText: Phaser.GameObjects.Text;
  private phaseText: Phaser.GameObjects.Text;
  private zoneText: Phaser.GameObjects.Text;
  private fpsText: Phaser.GameObjects.Text;

  private quickIcons: Phaser.GameObjects.Image[] = [];
  private quickCounts: Phaser.GameObjects.Text[] = [];
  private quickZones: Phaser.GameObjects.Zone[] = [];

  private promptContainer: Phaser.GameObjects.Container;
  private promptBg: Phaser.GameObjects.Graphics;
  private promptIcon: Phaser.GameObjects.Image;
  private promptText: Phaser.GameObjects.Text;
  private promptLabel: string | null = null;

  private bannerBg: Phaser.GameObjects.Graphics;
  private bannerTitle: Phaser.GameObjects.Text;
  private bannerSub: Phaser.GameObjects.Text;

  private toasts: ToastEntry[] = [];
  private mapButton: UiButton;
  private pauseButton: UiButton;

  private damageOverlay: Phaser.GameObjects.Rectangle;
  private flashAlpha = 0;

  private lastSlowUpdate = 0;
  private minimapKey = '';
  private minimapRect = { x: 558, y: 14, w: 68, h: 68 };
  private touchMode = false;
  private visible = true;
  private bannerTween?: Phaser.Tweens.Tween;

  constructor(scene: Phaser.Scene, game: GameScene, callbacks: HudCallbacks) {
    this.scene = scene;
    this.game = game;
    this.callbacks = callbacks;

    this.damageOverlay = scene.add.rectangle(0, 0, 640, 360, 0xb02024, 0).setOrigin(0, 0).setDepth(DEPTH_UI.damageOverlay);

    this.root = scene.add.container(0, 0).setDepth(DEPTH_UI.hud);

    // ---------- top-left status panel
    this.panelG = scene.add.graphics();
    drawPanel(this.panelG, 8, 8, 184, 46);
    this.root.add(this.panelG);
    // portrait frame
    this.panelG.fillStyle(0x0c0a13, 0.95).fillRoundedRect(12, 12, 34, 38, 3);
    this.panelG.lineStyle(2, 0xc79a52, 0.9).strokeRoundedRect(12, 12, 34, 38, 3);
    const portrait = scene.add.image(29, 44, 'knight', 0);
    portrait.setOrigin(0.5, 0.88).setDisplaySize(29, 34);
    this.root.add(portrait);
    const nameText = addText(scene, 54, 11, 'WANDERER', { size: 9, color: UI_COLORS.gold, bold: true });
    this.root.add(nameText);
    this.levelText = addText(scene, 111, 11, 'Lv 1', { size: 9, color: '#fff0d0', bold: true });
    this.root.add(this.levelText);
    const coin = scene.add.image(147, 16, 'icons', 8).setDisplaySize(11, 11);
    this.root.add(coin);
    this.goldText = addText(scene, 155, 11, '25', { size: 9, color: '#ffe08a', bold: true });
    this.root.add(this.goldText);

    this.barsG = scene.add.graphics();
    this.root.add(this.barsG);
    this.hpText = addText(scene, HP_BAR.x + HP_BAR.w / 2, HP_BAR.y + HP_BAR.h / 2 + 0.5, '100 / 100', { size: 8, color: '#ffffff', bold: true, stroke: '#1a0c10', strokeThickness: 2 });
    this.hpText.setOrigin(0.5, 0.5);
    this.root.add(this.hpText);
    const hpIcon = scene.add.image(HP_BAR.x - 5, HP_BAR.y + 4, 'icons', 9).setDisplaySize(10, 10);
    this.root.add(hpIcon);
    const stIcon = scene.add.image(ST_BAR.x - 5, ST_BAR.y + 3, 'icons', 10).setDisplaySize(9, 9);
    this.root.add(stIcon);

    // ---------- top-right clock + minimap panel
    const timePanel = scene.add.graphics();
    drawPanel(timePanel, 470, 8, 162, 92);
    this.root.add(timePanel);
    this.dayText = addText(scene, 478, 13, 'DAY 1', { size: 10, color: UI_COLORS.gold, bold: true });
    this.clockText = addText(scene, 478, 26, '08:00', { size: 17, color: '#fff1d2', bold: true });
    this.phaseText = addText(scene, 478, 49, 'Morning', { size: 9, color: UI_COLORS.muted });
    this.zoneText = addText(scene, 478, 63, 'GREENFIELD', { size: 9, color: UI_COLORS.goldBright, bold: true });
    this.root.add([this.dayText, this.clockText, this.phaseText, this.zoneText]);

    this.minimapBg = scene.add.graphics();
    this.minimapBg.fillStyle(0x0a0812, 0.92).fillRoundedRect(555, 12, 70, 72, 4);
    this.minimapBg.lineStyle(2, 0x6a4c2e, 1).strokeRoundedRect(555, 12, 70, 72, 4);
    this.minimapBg.lineStyle(1, 0xc79a52, 0.6).strokeRoundedRect(557, 14, 66, 68, 3);
    this.root.add(this.minimapBg);

    this.minimapImage = scene.add.image(0, 0, '__DEFAULT').setOrigin(0.5, 0.5).setVisible(false);
    this.root.add(this.minimapImage);
    this.minimapMarkersG = scene.add.graphics();
    this.root.add(this.minimapMarkersG);

    this.mapButton = new UiButton(scene, 478, 78, 38, 16, 'MAP', () => this.callbacks.onOpenMap(), { variant: 'ghost', fontSize: 8, depth: DEPTH_UI.hud + 5 });
    this.pauseButton = new UiButton(scene, 520, 78, 24, 16, '', () => this.callbacks.onOpenPause(), { variant: 'ghost', icon: { texture: 'icons', frame: 5, scale: 0.58 }, depth: DEPTH_UI.hud + 5 });

    this.fpsText = addText(scene, 632, 100, '', { size: 8, color: '#b9f0c0', align: 'right' });
    this.fpsText.setOrigin(1, 0).setVisible(false);
    this.root.add(this.fpsText);

    // ---------- quick slots (bottom centre)
    const slotG = scene.add.graphics();
    this.root.add(slotG);
    QUICK_SLOTS.forEach((slot) => {
      drawPanel(slotG, slot.x, slot.y, 28, 26, { fill: 0x14111d, fillAlpha: 0.92, radius: 4, rivets: false });
      const icon = scene.add.image(slot.x + 12, slot.y + 11, 'items', slot.frame).setDisplaySize(20, 20);
      this.root.add(icon);
      this.quickIcons.push(icon);
      const count = addText(scene, slot.x + 25, slot.y + 25, 'x2', { size: 8, color: '#ffe9bb', bold: true, stroke: '#130f18', strokeThickness: 3 });
      count.setOrigin(1, 1);
      this.root.add(count);
      this.quickCounts.push(count);
      const key = addText(scene, slot.x + 3, slot.y + 1, slot.key, { size: 7, color: UI_COLORS.gold, bold: true, stroke: '#130f18', strokeThickness: 2 });
      this.root.add(key);
      const zone = scene.add.zone(slot.x + 14, slot.y + 13, 30, 28).setDepth(DEPTH_UI.hud + 6);
      zone.setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.callbacks.onQuickSlot(slot.kind));
      this.quickZones.push(zone);
    });

    // ---------- interaction prompt
    this.promptContainer = scene.add.container(0, 0);
    this.promptBg = scene.add.graphics();
    this.promptIcon = scene.add.image(0, 0, 'icons', 11).setDisplaySize(15, 15);
    this.promptText = addText(scene, 0, 0, '', { size: 10, color: '#fff0d0', bold: true, stroke: '#130f18', strokeThickness: 3 });
    this.promptText.setOrigin(0, 0.5);
    this.promptContainer.add([this.promptBg, this.promptIcon, this.promptText]);
    this.promptContainer.setVisible(false);
    this.root.add(this.promptContainer);

    // ---------- zone banner
    this.bannerBg = scene.add.graphics();
    this.bannerTitle = addText(scene, 320, 70, '', { size: 22, color: '#ffe6ad', title: true, stroke: '#100c16', strokeThickness: 4, align: 'center' });
    this.bannerTitle.setOrigin(0.5, 0.5);
    this.bannerSub = addText(scene, 320, 91, '', { size: 10, color: '#f1e3bf', stroke: '#100c16', strokeThickness: 3, align: 'center' });
    this.bannerSub.setOrigin(0.5, 0.5);
    this.bannerBg.setAlpha(0);
    this.bannerTitle.setAlpha(0);
    this.bannerSub.setAlpha(0);
    this.root.add([this.bannerBg, this.bannerTitle, this.bannerSub]);

    this.setTouchMode(false);
    this.refreshSlow(true);
  }

  /* ------------------------------------------------------------ visibility */
  setVisible(visible: boolean): void {
    this.visible = visible;
    this.root.setVisible(visible);
    this.mapButton.setVisible(visible);
    this.pauseButton.setVisible(visible);
    for (const z of this.quickZones) {
      z.setVisible(visible);
      if (visible) z.setInteractive({ useHandCursor: true });
      else z.disableInteractive();
    }
    this.damageOverlay.setVisible(visible);
  }

  setTouchMode(touch: boolean): void {
    this.touchMode = touch;
    this.refreshPrompt();
  }

  /* --------------------------------------------------------------- updates */
  update(time: number, delta: number): void {
    this.flashAlpha = Math.max(0, this.flashAlpha - delta * 0.0016);
    const hpRatio = clamp(this.game.player.hp / this.game.player.maxHp, 0, 1);
    const lowPulse = hpRatio < 0.3 && !this.game.player.dead ? 0.1 + 0.06 * Math.sin(time * 0.007) : 0;
    this.damageOverlay.setAlpha(Math.min(1, this.flashAlpha + lowPulse));

    if (time >= this.lastSlowUpdate) {
      this.lastSlowUpdate = time + 90;
      this.refreshSlow(false);
    }
    this.drawBars();
    this.cullToasts(time);
    this.minimapMarkersG.clear();
    this.drawMinimapMarkers(time);
  }

  private drawBars(): void {
    const p = this.game.player;
    const g = this.barsG;
    g.clear();

    // HP
    const hpRatio = clamp(p.hp / p.maxHp, 0, 1);
    g.fillStyle(0x07060b, 0.95).fillRoundedRect(HP_BAR.x - 2, HP_BAR.y - 2, HP_BAR.w + 4, HP_BAR.h + 4, 3);
    g.fillStyle(0x3a1c24, 1).fillRoundedRect(HP_BAR.x, HP_BAR.y, HP_BAR.w, HP_BAR.h, 2);
    g.fillStyle(hpRatio < 0.3 ? 0xff6b5a : 0xcf4e50, 1).fillRoundedRect(HP_BAR.x, HP_BAR.y, Math.max(1, Math.round(HP_BAR.w * hpRatio)), HP_BAR.h, 2);
    g.fillStyle(0xffb0a0, 0.32).fillRect(HP_BAR.x + 1, HP_BAR.y + 1, Math.max(0, Math.round(HP_BAR.w * hpRatio) - 2), 2);
    g.lineStyle(1, 0xc79a52, 0.75).strokeRoundedRect(HP_BAR.x - 2, HP_BAR.y - 2, HP_BAR.w + 4, HP_BAR.h + 4, 3);
    for (let i = 1; i < 5; i++) {
      g.fillStyle(0x07060b, 0.35).fillRect(Math.round(HP_BAR.x + (HP_BAR.w * i) / 5), HP_BAR.y + 1, 1, HP_BAR.h - 2);
    }

    // Stamina
    const stRatio = clamp(p.stamina / p.maxStamina, 0, 1);
    g.fillStyle(0x07060b, 0.95).fillRoundedRect(ST_BAR.x - 2, ST_BAR.y - 2, ST_BAR.w + 4, ST_BAR.h + 4, 3);
    g.fillStyle(0x3a3020, 1).fillRoundedRect(ST_BAR.x, ST_BAR.y, ST_BAR.w, ST_BAR.h, 2);
    g.fillStyle(stRatio < 0.2 ? 0x9a896a : 0xe6b84e, 1).fillRoundedRect(ST_BAR.x, ST_BAR.y, Math.max(1, Math.round(ST_BAR.w * stRatio)), ST_BAR.h, 2);
    g.fillStyle(0xfff0b0, 0.35).fillRect(ST_BAR.x + 1, ST_BAR.y + 1, Math.max(0, Math.round(ST_BAR.w * stRatio) - 2), 1);
    g.lineStyle(1, 0xc79a52, 0.65).strokeRoundedRect(ST_BAR.x - 2, ST_BAR.y - 2, ST_BAR.w + 4, ST_BAR.h + 4, 3);

    // XP sliver
    const xpRatio = clamp(p.xp / p.xpNext, 0, 1);
    g.fillStyle(0x07060b, 0.9).fillRect(XP_BAR.x, XP_BAR.y, XP_BAR.w, XP_BAR.h);
    g.fillStyle(0x8f7ae0, 1).fillRect(XP_BAR.x, XP_BAR.y, Math.round(XP_BAR.w * xpRatio), XP_BAR.h);
    g.fillStyle(0xd8ccff, 0.5).fillRect(XP_BAR.x, XP_BAR.y, Math.round(XP_BAR.w * xpRatio), 1);

    this.hpText.setText(`${Math.ceil(p.hp)} / ${p.maxHp}`);
  }

  private refreshSlow(force: boolean): void {
    const game = this.game;
    const p = game.player;
    const w = game.worldState.world;

    this.levelText.setText(`Lv ${p.level}`);
    this.goldText.setText(String(game.worldState.player.gold));
    const clock = formatTime(w.minutes);
    this.dayText.setText(`DAY ${w.day}`);
    this.clockText.setText(clock);
    this.phaseText.setText(game.timeSystem.phase.label);
    const zoneName = game.zoneManager.zone.name.toUpperCase();
    if (this.zoneText.text !== zoneName) this.zoneText.setText(zoneName);

    // quick slot counts
    const counts = [game.worldState.countItem('potion_health'), game.worldState.countItem('potion_stamina')];
    QUICK_SLOTS.forEach((_, i) => {
      this.quickCounts[i].setText(`x${counts[i]}`);
      this.quickIcons[i].setAlpha(counts[i] > 0 ? 1 : 0.35);
    });

    // FPS toggle
    const showFps = this.game.registry.get('showFps') === true;
    if (showFps) {
      this.fpsText.setVisible(this.visible).setText(`${Math.round(game.game.loop.actualFps)} FPS`);
    } else if (this.fpsText.visible) {
      this.fpsText.setVisible(false);
    }

    // minimap base + markers
    this.updateMinimapBase();
    if (force) this.drawMinimapMarkers(game.time.now);
  }

  private updateMinimapBase(): void {
    const zm = this.game.zoneManager;
    const built = zm.builtZone;
    const key = zm.getMinimapCacheKey();
    if (this.minimapKey === key) return;
    this.minimapKey = key;
    const textureKey = `minimap-${built.def.id}`;
    if (!this.scene.textures.exists(textureKey)) {
      const w = built.def.width;
      const h = built.def.height;
      const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
      for (let ty = 0; ty < h; ty++) {
        for (let tx = 0; tx < w; tx++) {
          const t = built.tiles[ty][tx];
          let color = 0x4f7a4d;
          if (isWaterTile(t)) color = 0x2f6a94;
          else if (t === TILE.DIRT || t === TILE.DIRT_PEBBLE || t === TILE.FOREST_PATH || t === TILE.DIRT_DARK) color = 0x9a7a55;
          else if (t === TILE.COBBLE || t === TILE.COBBLE_ALT) color = 0x8a8a90;
          else if (t === TILE.SAND) color = 0xbca878;
          else if (t === TILE.CAVE_WALL || t === TILE.CAVE_WALL_DARK) color = 0x1e1c2c;
          else if (t === TILE.CAVE || t === TILE.CAVE_PEBBLE || t === TILE.CAVE_CRYSTAL || t === TILE.CAVE_MOSS) color = 0x4a4b66;
          else if (t === TILE.RUIN_FLOOR || t === TILE.MOSS_STONE) color = 0x777583;
          else if (t === TILE.FOREST || t === TILE.FOREST_LEAF || t === TILE.FOREST_DARK) color = 0x355a3e;
          else if (t === TILE.GRASS_LUSH) color = 0x3f703f;
          else if (t === TILE.GRASS_DRY) color = 0x638c52;
          else if (t === TILE.GRASS_TALL) color = 0x3e6c3f;
          g.fillStyle(color, 1);
          g.fillRect(tx * 2, ty * 2, 2, 2);
        }
      }
      g.fillStyle(0xffffff, 0.06);
      g.fillRect(0, 0, w * 2, 1);
      g.generateTexture(textureKey, w * 2, h * 2);
      g.destroy();
    }
    this.minimapImage.setTexture(textureKey).setVisible(true);
    const texW = built.def.width * 2;
    const texH = built.def.height * 2;
    const maxW = 62;
    const maxH = 62;
    const scale = Math.min(maxW / texW, maxH / texH);
    const dispW = texW * scale;
    const dispH = texH * scale;
    const cx = 590;
    const cy = 48;
    this.minimapImage.setPosition(cx, cy).setDisplaySize(Math.round(dispW), Math.round(dispH));
    this.minimapRect = { x: cx - dispW / 2, y: cy - dispH / 2, w: dispW, h: dispH };
  }

  private drawMinimapMarkers(time: number): void {
    const g = this.minimapMarkersG;
    const zm = this.game.zoneManager;
    const def = zm.zone;
    const r = this.minimapRect;
    if (r.w <= 0) return;
    const toMap = (x: number, y: number) => ({
      x: r.x + clamp(x / (def.width * 48), 0, 1) * r.w,
      y: r.y + clamp(y / (def.height * 48), 0, 1) * r.h,
    });
    // landmarks
    for (const lm of def.landmarks) {
      if (!this.game.worldState.world.discoveredLandmarks.includes(lm.id)) continue;
      const p = toMap(lm.x * 48, lm.y * 48);
      g.fillStyle(0xffe08a, 0.9).fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3);
    }
    // portals
    for (const portal of def.portals) {
      const p = toMap(portal.x * 48, portal.y * 48);
      g.fillStyle(0x9fe8ff, 0.95).fillRect(Math.round(p.x) - 2, Math.round(p.y) - 2, 4, 4);
      g.fillStyle(0x0c2030, 1).fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2);
    }
    // nearby enemies
    const enemies = this.game.enemySystem.getMinimapPoints();
    for (const e of enemies) {
      if (Math.abs(e.x - this.game.player.x) > 460 || Math.abs(e.y - this.game.player.y) > 340) continue;
      const p = toMap(e.x, e.y);
      g.fillStyle(e.aggro ? 0xff5a4a : 0xe08a6a, 0.95).fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3);
    }
    // player marker (pulsing)
    const pp = toMap(this.game.player.x, this.game.player.y);
    const pulse = 2.4 + Math.sin(time * 0.008) * 0.7;
    g.fillStyle(0x120c18, 0.9).fillCircle(pp.x, pp.y, pulse + 1.3);
    g.fillStyle(0xffe278, 1).fillCircle(pp.x, pp.y, pulse);
    g.fillStyle(0xffffff, 1).fillCircle(pp.x, pp.y, 1);
  }

  /* ------------------------------------------------------------ prompt etc. */
  get hasPrompt(): boolean {
    return this.promptLabel !== null;
  }

  setPrompt(label: string | null): void {
    if (this.promptLabel === label) return;
    this.promptLabel = label;
    this.refreshPrompt();
  }

  private refreshPrompt(): void {
    const label = this.promptLabel;
    if (!label) {
      this.promptContainer.setVisible(false);
      return;
    }
    const prefix = this.touchMode ? '' : 'E  ';
    this.promptText.setText(prefix + label);
    const textW = this.promptText.width;
    const totalW = Math.min(300, 15 + 5 + textW + 14);
    const x = Math.round(320 - totalW / 2);
    const y = 310;
    const h = 22;
    const g = this.promptBg;
    g.clear();
    g.fillStyle(0x06050a, 0.5).fillRoundedRect(x + 1, y - h / 2 + 2, totalW, h, 5);
    g.fillStyle(0x15121e, 0.95).fillRoundedRect(x, y - h / 2, totalW, h, 5);
    g.lineStyle(2, 0xc79a52, 0.95).strokeRoundedRect(x, y - h / 2, totalW, h, 5);
    g.lineStyle(1, 0xffffff, 0.08).lineBetween(x + 6, y - h / 2 + 3, x + totalW - 6, y - h / 2 + 3);
    this.promptIcon.setPosition(x + 16, y).setDisplaySize(15, 15).setVisible(true);
    this.promptText.setPosition(x + 28, y + 0.5);
    this.promptContainer.setVisible(this.visible);
  }

  /* --------------------------------------------------------------- banner */
  showBanner(title: string, subtitle: string): void {
    this.bannerTitle.setText(title);
    this.bannerSub.setText(subtitle);
    const w = clamp(Math.max(this.bannerTitle.width, this.bannerSub.width) + 110, 230, 430);
    const x = 320 - w / 2;
    const g = this.bannerBg;
    g.clear();
    g.fillStyle(0x07060c, 0.62).fillRoundedRect(x, 55, w, 50, 4);
    g.lineStyle(1, 0xc79a52, 0.8).lineBetween(x + 14, 57, x + w - 14, 57);
    g.lineStyle(1, 0xc79a52, 0.8).lineBetween(x + 14, 103, x + w - 14, 103);
    g.fillStyle(0xffe09a, 0.9).fillRect(320 - 3, 54, 6, 3);
    g.fillRect(320 - 3, 103, 6, 3);
    // fade in, hold, fade out
    this.bannerTween?.remove();
    const targets = [this.bannerBg, this.bannerTitle, this.bannerSub];
    for (const t of targets) t.setAlpha(0);
    this.bannerTween = this.scene.tweens.add({
      targets,
      alpha: 1,
      duration: 260,
      hold: 2350,
      yoyo: true,
      ease: 'Sine.easeInOut',
    });
  }

  /* --------------------------------------------------------------- toasts */
  addToast(text: string, tone: 'info' | 'good' | 'gold' | 'danger' = 'info'): void {
    while (this.toasts.length >= 4) {
      const old = this.toasts.shift();
      old?.container.destroy(true);
    }
    const scene = this.scene;
    const container = scene.add.container(10, 60);
    const bg = scene.add.graphics();
    const txt = addText(scene, 10, 5, text, { size: 9, color: '#f1e3bf', wrapWidth: 218 });
    const w = Math.min(244, txt.width + 20);
    const h = txt.height + 9;
    bg.fillStyle(0x0a0810, 0.88).fillRoundedRect(0, 0, w, h, 3);
    bg.fillStyle(TOAST_COLORS[tone] ?? 0x8fb8e0, 0.95).fillRect(0, 0, 3, h);
    bg.lineStyle(1, 0x6a5a44, 0.8).strokeRoundedRect(0, 0, w, h, 3);
    bg.lineStyle(1, TOAST_COLORS[tone] ?? 0x8fb8e0, 0.3).lineBetween(6, 2, w - 6, 2);
    container.add([bg, txt]);
    this.root.add(container);
    const entry: ToastEntry = { container, bg, text: txt, expireAt: scene.time.now + 3600, height: h };
    this.toasts.push(entry);
    this.layoutToasts();
  }

  private layoutToasts(): void {
    let y = 60;
    for (const t of this.toasts) {
      t.container.setPosition(10, y);
      y += t.height + 4;
    }
  }

  private cullToasts(now: number): void {
    let removed = false;
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      if (now >= this.toasts[i].expireAt) {
        this.toasts[i].container.destroy(true);
        this.toasts.splice(i, 1);
        removed = true;
      }
    }
    if (removed) this.layoutToasts();
  }

  /* -------------------------------------------------------------- feedback */
  flashDamage(): void {
    this.flashAlpha = 0.34;
  }

  destroy(): void {
    this.bannerTween?.remove();
    this.mapButton.destroy();
    this.pauseButton.destroy();
    for (const z of this.quickZones) z.destroy();
    this.root.destroy(true);
    this.damageOverlay.destroy();
  }
}

