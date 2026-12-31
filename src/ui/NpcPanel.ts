import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { ARMOR_TIERS, WEAPON_TIERS } from '../config/constants';
import { INN_REST_COST, SHOP_BUYS, SHOP_STOCK, ITEMS, ITEM_FRAME } from '../data/items';
import { bus } from '../systems/EventBus';
import type { NpcInfo, QuestDef } from '../types';
import { addBlocker, addPanelBackground, addText, addUiIcon, DEPTH_UI, UI_COLORS, UiButton, UiLayer } from './UiKit';

/**
 * NPC interaction window. Renders dialogue and real service UIs:
 * merchant shop (buy/sell), blacksmith upgrades, inn rest and quest board.
 */
export class NpcPanel {
  private scene: Phaser.Scene;
  private game: GameScene;
  private info: NpcInfo;
  private layer: UiLayer | null = null;
  private onClose: () => void;
  private closed = false;
  private readonly px = 100;
  private readonly py = 24;
  private readonly pw = 440;
  private readonly ph = 312;

  constructor(scene: Phaser.Scene, game: GameScene, info: NpcInfo, onClose: () => void) {
    this.scene = scene;
    this.game = game;
    this.info = info;
    this.onClose = onClose;
    this.render();
  }

  private closeRequest(): void {
    if (this.closed) return;
    this.closed = true;
    this.onClose();
  }

  private toast(text: string, tone: 'info' | 'good' | 'gold' | 'danger' = 'info'): void {
    bus.emit('ui:toast', { text, tone });
  }

  private render(): void {
    this.layer?.destroy();
    const scene = this.scene;
    const game = this.game;
    const world = game.worldState;
    const layer = new UiLayer(scene);
    this.layer = layer;
    const { px, py, pw, ph } = this;

    addBlocker(layer, 0, 0, 640, 360, 0.5);
    const panelG = addPanelBackground(layer, px, py, pw, ph, { fill: 0x14111d, fillAlpha: 0.985 });

    // header
    const name = addText(scene, px + 18, py + 10, this.info.name, { size: 16, color: UI_COLORS.goldBright, title: true, stroke: '#120e18', strokeThickness: 3 });
    name.setDepth(DEPTH_UI.panelContent + 1);
    layer.add(name);
    const title = addText(scene, px + 18, py + 31, this.info.title, { size: 9, color: UI_COLORS.muted });
    title.setDepth(DEPTH_UI.panelContent);
    layer.add(title);
    // gold readout
    const goldIcon = addUiIcon(scene, 'icons', 8, px + pw - 74, py + 18, 12, DEPTH_UI.panelContent + 1);
    layer.add(goldIcon);
    const goldText = addText(scene, px + pw - 64, py + 12, `${world.player.gold} gold`, { size: 10, color: '#ffe08a', bold: true });
    goldText.setDepth(DEPTH_UI.panelContent + 1);
    layer.add(goldText);

    const line = typeof this.info.lines[0] === 'string' ? this.info.lines[0] : '';
    const dialogue = addText(scene, px + 18, py + 47, `"${line}"`, { size: 10, color: UI_COLORS.parchment, wrapWidth: pw - 36, lineSpacing: 2 });
    dialogue.setDepth(DEPTH_UI.panelContent);
    layer.add(dialogue);
    const divY = py + 82;
    panelG.lineStyle(1, 0xc79a52, 0.35).lineBetween(px + 14, divY, px + pw - 14, divY);

    const contentTop = divY + 8;
    const contentBottom = py + ph - 38;

    switch (this.info.service) {
      case 'shop':
        this.renderShop(layer, contentTop, contentBottom);
        break;
      case 'forge':
        this.renderForge(layer, contentTop, contentBottom);
        break;
      case 'inn':
        this.renderInn(layer, contentTop, contentBottom);
        break;
      case 'quests':
        this.renderQuests(layer, contentTop, contentBottom);
        break;
      default:
        this.renderTalk(layer, contentTop, contentBottom);
        break;
    }

    // footer hint + close
    const hint = addText(scene, px + 18, py + ph - 22, 'Esc to close', { size: 8, color: UI_COLORS.dim });
    hint.setDepth(DEPTH_UI.panelContent);
    layer.add(hint);
    const closeBtn = new UiButton(scene, px + pw - 96, py + ph - 30, 80, 22, 'CLOSE', () => this.closeRequest(), { variant: 'secondary', fontSize: 9, depth: DEPTH_UI.button });
    layer.add(closeBtn);
  }

