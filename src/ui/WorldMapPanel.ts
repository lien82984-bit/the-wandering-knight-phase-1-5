import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { WORLD_MAP_LINKS, ZONE_ORDER, ZONES } from '../data/zones';
import type { ZoneDef } from '../types';
import { addBlocker, addPanelBackground, addText, DEPTH_UI, UI_COLORS, UiButton, UiLayer } from './UiKit';

interface NodeRect {
  def: ZoneDef;
  x: number;
  y: number;
  w: number;
  h: number;
  visited: boolean;
}

const ENV_FILL: Record<string, number> = { meadow: 0x233c2c, forest: 0x1a3028, cavern: 0x1d2138 };
const ENV_TAG: Record<string, string> = { meadow: 'Meadow Village', forest: 'Old Forest', cavern: 'Deep Caverns' };

/** Full-screen world map overlay. Future zones appear automatically from ZONES. */
export class WorldMapPanel {
  private scene: Phaser.Scene;
  private game: GameScene;
  private layer: UiLayer;
  private markerG: Phaser.GameObjects.Graphics;
  private youText: Phaser.GameObjects.Text;
  private nodes: NodeRect[] = [];
  private onClose: () => void;
  private closed = false;

  constructor(scene: Phaser.Scene, game: GameScene, onClose: () => void) {
    this.scene = scene;
    this.game = game;
    this.onClose = onClose;
    this.layer = new UiLayer(scene);

    addBlocker(this.layer, 0, 0, 640, 360, 0.78);
    addPanelBackground(this.layer, 18, 12, 604, 336, { fill: 0x120f1b, fillAlpha: 0.98 });

    const title = addText(scene, 320, 22, 'WORLD MAP', { size: 19, color: UI_COLORS.goldBright, title: true, stroke: '#120e18', strokeThickness: 4, align: 'center' });
    title.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent);
    this.layer.add(title);
    const sub = addText(scene, 38, 30, 'The roads of the wandering knight', { size: 9, color: UI_COLORS.muted });
    sub.setDepth(DEPTH_UI.panelContent);
    this.layer.add(sub);

    const closeBtn = new UiButton(scene, 574, 20, 38, 20, 'CLOSE', () => this.closeRequest(), { variant: 'ghost', fontSize: 8, depth: DEPTH_UI.button });
    this.layer.add(closeBtn);

    // map canvas
    const mapG = scene.add.graphics().setDepth(DEPTH_UI.panel);
    mapG.fillStyle(0x0a0d18, 0.92).fillRoundedRect(34, 50, 572, 240, 4);
    mapG.lineStyle(2, 0x5a4630, 0.95).strokeRoundedRect(34, 50, 572, 240, 4);
    mapG.lineStyle(1, 0xc79a52, 0.22).strokeRoundedRect(37, 53, 566, 234, 3);
    // faint grid and decorative compass lines
    for (let x = 58; x < 600; x += 36) mapG.lineStyle(1, 0x9fb6da, 0.045).lineBetween(x, 54, x, 286);
    for (let y = 70; y < 288; y += 36) mapG.lineStyle(1, 0x9fb6da, 0.045).lineBetween(36, y, 602, y);
    this.drawCompass(mapG, 574, 74);
    this.layer.add(mapG);

    // work out node rectangles (map fields in data are panel-relative design coordinates)
    for (const id of ZONE_ORDER) {
      const def = ZONES[id];
      if (!def) continue;
      this.nodes.push({
        def,
        x: def.mapX + 20,
        y: def.mapY - 36,
        w: def.mapW,
        h: def.mapH,
        visited: game.worldState.world.visitedZones.includes(id),
      });
    }

