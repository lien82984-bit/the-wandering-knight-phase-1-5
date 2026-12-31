import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import type { NpcInfo } from '../types';
import { formatPlayTime } from '../utils/math';
import { Hud } from '../ui/Hud';
import { NpcPanel } from '../ui/NpcPanel';
import {
  addBlocker, addPanelBackground, addText, DEPTH_UI, UI_COLORS, UiButton, UiLayer,
} from '../ui/UiKit';
import { TouchControls } from '../ui/TouchControls';
import { WorldMapPanel } from '../ui/WorldMapPanel';
import { bus } from './EventBus';
import { settings } from './SettingsStore';

type PanelKind = 'none' | 'map' | 'npc' | 'pause' | 'death';

/**
 * Creates and owns the in-game UI: HUD, touch controls, world map, NPC /
 * shop windows, pause menu and death overlay. It pauses gameplay by raising
 * the blocking flag and tells the GameScene through the event bus.
 */
export class UIManager {
  private scene: Phaser.Scene;
  private game: GameScene;
  private hud: Hud;
  private touch: TouchControls;

  private panel: PanelKind = 'none';
  private blocking = false;
  private touchDetected = false;

  private mapPanel: WorldMapPanel | null = null;
  private npcPanel: NpcPanel | null = null;
  private pauseLayer: UiLayer | null = null;
  private deathLayer: UiLayer | null = null;
  private pauseInfoText: Phaser.GameObjects.Text | null = null;
  private pauseValueButtons: Partial<Record<'quality' | 'touch' | 'fps', UiButton>> = {};

  private unsubs: Array<() => void> = [];
  private keyM: () => void;
  private keyEsc: () => void;
  private keyE: () => void;
  private onPointerDown: (pointer: Phaser.Input.Pointer) => void;

  constructor(scene: Phaser.Scene, game: GameScene) {
    this.scene = scene;
    this.game = game;

    this.hud = new Hud(scene, game, {
      onOpenMap: () => this.openMap(),
      onOpenPause: () => this.openPause(),
      onQuickSlot: (kind) => {
        if (!this.blocking) this.game.useQuickSlot(kind);
      },
    });
    this.touch = new TouchControls(scene, game.inputSystem);

    // ---- keyboard shortcuts for overlays
    this.keyM = () => this.toggleMap();
    this.keyEsc = () => this.onEscape();
    this.keyE = () => {
      if (this.panel === 'npc') this.closePanel();
    };
    const kb = scene.input.keyboard;
    kb?.on('keydown-M', this.keyM);
    kb?.on('keydown-ESC', this.keyEsc);
    kb?.on('keydown-E', this.keyE);
    kb?.addCapture([Phaser.Input.Keyboard.KeyCodes.ESC, Phaser.Input.Keyboard.KeyCodes.M]);

    // first real touch turns AUTO controls on
    this.onPointerDown = (pointer: Phaser.Input.Pointer) => {
      const wasTouch = (pointer as unknown as { wasTouch?: boolean }).wasTouch === true
        || (pointer.event as PointerEvent | undefined)?.pointerType === 'touch';
      if (wasTouch) {
        this.touchDetected = true;
        this.refreshTouchVisibility();
      }
    };
    scene.input.on('pointerdown', this.onPointerDown);

    // ---- events from the game systems
    this.unsubs.push(bus.on('ui:prompt', ({ label }) => {
      this.hud.setPrompt(label);
      this.touch.setInteractAvailable(!!label && !this.blocking);
    }));
    this.unsubs.push(bus.on('ui:toast', ({ text, tone }) => {
      this.hud.addToast(text, tone ?? 'info');
    }));
    this.unsubs.push(bus.on('zone:entered', ({ name, subtitle }) => {
      this.hud.showBanner(name, subtitle);
    }));
    this.unsubs.push(bus.on('ui:npc', (info) => {
      if (info) this.openNpc(info);
      else if (this.panel === 'npc') this.closePanel();
    }));
    this.unsubs.push(bus.on('ui:player-died', () => this.openDeath()));
    this.unsubs.push(bus.on('ui:damage-flash', () => this.hud.flashDamage()));
    this.unsubs.push(bus.on('ui:open-map', () => this.toggleMap()));
    this.unsubs.push(bus.on('settings:changed', (s) => {
      this.scene.registry.set('showFps', s.showFps);
      this.refreshTouchVisibility();
      this.refreshPauseValues();
    }));

    this.scene.registry.set('showFps', settings.get().showFps);
    this.refreshTouchVisibility();
  }

