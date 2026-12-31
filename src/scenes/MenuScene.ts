import Phaser from 'phaser';
import { bus } from '../systems/EventBus';
import { saveSystem } from '../systems/SaveSystem';
import { settings } from '../systems/SettingsStore';
import type { SlotSummary } from '../types';
import { formatPlayTime } from '../utils/math';
import {
  addBlocker, addPanelBackground, addText, DEPTH_UI, UI_COLORS, UiButton, UiLayer,
} from '../ui/UiKit';
import { WorldState } from '../systems/WorldState';
import { t } from '../localization';

type OverlayKind = 'none' | 'slots' | 'credits' | 'settings';
type SlotMode = 'new' | 'load';

const CONFIRM_DEPTH = { blocker: 120, panel: 122, content: 124, button: 126 } as const;

function formatSavedAt(timestamp: number): string {
  if (!timestamp) return '—';
  try {
    const d = new Date(timestamp);
    const date = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    return `${date}, ${time}`;
  } catch {
    return new Date(timestamp).toISOString().slice(0, 16).replace('T', ' ');
  }
}

/**
 * True only inside desktop shells where window.close() can actually close the
 * game window (Electron, Tauri). Browsers and Android WebViews hide the Exit
 * item; on Android the system Back / Recents buttons close the app instead.
 */
function canExitApp(): boolean {
  const w = window as unknown as { __TAURI__?: unknown };
  if (w.__TAURI__) return true;
  return /Electron/i.test(navigator.userAgent);
}

/**
 * Main menu: animated pixel-art painting, New Game / Continue slot pickers,
 * Settings, Credits and a conditional Exit for native shells.
 */
export class MenuScene extends Phaser.Scene {
  private overlay: OverlayKind = 'none';
  private overlayLayer: UiLayer | null = null;
  private slotMode: SlotMode = 'new';
  private confirmSlot: number | null = null;
  private confirmError = '';
  private baseButtons: Array<{ id: string; btn: UiButton }> = [];
  private settingsButtons: Partial<Record<'quality' | 'touch' | 'fps', UiButton>> = {};
  private keyEscHandler?: () => void;

  constructor() {
    super('menu');
  }