    // roads
    const roadsG = scene.add.graphics().setDepth(DEPTH_UI.panelContent - 1);
    for (const link of WORLD_MAP_LINKS) {
      const a = this.nodes.find((n) => n.def.id === link.from);
      const b = this.nodes.find((n) => n.def.id === link.to);
      if (!a || !b) continue;
      const ax = a.x + a.w / 2;
      const ay = a.y + a.h / 2;
      const bx = b.x + b.w / 2;
      const by = b.y + b.h / 2;
      const open = a.visited && b.visited;
      if (open) {
        roadsG.lineStyle(7, 0x0a0812, 0.8).lineBetween(ax, ay, bx, by);
        roadsG.lineStyle(3, 0xd8b06a, 0.95).lineBetween(ax, ay, bx, by);
        roadsG.lineStyle(1, 0xffe9b8, 0.7).lineBetween(ax, ay, bx, by);
      } else {
        this.dashedLine(roadsG, ax, ay, bx, by, 0x9a8a70, 0.7);
      }
    }
    this.layer.add(roadsG);

    // zone nodes
    const nodeG = scene.add.graphics().setDepth(DEPTH_UI.panelContent);
    this.layer.add(nodeG);
    for (const node of this.nodes) this.drawNode(nodeG, node);
    this.drawNodeLabels();

    // player marker (redrawn every frame)
    this.markerG = scene.add.graphics().setDepth(DEPTH_UI.top);
    this.layer.add(this.markerG);
    this.youText = addText(scene, 0, 0, 'YOU', { size: 8, color: '#fff2c0', bold: true, stroke: '#140f18', strokeThickness: 3 });
    this.youText.setOrigin(0.5, 1).setDepth(DEPTH_UI.top + 1).setVisible(false);
    this.layer.add(this.youText);