  private renderTalk(layer: UiLayer, top: number, bottom: number): void {
    const scene = this.scene;
    const extra = this.info.lines.slice(1);
    extra.forEach((ln, i) => {
      const t = addText(scene, this.px + 20, top + 4 + i * 34, `"${ln}"`, { size: 10, color: '#d9cfb8', wrapWidth: this.pw - 40, lineSpacing: 2 });
      t.setDepth(DEPTH_UI.panelContent);
      layer.add(t);
    });
    const deco = scene.add.graphics().setDepth(DEPTH_UI.panelContent);
    const cy = Math.min(bottom - 20, top + extra.length * 34 + 20);
    deco.lineStyle(1, 0xc79a52, 0.3).lineBetween(this.px + 170, cy, this.px + this.pw - 170, cy);
    deco.fillStyle(0xe0b060, 0.8).fillCircle(this.px + this.pw / 2, cy, 2.5);
    layer.add(deco);
  }

  private sectionHeader(layer: UiLayer, x: number, y: number, text: string): void {
    const t = addText(this.scene, x, y, text, { size: 9, color: UI_COLORS.gold, bold: true });
    t.setDepth(DEPTH_UI.panelContent);
    layer.add(t);
    const g = this.scene.add.graphics().setDepth(DEPTH_UI.panelContent);
    g.lineStyle(1, 0xc79a52, 0.3).lineBetween(x, y + 13, x + 190, y + 13);
    layer.add(g);
  }

  private renderShop(layer: UiLayer, top: number, bottom: number): void {
    const scene = this.scene;
    const world = this.game.worldState;
    void bottom;
    const leftX = this.px + 18;
    const rightX = this.px + 226;
    this.sectionHeader(layer, leftX, top, 'BUY');
    this.sectionHeader(layer, rightX, top, 'SELL');

    // ---- buy list
    let y = top + 20;
    for (const id of SHOP_STOCK) {
      const def = ITEMS[id];
      const price = def.buyPrice ?? 0;
      layer.add(addUiIcon(scene, 'items', ITEM_FRAME[id], leftX + 11, y + 11, 22, DEPTH_UI.panelContent + 1));
      const name = addText(scene, leftX + 26, y + 2, def.name, { size: 10, color: '#f1e3bf', bold: true });
      name.setDepth(DEPTH_UI.panelContent);
      layer.add(name);
      const sub = addText(scene, leftX + 26, y + 15, `Owned: ${world.countItem(id)}`, { size: 8, color: UI_COLORS.dim });
      sub.setDepth(DEPTH_UI.panelContent);
      layer.add(sub);
      const canBuy = world.player.gold >= price;
      const btn = new UiButton(scene, leftX + 124, y + 3, 68, 20, `${price}g  BUY`, () => {
        if (!world.spendGold(price)) return;
        world.addItem(id, 1);
        this.toast(`Bought ${def.name} for ${price} gold.`, 'gold');
        this.render();
      }, { variant: 'primary', fontSize: 8, depth: DEPTH_UI.button, enabled: canBuy });
      layer.add(btn);
      y += 33;
    }
    const note1 = addText(scene, leftX + 2, y + 2, 'Potions can be used from the quick slots.', { size: 8, color: UI_COLORS.dim, wrapWidth: 186 });
    note1.setDepth(DEPTH_UI.panelContent);
    layer.add(note1);

    // ---- sell list
    let sy = top + 20;
    const sellable = SHOP_BUYS.filter((id) => world.countItem(id) > 0);
    if (sellable.length === 0) {
      const none = addText(scene, rightX + 2, sy + 2, 'Nothing to sell yet.\nHunt monsters and gather herbs, then return.', { size: 9, color: UI_COLORS.dim, wrapWidth: 188, lineSpacing: 2 });
      none.setDepth(DEPTH_UI.panelContent);
      layer.add(none);
    } else {
      for (const id of sellable.slice(0, 5)) {
        const def = ITEMS[id];
        layer.add(addUiIcon(scene, 'items', ITEM_FRAME[id], rightX + 11, sy + 11, 22, DEPTH_UI.panelContent + 1));
        const name = addText(scene, rightX + 26, sy + 2, `${def.name}`, { size: 9, color: '#f1e3bf', bold: true });
        name.setDepth(DEPTH_UI.panelContent);
        layer.add(name);
        const sub = addText(scene, rightX + 26, sy + 15, `Owned: ${world.countItem(id)}`, { size: 8, color: UI_COLORS.dim });
        sub.setDepth(DEPTH_UI.panelContent);
        layer.add(sub);
        const btn = new UiButton(scene, rightX + 126, sy + 3, 68, 20, `${def.sellPrice}g  SELL`, () => {
          if (!world.removeItem(id, 1)) return;
          world.addGold(def.sellPrice);
          this.toast(`Sold ${def.name} for ${def.sellPrice} gold.`, 'gold');
          this.render();
        }, { variant: 'secondary', fontSize: 8, depth: DEPTH_UI.button });
        layer.add(btn);
        sy += 33;
      }
    }
  }

