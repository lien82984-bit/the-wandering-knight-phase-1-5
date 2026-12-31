import Phaser from 'phaser';
import type { GameAction, InputSystem } from '../systems/InputSystem';
import { addText, DEPTH_UI } from './UiKit';

interface TouchButtonSpec {
  action: GameAction;
  x: number;
  y: number;
  r: number;
  iconFrame: number;
  iconScale: number;
  label: string;
  labelY: number;
}

const JOY_X = 64;
const JOY_Y = 294;
const JOY_RADIUS = 40;
const JOY_MAX = 36;

const BUTTONS: TouchButtonSpec[] = [
  { action: 'attack', x: 584, y: 300, r: 29, iconFrame: 0, iconScale: 1.05, label: 'ATTACK', labelY: 264 },
  { action: 'block', x: 579, y: 232, r: 22, iconFrame: 1, iconScale: 0.82, label: 'BLOCK', labelY: 205 },
  { action: 'skill', x: 523, y: 259, r: 22, iconFrame: 3, iconScale: 0.82, label: 'SKILL', labelY: 230 },
  { action: 'dodge', x: 518, y: 316, r: 23, iconFrame: 2, iconScale: 0.82, label: 'DODGE', labelY: 286 },
  { action: 'interact', x: 470, y: 280, r: 18, iconFrame: 11, iconScale: 0.72, label: 'USE', labelY: 255 },
];

interface ButtonRuntime {
  spec: TouchButtonSpec;
  container: Phaser.GameObjects.Container;
  zone: Phaser.GameObjects.Zone;
  baseScale: number;
}

/**
 * Android/touch overlay: an 8-way analog joystick on the left, large action
 * buttons on the right, with true multi-touch tracking by pointer id.
 */
export class TouchControls {
  private scene: Phaser.Scene;
  private input: InputSystem;
  private root: Phaser.GameObjects.Container;
  private joyKnob: Phaser.GameObjects.Container;
  private joyZone: Phaser.GameObjects.Zone;
  private buttons: ButtonRuntime[] = [];
  private zones: Phaser.GameObjects.Zone[] = [];
  private joyPointerId: number | null = null;
  private pointerActions = new Map<number, ButtonRuntime>();
  private visible = false;
  private interactAvailable = false;
  private onScenePointerMove: (pointer: Phaser.Input.Pointer) => void;
  private onScenePointerUp: (pointer: Phaser.Input.Pointer) => void;
  private onGameOut: () => void;

  constructor(scene: Phaser.Scene, input: InputSystem) {
    this.scene = scene;
    this.input = input;
    this.root = scene.add.container(0, 0).setDepth(DEPTH_UI.touch);

    // ---- joystick visuals
    const baseOuter = scene.add.circle(JOY_X, JOY_Y, JOY_RADIUS + 4, 0x0e0c18, 0.42);
    baseOuter.setStrokeStyle(2, 0xd4a65c, 0.7);
    const baseInner = scene.add.circle(JOY_X, JOY_Y, JOY_RADIUS - 8, 0x1a1528, 0.35);
    baseInner.setStrokeStyle(1, 0xd4a65c, 0.28);
    this.root.add([baseOuter, baseInner]);
    // subtle direction ticks
    const ticks = scene.add.graphics();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ticks.lineStyle(1, 0xf0c56a, i % 2 === 0 ? 0.55 : 0.28);
      ticks.lineBetween(
        JOY_X + Math.cos(a) * (JOY_RADIUS - 7), JOY_Y + Math.sin(a) * (JOY_RADIUS - 7),
        JOY_X + Math.cos(a) * (JOY_RADIUS - 1), JOY_Y + Math.sin(a) * (JOY_RADIUS - 1),
      );
    }
    this.root.add(ticks);
    this.joyKnob = scene.add.container(JOY_X, JOY_Y, [
      scene.add.circle(1, 2, 18, 0x05040a, 0.45),
      scene.add.circle(0, 0, 18, 0xc79a52, 0.94).setStrokeStyle(2, 0x4a3220, 0.95),
      scene.add.circle(-5, -6, 4, 0xfff0c0, 0.55),
      scene.add.circle(0, 0, 5, 0x4a3220, 0.5),
    ]);
    this.root.add(this.joyKnob);