  create(): void {
    this.overlay = 'none';
    this.overlayLayer = null;
    this.confirmSlot = null;
    this.confirmError = '';
    this.baseButtons = [];
    this.settingsButtons = {};

    this.buildBackdrop();
    this.buildTitleAndMenu();

    this.keyEscHandler = () => this.onEscape();
    this.input.keyboard?.on('keydown-ESC', this.keyEscHandler);

    this.cameras.main.fadeIn(280, 8, 7, 12);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.keyEscHandler) this.input.keyboard?.off('keydown-ESC', this.keyEscHandler);
      this.overlayLayer?.destroy();
      this.overlayLayer = null;
    });
  }

  /* ------------------------------------------------------------- backdrop */
  private buildBackdrop(): void {
    this.add.image(320, 180, 'menu_bg').setDepth(-10).setDisplaySize(640, 360);

    // Warm village light, pale moon glow and slow ground mist.
    const villageGlow = this.add.image(342, 192, 'fx-light_radial').setDepth(0)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb160).setAlpha(0.32).setDisplaySize(280, 200);
    this.tweens.add({ targets: villageGlow, alpha: { from: 0.24, to: 0.4 }, scaleX: { from: 1, to: 1.06 }, scaleY: { from: 1, to: 1.06 }, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const moonGlow = this.add.image(508, 66, 'fx-light_radial').setDepth(0)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(0xffe8b8).setAlpha(0.2).setDisplaySize(190, 190);
    this.tweens.add({ targets: moonGlow, alpha: { from: 0.14, to: 0.25 }, duration: 3400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const mist = this.add.image(360, 232, 'fx-light_core').setDepth(1)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(0x8f7fc0).setAlpha(0.08).setDisplaySize(620, 130);
    this.tweens.add({ targets: mist, x: { from: 320, to: 400 }, duration: 14000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const pondGlow = this.add.image(263, 246, 'fx-light_radial').setDepth(1)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(0x7fd4ff).setAlpha(0.12).setDisplaySize(110, 50);
    this.tweens.add({ targets: pondGlow, alpha: { from: 0.06, to: 0.16 }, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // Fireflies drifting across the valley.
    this.add.particles(0, 0, 'fx-firefly', {
      x: { min: 60, max: 610 },
      y: { min: 130, max: 325 },
      lifespan: { min: 3200, max: 6000 },
      speedX: { min: -9, max: 9 },
      speedY: { min: -14, max: -2 },
      scale: { start: 0.7, end: 0.25 },
      alpha: { start: 0.85, end: 0 },
      tint: [0xffe9a0, 0xd8ff9a, 0xfff2c8],
      frequency: 230,
      quantity: 1,
      maxParticles: 26,
      blendMode: 'ADD',
    }).setDepth(2);

    // Chimney embers and warm sparks rising from the village.
    this.add.particles(0, 0, 'fx-particle', {
      x: { min: 296, max: 432 },
      y: { min: 196, max: 222 },
      lifespan: { min: 1600, max: 3200 },
      speedX: { min: -4, max: 4 },
      speedY: { min: -16, max: -6 },
      scale: { start: 0.55, end: 0 },
      alpha: { start: 0.85, end: 0 },
      tint: [0xffcf80, 0xffa050, 0xffe0a0],
      frequency: 360,
      quantity: 1,
      maxParticles: 14,
      blendMode: 'ADD',
    }).setDepth(2);

    // Soft left-side gradient so title and buttons read clearly on any screen.
    const shadeKey = 'menu-shade';
    if (!this.textures.exists(shadeKey)) {
      const canvasTex = this.textures.createCanvas(shadeKey, 480, 4);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        const grad = ctx.createLinearGradient(0, 0, 480, 0);
        grad.addColorStop(0, 'rgba(6, 5, 12, 0.7)');
        grad.addColorStop(0.5, 'rgba(6, 5, 12, 0.42)');
        grad.addColorStop(1, 'rgba(6, 5, 12, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 480, 4);
        canvasTex.refresh();
      }
    }
    if (this.textures.exists(shadeKey)) {
      this.add.image(0, 0, shadeKey).setOrigin(0, 0).setDisplaySize(480, 360).setDepth(4);
    }
    const edge = this.add.graphics().setDepth(4);
    edge.fillStyle(0x06050c, 0.4).fillRect(0, 0, 640, 22);
    edge.fillStyle(0x06050c, 0.55).fillRect(0, 330, 640, 30);
  }

  /* ---------------------------------------------------------- title & menu */
  private buildTitleAndMenu(): void {
    // Title block
    const the = addText(this, 38, 34, 'PHASE 1.5', { size: 10, color: '#e6c37a', bold: true, stroke: '#120d16', strokeThickness: 3 });
    the.setDepth(6);
    const titleStr = t('game.title').toUpperCase();
    const shadow = addText(this, 39, 52, titleStr, { size: 28, color: '#0d0812', title: true, stroke: '#0d0812', strokeThickness: 5 });
    shadow.setDepth(5);
    const title = addText(this, 37, 49, titleStr, { size: 28, color: '#ffe7ae', title: true, stroke: '#241424', strokeThickness: 4 });
    title.setDepth(6);
    if (title.width > 392) title.setScale(392 / title.width);
    if (shadow.width > 392) shadow.setScale(392 / shadow.width);
    const sub = addText(this, 39, 91, t('game.subtitle'), { size: 9, color: '#e3c98e', bold: true, stroke: '#120d16', strokeThickness: 3 });
    sub.setDepth(6);

    // Ornament divider
    const orn = this.add.graphics().setDepth(6);
    orn.lineStyle(1, 0xc79a52, 0.75).lineBetween(39, 110, 200, 110);
    orn.lineStyle(1, 0xc79a52, 0.35).lineBetween(208, 110, 292, 110);
    orn.fillStyle(0xf2cc7c, 0.95).fillTriangle(204, 105, 209, 110, 204, 115).fillTriangle(204, 105, 199, 110, 204, 115);
    orn.fillStyle(0x201626, 1).fillCircle(204, 110, 2);

    const latest = saveSystem.getLatestSlot();
    const hasSave = latest !== null;

    const items: Array<{ id: string; label: string; onClick: () => void; variant: 'primary' | 'secondary' | 'ghost' | 'danger'; enabled: boolean }> = [
      { id: 'new', label: t('menu.new_game').toUpperCase(), onClick: () => this.openSlots('new'), variant: 'primary', enabled: true },
      { id: 'continue', label: t('menu.continue').toUpperCase(), onClick: () => this.openSlots('load'), variant: hasSave ? 'primary' : 'secondary', enabled: hasSave },
      { id: 'settings', label: t('menu.settings').toUpperCase(), onClick: () => this.openSettings(), variant: 'secondary', enabled: true },
      { id: 'lang', label: `${t('settings.language')}: ${settings.get().language === 'vi' ? 'Tiếng Việt' : 'English'}`, onClick: () => { settings.cycleLanguage(); this.scene.restart(); }, variant: 'secondary', enabled: true },
      { id: 'credits', label: 'CREDITS', onClick: () => this.openCredits(), variant: 'ghost', enabled: true },
    ];
    if (canExitApp()) {
      items.push({
        id: 'exit',
        label: t('menu.exit').toUpperCase(),
        variant: 'ghost',
        enabled: true,
        onClick: () => {
          window.close();
          this.showFooterNote('Close the app window to exit.');
        },
      });
    }

    const startY = items.length >= 5 ? 126 : 132;
    items.forEach((item, i) => {
      const btn = new UiButton(this, 38, startY + i * 36, 206, 30, item.label, item.onClick, {
        variant: item.variant,
        fontSize: 11,
        depth: 20,
        enabled: item.enabled,
      });
      this.baseButtons.push({ id: item.id, btn });
    });

    // Save/latest hint next to the menu
    if (hasSave) {
      const slotInfo = saveSystem.listSlots().find((s) => s.slot === latest);
      if (slotInfo) {
        const hint = addText(
          this,
          254,
          startY + 36 + 10,
          `${t('menu.slot_title', { slot: slotInfo.slot })} · ${t('hud.level_short', { level: slotInfo.level })}\n${slotInfo.zoneName}`,
          { size: 8, color: '#cdbf9f', stroke: '#100c16', strokeThickness: 3, lineSpacing: 1 },
        );
        hint.setDepth(6);
      }
    }

    const footerLeft = addText(this, 38, 337, 'v1.5  ·  Offline RPG', { size: 8, color: '#a99c86', stroke: '#0a0810', strokeThickness: 2 });
    footerLeft.setDepth(6);
    const footerRight = addText(this, 602, 337, 'WASD move · Space/J attack · Shift dodge · F block · Q skill · E interact · 1/2 potions · M map · Esc pause', { size: 8, color: '#a99c86', stroke: '#0a0810', strokeThickness: 2, align: 'right' });
    footerRight.setOrigin(1, 0).setDepth(6);
  }

  private showFooterNote(text: string): void {
    const old = this.children.getByName('footer-note');
    old?.destroy();
    const t = addText(this, 38, 320, text, { size: 8, color: '#ffd9a0' });
    t.setName('footer-note').setDepth(6);
  }

  private lockBase(lock: boolean): void {
    for (const entry of this.baseButtons) {
      if (lock) entry.btn.setEnabled(false);
      else entry.btn.setEnabled(entry.id !== 'continue' || saveSystem.getLatestSlot() !== null);
    }
  }

  /* -------------------------------------------------------------- overlays */
  private resetOverlay(): void {
    this.overlayLayer?.destroy();
    this.overlayLayer = null;
    this.overlay = 'none';
    this.confirmSlot = null;
    this.confirmError = '';
    this.settingsButtons = {};
    this.lockBase(false);
  }

  private closeOverlay(): void {
    this.resetOverlay();
  }

  private onEscape(): void {
    if (this.overlay === 'none') return;
    if (this.overlay === 'slots' && this.confirmSlot !== null) {
      this.confirmSlot = null;
      this.confirmError = '';
      this.rebuildSlots();
      return;
    }
    this.closeOverlay();
  }

  private openSlots(mode: SlotMode): void {
    this.overlayLayer?.destroy();
    this.overlayLayer = null;
    this.overlay = 'slots';
    this.slotMode = mode;
    this.confirmSlot = null;
    this.confirmError = '';
    this.lockBase(true);
    this.rebuildSlots();
  }

  private rebuildSlots(): void {
    this.overlayLayer?.destroy();
    const layer = new UiLayer(this);
    this.overlayLayer = layer;
    this.buildSlots(layer, this.slotMode);
    if (this.confirmSlot !== null) this.buildOverwriteConfirm(layer, this.confirmSlot);
  }

  private buildSlots(layer: UiLayer, mode: SlotMode): void {
    const scene = this;
    const px = 88;
    const py = 20;
    const pw = 464;
    const ph = 320;

    addBlocker(layer, 0, 0, 640, 360, 0.74);
    addPanelBackground(layer, px, py, pw, ph, { fill: 0x120f1b, fillAlpha: 0.985 });

    const title = addText(scene, 320, py + 12, mode === 'new' ? 'NEW GAME' : 'CONTINUE', { size: 20, color: UI_COLORS.goldBright, title: true, stroke: '#120e18', strokeThickness: 4, align: 'center' });
    title.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent + 1);
    layer.add(title);
    const sub = addText(scene, 320, py + 38, mode === 'new' ? 'Choose a chronicle to begin a new journey' : 'Choose a saved chronicle to continue', { size: 9, color: UI_COLORS.muted, align: 'center' });
    sub.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent);
    layer.add(sub);

    const slots = saveSystem.listSlots();
    const cardX = px + 18;
    const cardW = pw - 36;
    const cardH = 68;
    slots.forEach((slot, i) => {
      const y = py + 60 + i * 75;
      this.buildSlotCard(layer, slot, mode, cardX, y, cardW, cardH);
    });

    const note = addText(scene, px + 20, py + ph - 34, mode === 'new' ? 'A new game in an occupied slot replaces that save.' : 'Saves also load from a backup copy if the main data is damaged.', { size: 8, color: UI_COLORS.dim });
    note.setDepth(DEPTH_UI.panelContent);
    layer.add(note);
    layer.add(new UiButton(scene, px + pw - 100, py + ph - 38, 82, 24, 'BACK', () => this.closeOverlay(), { variant: 'ghost', fontSize: 9, depth: DEPTH_UI.button }));
  }

  private buildSlotCard(layer: UiLayer, slot: SlotSummary, mode: SlotMode, x: number, y: number, w: number, h: number): void {
    const scene = this;
    const g = scene.add.graphics().setDepth(DEPTH_UI.panelContent - 1);
    const border = slot.corrupted ? 0xb4564c : slot.empty ? 0x4e4438 : 0x8a6c42;
    g.fillStyle(0x0c0a14, 0.85).fillRoundedRect(x, y, w, h, 5);
    g.fillStyle(0xffffff, 0.035).fillRoundedRect(x + 2, y + 2, w - 4, 16, 4);
    g.lineStyle(1, border, 0.9).strokeRoundedRect(x, y, w, h, 5);
    // slot medallion
    g.fillStyle(0x1c1626, 1).fillCircle(x + 28, y + h / 2, 18);
    g.lineStyle(2, slot.empty ? 0x6a5a44 : 0xd4a65c, 0.95).strokeCircle(x + 28, y + h / 2, 18);
    g.lineStyle(1, 0xffdfa0, 0.25).strokeCircle(x + 28, y + h / 2, 14);
    layer.add(g);

    const num = addText(scene, x + 28, y + h / 2 - 1, String(slot.slot), { size: 18, color: slot.empty ? '#8f8270' : '#ffe6ad', title: true, align: 'center' });
    num.setOrigin(0.5, 0.5).setDepth(DEPTH_UI.panelContent + 1);
    layer.add(num);

    const infoX = x + 58;
    const head = addText(scene, infoX, y + 7, `SLOT ${slot.slot}`, { size: 10, color: slot.empty ? UI_COLORS.dim : UI_COLORS.gold, bold: true });
    head.setDepth(DEPTH_UI.panelContent);
    layer.add(head);

    const btnX = x + w - 146;
    const btnY = y + h / 2 - 13;

    if (slot.empty && !slot.corrupted) {
      const l1 = addText(scene, infoX, y + 24, 'Empty chronicle', { size: 11, color: '#e9dcc0', bold: true });
      l1.setDepth(DEPTH_UI.panelContent);
      layer.add(l1);
      const l2 = addText(scene, infoX, y + 43, 'No knight has walked this road yet.', { size: 8, color: UI_COLORS.dim });
      l2.setDepth(DEPTH_UI.panelContent);
      layer.add(l2);
      layer.add(new UiButton(scene, btnX, btnY, 128, 26, mode === 'new' ? 'START HERE' : 'EMPTY', () => {
        if (mode === 'new') this.startNewGame(slot.slot);
      }, { variant: 'primary', fontSize: 9, depth: DEPTH_UI.button, enabled: mode === 'new' }));
      return;
    }

    if (slot.empty && slot.corrupted) {
      const l1 = addText(scene, infoX, y + 24, 'Damaged save data', { size: 11, color: UI_COLORS.bad, bold: true });
      l1.setDepth(DEPTH_UI.panelContent);
      layer.add(l1);
      const l2 = addText(scene, infoX, y + 42, 'This chronicle could not be read.', { size: 8, color: UI_COLORS.muted });
      l2.setDepth(DEPTH_UI.panelContent);
      layer.add(l2);
      layer.add(new UiButton(scene, btnX, btnY, 128, 26, mode === 'new' ? 'OVERWRITE' : 'UNREADABLE', () => {
        if (mode === 'new') this.askOverwrite(slot.slot);
      }, { variant: 'danger', fontSize: 9, depth: DEPTH_UI.button, enabled: mode === 'new' }));
      return;
    }

    const l1 = addText(scene, infoX, y + 23, `Level ${slot.level}  ·  ${slot.zoneName}  ·  Day ${slot.day}`, { size: 11, color: '#f1e3bf', bold: true });
    l1.setDepth(DEPTH_UI.panelContent);
    layer.add(l1);
    const l2 = addText(scene, infoX, y + 40, `${slot.gold} gold  ·  ${formatPlayTime(slot.playSeconds)} played`, { size: 9, color: UI_COLORS.muted });
    l2.setDepth(DEPTH_UI.panelContent);
    layer.add(l2);
    const l3 = addText(scene, infoX, y + 53, `Saved ${formatSavedAt(slot.updatedAt)}`, { size: 8, color: UI_COLORS.dim });
    l3.setDepth(DEPTH_UI.panelContent);
    layer.add(l3);

    if (mode === 'new') {
      layer.add(new UiButton(scene, btnX, btnY, 128, 26, 'OVERWRITE', () => this.askOverwrite(slot.slot), { variant: 'danger', fontSize: 9, depth: DEPTH_UI.button }));
    } else {
      layer.add(new UiButton(scene, btnX, btnY, 128, 26, 'LOAD', () => this.startLoadGame(slot.slot), { variant: 'primary', fontSize: 10, depth: DEPTH_UI.button }));
    }
  }

  private askOverwrite(slot: number): void {
    this.confirmSlot = slot;
    this.confirmError = '';
    this.rebuildSlots();
  }

  private buildOverwriteConfirm(layer: UiLayer, slot: number): void {
    const scene = this;
    const x = 170;
    const y = 104;
    const w = 300;
    const h = 150;

    const blocker = scene.add.rectangle(0, 0, 640, 360, 0x05040a, 0.72).setOrigin(0, 0).setDepth(CONFIRM_DEPTH.blocker).setInteractive();
    layer.add(blocker);
    const g = scene.add.graphics().setDepth(CONFIRM_DEPTH.panel);
    g.fillStyle(0x04030a, 0.55).fillRoundedRect(x + 2, y + 3, w, h, 6);
    g.fillStyle(0x18121f, 0.99).fillRoundedRect(x, y, w, h, 6);
    g.lineStyle(2, 0xb4564c, 0.95).strokeRoundedRect(x, y, w, h, 6);
    g.lineStyle(1, 0xd47a66, 0.45).strokeRoundedRect(x + 3, y + 3, w - 6, h - 6, 4);
    layer.add(g);

    const title = addText(scene, 320, y + 14, `OVERWRITE SLOT ${slot}?`, { size: 16, color: '#ffd0c2', title: true, stroke: '#1a0c10', strokeThickness: 3, align: 'center' });
    title.setOrigin(0.5, 0).setDepth(CONFIRM_DEPTH.content);
    layer.add(title);
    const body = addText(scene, 320, y + 46, 'This replaces the existing chronicle in this slot.\nThe old journey cannot be recovered.', { size: 9, color: '#e6d9c2', align: 'center', wrapWidth: 260, lineSpacing: 3 });
    body.setOrigin(0.5, 0).setDepth(CONFIRM_DEPTH.content);
    layer.add(body);

    if (this.confirmError) {
      const err = addText(scene, 320, y + 84, this.confirmError, { size: 8, color: UI_COLORS.bad, align: 'center', wrapWidth: 260 });
      err.setOrigin(0.5, 0).setDepth(CONFIRM_DEPTH.content);
      layer.add(err);
    }

    layer.add(new UiButton(scene, x + 22, y + h - 38, 118, 26, 'CANCEL', () => {
      this.confirmSlot = null;
      this.confirmError = '';
      this.rebuildSlots();
    }, { variant: 'ghost', fontSize: 9, depth: CONFIRM_DEPTH.button }));
    layer.add(new UiButton(scene, x + w - 140, y + h - 38, 118, 26, 'OVERWRITE', () => {
      if (!this.startNewGame(slot)) {
        this.confirmError = 'Could not write the save. Check that browser storage is available.';
        this.rebuildSlots();
      }
    }, { variant: 'danger', fontSize: 9, depth: CONFIRM_DEPTH.button }));
  }

  /* ------------------------------------------------------------- gameplay */
  private startNewGame(slot: number): boolean {
    // Explicit overwrite: clear the slot, write a fresh save, then enter the game.
    saveSystem.clearSlot(slot);
    saveSystem.setActiveSlot(slot);
    const fresh = WorldState.createNew(slot);
    const ok = saveSystem.save(slot, fresh.data);
    if (!ok) {
      saveSystem.clearSlot(slot);
      return false;
    }
    bus.emit('ui:blocking-changed', { blocking: false });
    this.scene.start('game', { slot });
    return true;
  }

  private startLoadGame(slot: number): void {
    const data = saveSystem.loadSlot(slot);
    if (!data) {
      this.confirmError = 'This save could not be loaded.';
      this.rebuildSlots();
      return;
    }
    saveSystem.setActiveSlot(slot);
    this.scene.start('game', { slot });
  }

  /* -------------------------------------------------------------- settings */
  private openSettings(): void {
    this.overlayLayer?.destroy();
    const layer = new UiLayer(this);
    this.overlayLayer = layer;
    this.overlay = 'settings';
    this.settingsButtons = {};
    this.lockBase(true);

    const scene = this;
    const px = 140;
    const py = 58;
    const pw = 360;
    const ph = 244;
    addBlocker(layer, 0, 0, 640, 360, 0.74);
    addPanelBackground(layer, px, py, pw, ph, { fill: 0x120f1b, fillAlpha: 0.985 });

    const title = addText(scene, 320, py + 12, 'SETTINGS', { size: 19, color: UI_COLORS.goldBright, title: true, stroke: '#120e18', strokeThickness: 4, align: 'center' });
    title.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent + 1);
    layer.add(title);
    const sub = addText(scene, 320, py + 36, 'Saved on this device and applied in every zone', { size: 8, color: UI_COLORS.muted, align: 'center' });
    sub.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent);
    layer.add(sub);

    const rows: Array<{ key: 'quality' | 'touch' | 'fps'; label: string; hint: string }> = [
      { key: 'quality', label: 'Graphics', hint: 'LOW: fewer particles & AI   MEDIUM: balanced   HIGH: full detail' },
      { key: 'touch', label: 'Touch controls', hint: 'AUTO shows joystick on touch devices, or force ON / OFF' },
      { key: 'fps', label: 'Show FPS', hint: 'Small frame-rate counter in the game HUD' },
    ];
    rows.forEach((row, i) => {
      const ry = py + 58 + i * 40;
      const lab = addText(scene, px + 22, ry, row.label, { size: 11, color: '#f1e3bf', bold: true });
      lab.setDepth(DEPTH_UI.panelContent);
      layer.add(lab);
      const hint = addText(scene, px + 22, ry + 14, row.hint, { size: 8, color: UI_COLORS.dim, wrapWidth: 264 });
      hint.setDepth(DEPTH_UI.panelContent);
      layer.add(hint);
      const btn = new UiButton(scene, px + pw - 104, ry - 1, 84, 24, '', () => {
        if (row.key === 'quality') settings.cycleQuality(1);
        else if (row.key === 'touch') settings.cycleTouch(1);
        else settings.update({ showFps: !settings.get().showFps });
        this.refreshSettingLabels();
      }, { variant: 'ghost', fontSize: 9, depth: DEPTH_UI.button });
      layer.add(btn);
      this.settingsButtons[row.key] = btn;
    });

    layer.add(new UiButton(scene, 320 - 52, py + ph - 38, 104, 24, 'BACK', () => this.closeOverlay(), { variant: 'secondary', fontSize: 9, depth: DEPTH_UI.button }));
    this.refreshSettingLabels();
  }

  private refreshSettingLabels(): void {
    const s = settings.get();
    this.settingsButtons.quality?.setLabel(s.quality);
    this.settingsButtons.touch?.setLabel(s.touchControls);
    this.settingsButtons.fps?.setLabel(s.showFps ? 'ON' : 'OFF');
  }

  /* --------------------------------------------------------------- credits */
  private openCredits(): void {
    this.overlayLayer?.destroy();
    const layer = new UiLayer(this);
    this.overlayLayer = layer;
    this.overlay = 'credits';
    this.lockBase(true);

    const scene = this;
    const px = 110;
    const py = 26;
    const pw = 420;
    const ph = 308;
    addBlocker(layer, 0, 0, 640, 360, 0.74);
    addPanelBackground(layer, px, py, pw, ph, { fill: 0x120f1b, fillAlpha: 0.985 });

    const title = addText(scene, 320, py + 12, 'CREDITS', { size: 19, color: UI_COLORS.goldBright, title: true, stroke: '#120e18', strokeThickness: 4, align: 'center' });
    title.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent + 1);
    layer.add(title);

    const text = [
      'THE WANDERING KNIGHT — Phase 1 · Version 0.1.0',
      'An offline medieval-fantasy action RPG about a free knight and an open road.',
      '',
      'DESIGN · CODE · PIXEL ART',
      'Created for this project with Phaser 3 and TypeScript. Every sprite sheet, terrain tile, prop, effect and the menu painting is original art generated by the project\'s own Python scripts in tools/.',
      '',
      'TYPEFACES',
      'Cinzel by Natanael Gama · Pixelify Sans by Stefie Justprince — SIL Open Font License 1.1, bundled offline.',
      '',
      'ENGINE & TOOLS',
      'Phaser 3 (MIT) · TypeScript · Vite · Python + Pillow (asset pipeline).',
      '',
      'No external art assets, no CDNs, no network calls at runtime.',
    ].join('\n');
    const body = addText(scene, px + 24, py + 44, text, { size: 9, color: '#d9cfb8', wrapWidth: pw - 48, lineSpacing: 3 });
    body.setDepth(DEPTH_UI.panelContent);
    layer.add(body);

    layer.add(new UiButton(scene, 320 - 52, py + ph - 36, 104, 24, 'BACK', () => this.closeOverlay(), { variant: 'secondary', fontSize: 9, depth: DEPTH_UI.button }));
  }
}