  private renderForge(layer: UiLayer, top: number, bottom: number): void {
    const scene = this.scene;
    const world = this.game.worldState;
    const p = world.player;
    void bottom;

    const blocks: Array<'weapon' | 'armor'> = ['weapon', 'armor'];
    let y = top;
    for (const kind of blocks) {
      const current = kind === 'weapon' ? WEAPON_TIERS[p.weaponTier] : ARMOR_TIERS[p.armorTier];
      const next = kind === 'weapon' ? WEAPON_TIERS[p.weaponTier + 1] : ARMOR_TIERS[p.armorTier + 1];
      const iconFrame = kind === 'weapon' ? 0 : 1;
      layer.add(addUiIcon(scene, 'icons', iconFrame, this.px + 28, y + 16, 22, DEPTH_UI.panelContent + 1));
      const head = addText(scene, this.px + 46, y, kind === 'weapon' ? 'WEAPON' : 'ARMOUR', { size: 9, color: UI_COLORS.gold, bold: true });
      head.setDepth(DEPTH_UI.panelContent);
      layer.add(head);
      const currentName = addText(scene, this.px + 46, y + 12, `Current: ${current.name} (${kind === 'weapon' ? `DMG ${(current as typeof WEAPON_TIERS[0]).damage}` : `-${(current as typeof ARMOR_TIERS[0]).reduction} dmg taken`})`, { size: 9, color: '#f1e3bf' });
      currentName.setDepth(DEPTH_UI.panelContent);
      layer.add(currentName);

      if (!next) {
        const maxed = addText(scene, this.px + 46, y + 26, 'Masterwork — nothing left to temper.', { size: 9, color: UI_COLORS.good });
        maxed.setDepth(DEPTH_UI.panelContent);
        layer.add(maxed);
        y += 60;
        continue;
      }

      const cost = next.price;
      let ironCost = 0;
      let peltCost = 0;
      let crystalCost = 0;
      if (kind === 'weapon') {
        ironCost = (next as typeof WEAPON_TIERS[0]).iron;
        crystalCost = (next as typeof WEAPON_TIERS[0]).crystal;
      } else {
        peltCost = (next as typeof ARMOR_TIERS[0]).pelt;
        ironCost = (next as typeof ARMOR_TIERS[0]).iron;
      }
      const parts = [`${cost}g`];
      if (ironCost) parts.push(`${ironCost} Iron Ore (${world.countItem('iron_ore')})`);
      if (crystalCost) parts.push(`${crystalCost} Crystal Shard (${world.countItem('crystal_shard')})`);
      if (peltCost) parts.push(`${peltCost} Wolf Pelt (${world.countItem('wolf_pelt')})`);
      const nextName = addText(scene, this.px + 46, y + 26, `Next: ${next.name} — ${parts.join('  ·  ')}`, { size: 8, color: '#d9cfb8', wrapWidth: 260 });
      nextName.setDepth(DEPTH_UI.panelContent);
      layer.add(nextName);

      const can = world.player.gold >= cost && world.countItem('iron_ore') >= ironCost && world.countItem('crystal_shard') >= crystalCost && world.countItem('wolf_pelt') >= peltCost;
      const btn = new UiButton(scene, this.px + this.pw - 108, y + 20, 90, 22, kind === 'weapon' ? 'TEMPER' : 'REINFORCE', () => {
        if (world.player.gold < cost) return;
        if (world.countItem('iron_ore') < ironCost || world.countItem('crystal_shard') < crystalCost || world.countItem('wolf_pelt') < peltCost) return;
        world.spendGold(cost);
        if (ironCost) world.removeItem('iron_ore', ironCost);
        if (crystalCost) world.removeItem('crystal_shard', crystalCost);
        if (peltCost) world.removeItem('wolf_pelt', peltCost);
        if (kind === 'weapon') world.player.weaponTier += 1;
        else world.player.armorTier += 1;
        this.game.onEquipmentUpgraded(next.name);
        this.toast(`${next.name} forged!`, 'good');
        this.render();
      }, { variant: 'primary', fontSize: 8, depth: DEPTH_UI.button, enabled: can });
      layer.add(btn);

      const req = addText(scene, this.px + this.pw - 108, y + 45, can ? 'Materials ready' : 'Not enough materials', { size: 8, color: can ? UI_COLORS.good : UI_COLORS.bad, align: 'center' });
      req.setOrigin(0.5, 0).setX(this.px + this.pw - 63);
      req.setDepth(DEPTH_UI.panelContent);
      layer.add(req);
      y += 86;
    }
    const line = addText(scene, this.px + 20, this.py + this.ph - 52, 'Ore and crystal shards come from resource nodes in the wilds.', { size: 8, color: UI_COLORS.dim });
    line.setDepth(DEPTH_UI.panelContent);
    layer.add(line);
  }