    // ---- joystick hit zone (larger than the base so fingers do not slip off)
    this.joyZone = scene.add.zone(JOY_X, JOY_Y, 142, 142).setDepth(DEPTH_UI.touch + 1);
    this.joyZone.setInteractive({ useHandCursor: false });
    this.zones.push(this.joyZone);
    this.joyZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.visible || this.joyPointerId !== null) return;
      this.joyPointerId = pointer.id;
      this.updateJoystick(pointer.x, pointer.y);
    });

    // ---- action buttons
    for (const spec of BUTTONS) {
      const container = scene.add.container(spec.x, spec.y).setDepth(DEPTH_UI.touch);
      const circle = scene.add.circle(0, 0, spec.r, spec.action === 'attack' ? 0x3a1e24 : 0x1a1528, 0.66);
      circle.setStrokeStyle(2, spec.action === 'attack' ? 0xe0b060 : 0xc79a52, 0.92);
      const inner = scene.add.circle(0, -1, spec.r - 4, 0xffffff, 0.05);
      inner.setStrokeStyle(1, 0xffffff, 0.1);
      const icon = scene.add.image(0, 0, 'icons', spec.iconFrame);
      icon.setDisplaySize(24 * spec.iconScale, 24 * spec.iconScale);
      container.add([circle, inner, icon]);
      const label = addText(scene, spec.x, spec.labelY, spec.label, { size: 7, color: '#f0c56a', bold: true });
      label.setOrigin(0.5, 0.5).setAlpha(0.82).setDepth(DEPTH_UI.touch + 1).setStroke('#100d18', 3);
      this.root.add(container);
      label.setDepth(DEPTH_UI.touch + 1);
      // labels are created at scene level; move them into the root so hiding works
      this.root.add(label);
      label.setPosition(spec.x, spec.labelY);

      const zone = scene.add.zone(spec.x, spec.y, spec.r * 2, spec.r * 2).setDepth(DEPTH_UI.touch + 1);
      zone.setInteractive({ useHandCursor: false });
      this.zones.push(zone);
      const runtime: ButtonRuntime = { spec, container, zone, baseScale: 1 };
      this.buttons.push(runtime);
      zone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (!this.visible) return;
        if (pointer.id === this.joyPointerId) return;
        if (this.pointerActions.has(pointer.id)) return;
        this.pointerActions.set(pointer.id, runtime);
        this.input.pressVirtual(spec.action);
        container.setScale(0.9);
      });
    }

    // ---- global pointer handlers (multi-touch release / joystick drag)
    this.onScenePointerMove = (pointer: Phaser.Input.Pointer) => {
      if (this.joyPointerId === pointer.id && this.visible) this.updateJoystick(pointer.x, pointer.y);
    };
    this.onScenePointerUp = (pointer: Phaser.Input.Pointer) => {
      if (this.joyPointerId === pointer.id) this.releaseJoystick();
      const btn = this.pointerActions.get(pointer.id);
      if (btn) {
        this.input.releaseVirtual(btn.spec.action);
        btn.container.setScale(1);
        this.pointerActions.delete(pointer.id);
      }
    };
    this.onGameOut = () => {
      this.releaseJoystick();
      for (const [id, btn] of this.pointerActions) {
        this.input.releaseVirtual(btn.spec.action);
        btn.container.setScale(1);
        this.pointerActions.delete(id);
      }
    };
    scene.input.on('pointermove', this.onScenePointerMove);
    scene.input.on('pointerup', this.onScenePointerUp);
    scene.input.on('gameout', this.onGameOut);

    this.root.setVisible(false);
    this.updateInteractVisual();
  }

  private updateJoystick(px: number, py: number): void {
    const dx = px - JOY_X;
    const dy = py - JOY_Y;
    const len = Math.hypot(dx, dy);
    const nx = len > 0 ? dx / len : 0;
    const ny = len > 0 ? dy / len : 0;
    const clamped = Math.min(len, JOY_MAX);
    this.joyKnob.setPosition(JOY_X + nx * clamped, JOY_Y + ny * clamped);
    this.input.setJoystick(nx * (clamped / JOY_MAX), ny * (clamped / JOY_MAX), true);
  }

  private releaseJoystick(): void {
    this.joyPointerId = null;
    this.joyKnob.setPosition(JOY_X, JOY_Y);
    this.input.setJoystick(0, 0, false);
  }

  private updateInteractVisual(): void {
    const btn = this.buttons.find((b) => b.spec.action === 'interact');
    if (!btn) return;
    btn.container.setAlpha(this.interactAvailable ? 1 : 0.42);
  }

  setInteractAvailable(available: boolean): void {
    if (this.interactAvailable === available) return;
    this.interactAvailable = available;
    this.updateInteractVisual();
  }

  setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    this.root.setVisible(visible);
    for (const b of this.buttons) b.container.setVisible(visible);
    for (const z of this.zones) {
      z.setVisible(visible);
      if (visible) z.setInteractive({ useHandCursor: false });
      else z.disableInteractive();
    }
    if (!visible) this.reset();
  }

  reset(): void {
    this.releaseJoystick();
    for (const [id, btn] of this.pointerActions) {
      this.input.releaseVirtual(btn.spec.action);
      btn.container.setScale(1);
      this.pointerActions.delete(id);
    }
  }

  get isVisible(): boolean {
    return this.visible;
  }

  destroy(): void {
    this.reset();
    this.scene.input.off('pointermove', this.onScenePointerMove);
    this.scene.input.off('pointerup', this.onScenePointerUp);
    this.scene.input.off('gameout', this.onGameOut);
    for (const z of this.zones) z.destroy();
    this.root.destroy(true);
    for (const b of this.buttons) b.container.destroy(true);
  }
}