  /* ------------------------------------------------------------ blocking */
  isBlocking(): boolean {
    return this.blocking;
  }

  get currentPanel(): PanelKind {
    return this.panel;
  }

  private setBlocking(blocking: boolean): void {
    if (this.blocking === blocking) return;
    this.blocking = blocking;
    this.hud.setVisible(!blocking);
    if (blocking) {
      this.touch.reset();
      this.touch.setVisible(false);
    }
    this.game.inputSystem.releaseAllVirtual();
    this.game.inputSystem.clearPressed();
    bus.emit('ui:blocking-changed', { blocking });
    if (!blocking) {
      this.refreshTouchVisibility();
      this.touch.setInteractAvailable(this.hud.hasPrompt);
    }
  }

  private refreshTouchVisibility(): void {
    const s = settings.get();
    const shouldShow = settings.shouldShowTouchControls() || (s.touchControls === 'AUTO' && this.touchDetected);
    this.hud.setTouchMode(shouldShow);
    this.touch.setVisible(shouldShow && !this.blocking);
  }

  /* ------------------------------------------------------------- map panel */
  toggleMap(): void {
    if (this.panel === 'map') {
      this.closePanel();
      return;
    }
    if (this.panel === 'none') this.openMap();
  }

  openMap(): void {
    if (this.panel !== 'none') return;
    this.panel = 'map';
    this.setBlocking(true);
    this.mapPanel = new WorldMapPanel(this.scene, this.game, () => this.closePanel());
  }

  /* ------------------------------------------------------------- npc panel */
  openNpc(info: NpcInfo): void {
    if (this.panel === 'death') return;
    if (this.npcPanel) {
      this.npcPanel.destroy();
      this.npcPanel = null;
    }
    this.panel = 'npc';
    this.setBlocking(true);
    this.npcPanel = new NpcPanel(this.scene, this.game, info, () => this.closePanel());
  }

  /* ----------------------------------------------------------- pause panel */
  openPause(): void {
    if (this.panel !== 'none') return;
    this.panel = 'pause';
    this.setBlocking(true);
    this.buildPause();
  }