  private renderInn(layer: UiLayer, top: number, bottom: number): void {
    const scene = this.scene;
    const game = this.game;
    const world = game.worldState;
    void bottom;
    const text = addText(scene, this.px + 20, top + 6, 'A warm bed and a hot meal. Rest until dawn to restore HP and Stamina and begin the next day.\nMonsters and herbs will return with the morning. Opened chests stay empty.', { size: 10, color: '#d9cfb8', wrapWidth: this.pw - 40, lineSpacing: 3 });
    text.setDepth(DEPTH_UI.panelContent);
    layer.add(text);

    const status = addText(scene, this.px + 20, top + 58, `HP ${Math.ceil(game.player.hp)} / ${game.player.maxHp}     Stamina ${Math.ceil(game.player.stamina)} / ${game.player.maxStamina}`, { size: 9, color: UI_COLORS.muted });
    status.setDepth(DEPTH_UI.panelContent);
    layer.add(status);
    const cost = addText(scene, this.px + 20, top + 76, `Cost: ${INN_REST_COST} gold`, { size: 10, color: '#ffe08a', bold: true });
    cost.setDepth(DEPTH_UI.panelContent);
    layer.add(cost);
    if (world.player.gold < INN_REST_COST) {
      const no = addText(scene, this.px + 130, top + 76, 'Not enough gold.', { size: 9, color: UI_COLORS.bad });
      no.setDepth(DEPTH_UI.panelContent);
      layer.add(no);
    }
    const btn = new UiButton(scene, this.px + this.pw / 2 - 100, top + 100, 200, 28, `REST UNTIL MORNING  ·  ${INN_REST_COST}g`, () => {
      if (!world.spendGold(INN_REST_COST)) return;
      game.player.hp = game.player.maxHp;
      game.player.stamina = game.player.maxStamina;
      game.timeSystem.restUntilMorning();
      this.toast('You rest until dawn. HP and Stamina fully restored.', 'good');
      this.closeRequest();
    }, { variant: 'primary', fontSize: 10, depth: DEPTH_UI.button, enabled: world.player.gold >= INN_REST_COST });
    layer.add(btn);
  }

