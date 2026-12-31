import type { ItemDef, ItemId } from '../types';

export const ITEMS: Record<ItemId, ItemDef> = {
  potion_health: {
    id: 'potion_health',
    name: 'Healing Potion',
    description: 'Restores 45 HP. Use from quick slot [1].',
    sellPrice: 8,
    buyPrice: 16,
  },
  potion_stamina: {
    id: 'potion_stamina',
    name: 'Stamina Tonic',
    description: 'Restores 55 Stamina. Quick slot [2].',
    sellPrice: 7,
    buyPrice: 14,
  },
  herb: {
    id: 'herb',
    name: 'Forest Herb',
    description: 'A fragrant herb used by healers and alchemists.',
    sellPrice: 5,
  },
  iron_ore: {
    id: 'iron_ore',
    name: 'Iron Ore',
    description: 'Raw ore for the blacksmith. Used to temper weapons and armour.',
    sellPrice: 9,
    buyPrice: 18,
  },
  slime_gel: {
    id: 'slime_gel',
    name: 'Slime Gel',
    description: 'Sticky gel that merchants value for alchemy.',
    sellPrice: 6,
  },
  wolf_pelt: {
    id: 'wolf_pelt',
    name: 'Wolf Pelt',
    description: 'A thick grey pelt. Useful for armour padding.',
    sellPrice: 13,
  },
  bat_wing: {
    id: 'bat_wing',
    name: 'Bat Wing',
    description: 'Leathery wing from a cave bat. Alchemists pay well.',
    sellPrice: 9,
  },
  crystal_shard: {
    id: 'crystal_shard',
    name: 'Crystal Shard',
    description: 'A glowing cavern crystal. Needed for masterwork gear.',
    sellPrice: 20,
  },
  ancient_relic: {
    id: 'ancient_relic',
    name: 'Ancient Relic',
    description: 'A strange medallion from a forgotten age. Worth a small fortune.',
    sellPrice: 75,
  },
};

export const ITEM_FRAME: Record<ItemId, number> = {
  potion_health: 0,
  potion_stamina: 1,
  herb: 2,
  iron_ore: 3,
  slime_gel: 4,
  wolf_pelt: 5,
  bat_wing: 6,
  crystal_shard: 7,
  ancient_relic: 8,
};

/** Merchant Mira's stock. */
export const SHOP_STOCK: ItemId[] = ['potion_health', 'potion_stamina', 'iron_ore'];

/** Items Mira will buy from the player. */
export const SHOP_BUYS: ItemId[] = [
  'slime_gel',
  'wolf_pelt',
  'bat_wing',
  'herb',
  'iron_ore',
  'crystal_shard',
  'ancient_relic',
];

export const INN_REST_COST = 10;
export const INN_REST_HEAL_FRACTION = 1.0;

import { t } from '../localization';

export function itemName(id: ItemId): string {
  const key = `item.${id}.name`;
  const val = t(key);
  return val !== key ? val : ITEMS[id]?.name ?? id;
}

export function itemDescription(id: ItemId): string {
  const key = `item.${id}.desc`;
  const val = t(key);
  return val !== key ? val : ITEMS[id]?.description ?? '';
}