    // footer info
    const cur = ZONES[game.zoneManager.currentZoneId];
    const explored = this.nodes.filter((n) => n.visited).length;
    const totalLm = this.nodes.reduce((sum, n) => sum + n.def.landmarks.length, 0);
    const foundLm = game.worldState.world.discoveredLandmarks.length;
    const footTitle = addText(scene, 40, 300, `${cur?.name ?? ''} — ${cur?.subtitle ?? ''}`, { size: 12, color: UI_COLORS.goldBright, bold: true });
    footTitle.setDepth(DEPTH_UI.panelContent);
    this.layer.add(footTitle);
    const stats = addText(scene, 40, 319, `Zones explored: ${explored} / ${this.nodes.length}     Landmarks found: ${foundLm} / ${totalLm}`, { size: 9, color: UI_COLORS.muted });
    stats.setDepth(DEPTH_UI.panelContent);
    this.layer.add(stats);
    const hint = addText(scene, 596, 322, 'Press M or Esc to close', { size: 9, color: UI_COLORS.dim, align: 'right' });
    hint.setOrigin(1, 0).setDepth(DEPTH_UI.panelContent);
    this.layer.add(hint);
  }

  private drawCompass(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    g.lineStyle(1, 0xc79a52, 0.35).strokeCircle(x, y, 16);
    g.lineStyle(1, 0xc79a52, 0.45).lineBetween(x, y - 20, x, y + 20);
    g.lineBetween(x - 20, y, x + 20, y);
    g.fillStyle(0xe8c070, 0.8).fillTriangle(x, y - 19, x - 3, y - 4, x + 3, y - 4);
    g.fillStyle(0x9fb6da, 0.5).fillTriangle(x, y + 19, x - 3, y + 4, x + 3, y + 4);
  }

  private dashedLine(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, color: number, alpha: number): void {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.ceil(len / 10);
    g.lineStyle(2, color, alpha);
    for (let i = 0; i < steps; i += 2) {
      const t0 = i / steps;
      const t1 = Math.min(1, (i + 1) / steps);
      g.lineBetween(x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0, x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1);
    }
  }

  private drawNode(g: Phaser.GameObjects.Graphics, node: NodeRect): void {
    const { x, y, w, h, visited, def } = node;
    g.fillStyle(0x04030a, 0.55).fillRoundedRect(x + 2, y + 3, w, h, 8);
    if (!visited) {
      g.fillStyle(0x141520, 0.96).fillRoundedRect(x, y, w, h, 8);
      g.lineStyle(2, 0x655b6e, 0.85).strokeRoundedRect(x, y, w, h, 8);
      g.lineStyle(1, 0x8a7f92, 0.25).strokeRoundedRect(x + 4, y + 4, w - 8, h - 8, 5);
      // fog hatching
      g.lineStyle(1, 0x3a3448, 0.45);
      for (let i = 8; i < w + h - 12; i += 14) {
        const x0 = x + Math.max(4, i - h + 6);
        const y0 = y + Math.min(h - 4, i);
        const x1 = x + Math.min(w - 4, i + 4);
        const y1 = y + Math.min(h - 4, i + 4 - Math.max(0, i + 4 - w + 4));
        if (x0 < x1 && y0 < y1) g.lineBetween(x0, Math.min(y + h - 4, y0), x1, y1);
      }
      return;
    }
    const fill = ENV_FILL[def.environment] ?? 0x223030;
    g.fillStyle(fill, 1).fillRoundedRect(x, y, w, h, 8);
    // terrain decorations
    if (def.environment === 'meadow') {
      g.fillStyle(0x335a3a, 0.8);
      g.fillEllipse(x + w * 0.28, y + h * 0.62, 46, 22);
      g.fillEllipse(x + w * 0.72, y + h * 0.7, 38, 18);
      g.fillStyle(0x2f6a94, 0.95).fillEllipse(x + w * 0.74, y + h * 0.42, 26, 14);
      g.fillStyle(0x9a7a55, 0.8).fillRect(x + w * 0.45, y + h * 0.5, w * 0.3, 3);
    } else if (def.environment === 'forest') {
      g.fillStyle(0x234636, 0.9);
      for (const [fx, fy] of [[0.2, 0.58], [0.36, 0.72], [0.55, 0.55], [0.7, 0.75], [0.85, 0.48], [0.5, 0.84]]) {
        g.fillEllipse(x + w * fx, y + h * fy, 18, 10);
      }
      g.fillStyle(0x4c6f5e, 0.55).fillRect(x + w * 0.24, y + h * 0.78, w * 0.58, 2);
    } else {
      g.fillStyle(0x2a2e4c, 0.9);
      g.fillEllipse(x + w * 0.34, y + h * 0.64, 34, 18);
      g.fillEllipse(x + w * 0.66, y + h * 0.56, 28, 14);
      g.fillStyle(0x7fdcff, 0.85);
      for (const [fx, fy] of [[0.24, 0.5], [0.5, 0.76], [0.78, 0.6], [0.62, 0.46], [0.4, 0.8]]) {
        g.fillRect(x + w * fx, y + h * fy, 2, 4);
        g.fillRect(x + w * fx + 1, y + h * fy - 2, 1, 8);
      }
    }
    // inner ornament and gold frame
    g.lineStyle(2, 0xe0b060, 0.95).strokeRoundedRect(x, y, w, h, 8);
    g.lineStyle(1, 0xffe9b8, 0.25).strokeRoundedRect(x + 3, y + 3, w - 6, h - 6, 6);
    g.fillStyle(0xffe09a, 1).fillRect(x - 2, y + h / 2 - 2, 5, 5);
    g.fillRect(x + w - 3, y + h / 2 - 2, 5, 5);
  }

  private drawNodeLabels(): void {
    const scene = this.scene;
    const visitedZones = this.game.worldState.world.visitedZones;
    const found = this.game.worldState.world.discoveredLandmarks;
    for (const node of this.nodes) {
      const { x, y, w, h, visited, def } = node;
      if (!visited) {
        const question = addText(scene, x + w / 2, y + h / 2 - 8, '?', { size: 26, color: '#8a7f9a', title: true, align: 'center' });
        question.setOrigin(0.5, 0.5).setDepth(DEPTH_UI.panelContent + 1);
        this.layer.add(question);
        const known = WORLD_MAP_LINKS.some((l) => (l.from === def.id && visitedZones.includes(l.to)) || (l.to === def.id && visitedZones.includes(l.from)));
        const label = addText(scene, x + w / 2, y + h - 20, known ? 'Unexplored Land' : 'Mysterious Land', { size: 8, color: '#a79cb4', align: 'center' });
        label.setOrigin(0.5, 0).setDepth(DEPTH_UI.panelContent + 1);
        this.layer.add(label);
        continue;
      }
      const narrow = w < 140;
      const name = addText(scene, x + 9, y + 6, def.name.toUpperCase(), { size: narrow ? 10 : 12, color: '#ffe6ad', bold: true, stroke: '#0d1018', strokeThickness: 3 });
      name.setDepth(DEPTH_UI.panelContent + 1);
      this.layer.add(name);
      const tag = addText(scene, 0, 0, ENV_TAG[def.environment] ?? '', { size: 7, color: '#cbbd9c', stroke: '#0d1018', strokeThickness: 2 });
      if (narrow) tag.setOrigin(0, 0).setPosition(x + 9, y + 19);
      else tag.setOrigin(1, 0).setPosition(x + w - 8, y + 8);
      tag.setDepth(DEPTH_UI.panelContent + 1);
      this.layer.add(tag);

      for (const lm of def.landmarks) {
        if (!found.includes(lm.id)) continue;
        const lx = x + 12 + (lm.x / def.width) * (w - 24);
        const ly = y + 30 + (lm.y / def.height) * (h - 42);
        const g = scene.add.graphics().setDepth(DEPTH_UI.panelContent + 1);
        g.fillStyle(0x0a0812, 0.85).fillCircle(lx, ly, 4.2);
        g.fillStyle(0xffe08a, 1).fillTriangle(lx, ly - 3.5, lx + 3.5, ly, lx, ly + 3.5);
        g.fillTriangle(lx, ly - 3.5, lx - 3.5, ly, lx, ly + 3.5);
        this.layer.add(g);
        const label = addText(scene, lx + 5, ly - 4, lm.name, { size: 7, color: '#f1e3bf', stroke: '#0d1018', strokeThickness: 2 });
        // keep labels inside the node
        if (lx + 5 + label.width > x + w - 4) label.setOrigin(1, 0).setPosition(lx - 5, ly - 4);
        label.setDepth(DEPTH_UI.panelContent + 1);
        this.layer.add(label);
      }
    }
  }

  update(time: number): void {
    if (this.closed) return;
    const g = this.markerG;
    g.clear();
    const curId = this.game.zoneManager.currentZoneId;
    const node = this.nodes.find((n) => n.def.id === curId);
    if (!node || !node.visited) {
      this.youText.setVisible(false);
      return;
    }
    const wx = this.game.zoneManager.worldWidth;
    const wy = this.game.zoneManager.worldHeight;
    const mx = node.x + 8 + (this.game.player.x / wx) * (node.w - 16);
    const my = node.y + 26 + (this.game.player.y / wy) * (node.h - 38);
    const pulse = 5 + Math.sin(time * 0.006) * 2;
    g.lineStyle(2, 0xffe278, 0.75).strokeCircle(mx, my, pulse + 2);
    g.fillStyle(0x100c18, 0.95).fillCircle(mx, my, 5);
    g.fillStyle(0xffe278, 1).fillCircle(mx, my, 3.6);
    g.fillStyle(0xffffff, 1).fillCircle(mx - 1, my - 1, 1.2);
    this.youText.setVisible(true).setPosition(mx, my - pulse - 4);
  }

  private closeRequest(): void {
    if (this.closed) return;
    this.closed = true;
    this.onClose();
  }

  destroy(): void {
    this.closed = true;
    this.layer.destroy();
  }
}