  private renderQuests(layer: UiLayer, top: number, bottom: number): void {
    const game = this.game;
    const quests = game.questSystem.defs;
    void bottom;
    let y = top;
    for (const q of quests) {
      this.renderQuestRow(layer, q, y);
      y += 61;
    }
  }

  private renderQuestRow(layer: UiLayer, q: QuestDef, y: number): void {
    const scene = this.scene;
    const qs = this.game.questSystem;
    const status = qs.status(q.id);
    const progress = Math.min(q.count, qs.progress(q.id));
    const rowG = scene.add.graphics().setDepth(DEPTH_UI.panelContent - 1);
    rowG.fillStyle(0x0f0d18, 0.7).fillRoundedRect(this.px + 16, y, this.pw - 32, 56, 4);
    rowG.lineStyle(1, 0x6a5a44, 0.75).strokeRoundedRect(this.px + 16, y, this.pw - 32, 56, 4);
    layer.add(rowG);

    const title = addText(scene, this.px + 26, y + 5, q.title, { size: 10, color: status === 'claimed' ? UI_COLORS.dim : UI_COLORS.goldBright, bold: true });
    title.setDepth(DEPTH_UI.panelContent);
    layer.add(title);
    const desc = addText(scene, this.px + 26, y + 19, q.description, { size: 8, color: '#cfc4ae', wrapWidth: 232 });
    desc.setDepth(DEPTH_UI.panelContent);
    layer.add(desc);
    const reward = addText(scene, this.px + 26, y + 40, `Reward: ${qs.describeReward(q)}`, { size: 8, color: '#c9bfa8' });
    reward.setDepth(DEPTH_UI.panelContent);
    layer.add(reward);

    const prog = addText(scene, this.px + this.pw - 116, y + 6, `${progress} / ${q.count}`, { size: 10, color: status === 'completed' ? UI_COLORS.good : '#f1e3bf', bold: true, align: 'center' });
    prog.setOrigin(0.5, 0).setX(this.px + this.pw - 62);
    prog.setDepth(DEPTH_UI.panelContent);
    layer.add(prog);

    if (status === 'available') {
      layer.add(new UiButton(scene, this.px + this.pw - 108, y + 28, 92, 22, 'ACCEPT', () => {
        if (qs.accept(q.id)) {
          this.toast(`Quest accepted: ${q.title}`, 'info');
          this.render();
        }
      }, { variant: 'primary', fontSize: 8, depth: DEPTH_UI.button }));
    } else if (status === 'active') {
      const t = addText(scene, this.px + this.pw - 62, y + 31, 'IN PROGRESS', { size: 8, color: UI_COLORS.muted, bold: true, align: 'center' });
      t.setOrigin(0.5, 0);
      t.setDepth(DEPTH_UI.panelContent);
      layer.add(t);
    } else if (status === 'completed') {
      layer.add(new UiButton(scene, this.px + this.pw - 108, y + 28, 92, 22, 'CLAIM REWARD', () => {
        if (qs.claim(q.id)) {
          this.render();
        }
      }, { variant: 'primary', fontSize: 8, depth: DEPTH_UI.button }));
    } else {
      const t = addText(scene, this.px + this.pw - 62, y + 31, 'CLAIMED', { size: 8, color: UI_COLORS.good, bold: true, align: 'center' });
      t.setOrigin(0.5, 0);
      t.setDepth(DEPTH_UI.panelContent);
      layer.add(t);
    }
  }

  destroy(): void {
    this.closed = true;
    this.layer?.destroy();
    this.layer = null;
  }
}