  private buildPause(): void {
    const scene = this.scene;
    const layer = new UiLayer(scene);
    this.pauseLayer = layer;
    this.pauseValueButtons = {};

    addBlocker(layer, 0, 0, 640, 360, 0.62);
    const x = 170;
    const y = 34;
    const w = 300;
    addPanelBackground(layer, x, y, w, 292, { fill: 0x14111d, fillAlpha: 0.985 });

    const title = addText(scene, 320, y + 12, 'PAUSED', { size: 19, color: UI_COLORS.goldBright, title: true, stroke: '#120e18', strokeThickness: 4, align: 'center' });
    title.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent + 1);
    layer.add(title);
    this.pauseInfoText = addText(scene, 320, y + 37, this.pauseInfoLine(), { size: 8, color: UI_COLORS.muted, align: 'center' });
    this.pauseInfoText.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent);
    layer.add(this.pauseInfoText);

    layer.add(new UiButton(scene, x + 40, y + 56, w - 80, 27, 'RESUME', () => this.closePanel(), { variant: 'primary', fontSize: 11, depth: DEPTH_UI.button }));
    layer.add(new UiButton(scene, x + 40, y + 89, w - 80, 24, 'SAVE GAME', () => {
      this.game.manualSave();
      if (this.pauseInfoText) this.pauseInfoText.setText(this.pauseInfoLine());
    }, { variant: 'secondary', fontSize: 10, depth: DEPTH_UI.button }));

    const sep = scene.add.graphics().setDepth(DEPTH_UI.panelContent);
    sep.lineStyle(1, 0xc79a52, 0.3).lineBetween(x + 22, y + 123, x + w - 22, y + 123);
    sep.fillStyle(0xe0b060, 0.7).fillCircle(320, y + 123, 2);
    layer.add(sep);

    const rows: Array<{ label: string; key: 'quality' | 'touch' | 'fps'; hint: string }> = [
      { label: 'Graphics', key: 'quality', hint: 'Detail, particles and AI budget' },
      { label: 'Touch controls', key: 'touch', hint: 'AUTO, always ON, or OFF' },
      { label: 'Show FPS', key: 'fps', hint: 'Frame rate counter' },
    ];
    rows.forEach((row, i) => {
      const ry = y + 132 + i * 34;
      const lab = addText(scene, x + 24, ry + 1, row.label, { size: 10, color: '#f1e3bf', bold: true });
      lab.setDepth(DEPTH_UI.panelContent);
      layer.add(lab);
      const hint = addText(scene, x + 24, ry + 13, row.hint, { size: 8, color: UI_COLORS.dim });
      hint.setDepth(DEPTH_UI.panelContent);
      layer.add(hint);
      const btn = new UiButton(scene, x + w - 104, ry, 82, 22, '', () => this.cycleSetting(row.key), { variant: 'ghost', fontSize: 9, depth: DEPTH_UI.button });
      layer.add(btn);
      this.pauseValueButtons[row.key] = btn;
    });

    const sep2 = scene.add.graphics().setDepth(DEPTH_UI.panelContent);
    sep2.lineStyle(1, 0xc79a52, 0.3).lineBetween(x + 22, y + 238, x + w - 22, y + 238);
    layer.add(sep2);

    layer.add(new UiButton(scene, x + 40, y + 247, w - 80, 25, 'RETURN TO MAIN MENU', () => {
      this.closePanel();
      this.game.returnToMenu();
    }, { variant: 'danger', fontSize: 9, depth: DEPTH_UI.button }));

    this.refreshPauseValues();
  }

  private pauseInfoLine(): string {
    const w = this.game.worldState.world;
    const zone = this.game.zoneManager.zone.name;
    return `Slot ${this.game.worldState.slot}  ·  ${zone}  ·  Day ${w.day}  ·  ${formatPlayTime(w.playSeconds)}`;
  }

  private cycleSetting(key: 'quality' | 'touch' | 'fps'): void {
    if (key === 'quality') settings.cycleQuality(1);
    else if (key === 'touch') settings.cycleTouch(1);
    else settings.update({ showFps: !settings.get().showFps });
    this.refreshPauseValues();
  }

  private refreshPauseValues(): void {
    if (this.panel !== 'pause' || !this.pauseValueButtons.quality) return;
    const s = settings.get();
    this.pauseValueButtons.quality?.setLabel(`${s.quality}`);
    this.pauseValueButtons.touch?.setLabel(`${s.touchControls}`);
    this.pauseValueButtons.fps?.setLabel(s.showFps ? 'ON' : 'OFF');
    if (this.pauseInfoText) this.pauseInfoText.setText(this.pauseInfoLine());
  }

  /* ----------------------------------------------------------- death panel */
  openDeath(): void {
    if (this.panel === 'death') return;
    // clear any other overlay first
    if (this.npcPanel) { this.npcPanel.destroy(); this.npcPanel = null; }
    if (this.mapPanel) { this.mapPanel.destroy(); this.mapPanel = null; }
    if (this.pauseLayer) { this.pauseLayer.destroy(); this.pauseLayer = null; }
    this.panel = 'death';
    this.setBlocking(true);

    const scene = this.scene;
    const layer = new UiLayer(scene);
    this.deathLayer = layer;
    const x = 140;
    const y = 72;
    const w = 360;
    const h = 216;
    addBlocker(layer, 0, 0, 640, 360, 0.7);
    addPanelBackground(layer, x, y, w, h, { fill: 0x17121c, fillAlpha: 0.985, border: 0xb4564c, borderDark: 0x5c2a2a });

    const title = addText(scene, 320, y + 18, 'YOU HAVE FALLEN', { size: 22, color: '#ffb4a2', title: true, stroke: '#1a0c10', strokeThickness: 4, align: 'center' });
    title.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent + 1);
    layer.add(title);

    const rune = scene.add.graphics().setDepth(DEPTH_UI.panelContent);
    rune.lineStyle(1, 0xc79a52, 0.8).lineBetween(250, y + 54, 306, y + 54);
    rune.lineBetween(334, y + 54, 390, y + 54);
    rune.fillStyle(0xf2cc7c, 0.95).fillTriangle(320, y + 48, 326, y + 54, 320, y + 60).fillTriangle(320, y + 48, 314, y + 54, 320, y + 60);
    rune.fillStyle(0x201626, 1).fillCircle(320, y + 54, 2);
    layer.add(rune);

    const body = addText(scene, 320, y + 70, 'The road is not over yet.\nRise again in Greenfield. Your gear, gold, quests and map remain yours.', { size: 10, color: '#eadfc8', align: 'center', wrapWidth: 300, lineSpacing: 3 });
    body.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent);
    layer.add(body);

    layer.add(new UiButton(scene, x + 50, y + 122, w - 100, 30, 'RISE AGAIN IN GREENFIELD', () => {
      this.closePanel();
      this.game.respawnPlayer();
    }, { variant: 'primary', fontSize: 11, depth: DEPTH_UI.button }));

    layer.add(new UiButton(scene, x + 50, y + 160, w - 100, 26, 'RETURN TO MAIN MENU', () => {
      this.closePanel();
      this.game.returnToMenu();
    }, { variant: 'secondary', fontSize: 9, depth: DEPTH_UI.button }));

    const hint = addText(scene, 320, y + h - 18, 'There is no penalty to gold or equipment.', { size: 8, color: UI_COLORS.dim, align: 'center' });
    hint.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent);
    layer.add(hint);
  }

  /* ---------------------------------------------------------------- closing */
  closePanel(): void {
    if (this.panel === 'none') return;
    if (this.mapPanel) {
      this.mapPanel.destroy();
      this.mapPanel = null;
    }
    if (this.npcPanel) {
      this.npcPanel.destroy();
      this.npcPanel = null;
    }
    if (this.pauseLayer) {
      this.pauseLayer.destroy();
      this.pauseLayer = null;
      this.pauseValueButtons = {};
      this.pauseInfoText = null;
    }
    if (this.deathLayer) {
      this.deathLayer.destroy();
      this.deathLayer = null;
    }
    this.panel = 'none';
    this.setBlocking(false);
  }

  private onEscape(): void {
    if (this.panel === 'none') {
      this.openPause();
      return;
    }
    if (this.panel === 'pause' || this.panel === 'map' || this.panel === 'npc') this.closePanel();
  }

  /* ---------------------------------------------------------------- update */
  update(time: number, delta: number): void {
    this.hud.update(time, delta);
    if (this.panel === 'map' && this.mapPanel) this.mapPanel.update(time);
  }

  destroy(): void {
    for (const off of this.unsubs) off();
    this.unsubs = [];
    const kb = this.scene.input.keyboard;
    kb?.off('keydown-M', this.keyM);
    kb?.off('keydown-ESC', this.keyEsc);
    kb?.off('keydown-E', this.keyE);
    this.scene.input.off('pointerdown', this.onPointerDown);
    this.mapPanel?.destroy();
    this.npcPanel?.destroy();
    this.pauseLayer?.destroy();
    this.deathLayer?.destroy();
    this.touch.destroy();
    this.hud.destroy();
  }
}
