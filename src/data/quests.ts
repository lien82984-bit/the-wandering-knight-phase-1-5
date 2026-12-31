import type { QuestDef, QuestState } from '../types';

export const QUESTS: QuestDef[] = [
  {
    id: 'q_slimes',
    title: 'Slime Trouble',
    description: 'Cull 5 Green Slimes in the meadows around Greenfield.',
    type: 'kill',
    target: 'slime',
    count: 5,
    rewardGold: 60,
    rewardXp: 70,
    rewardItems: { potion_health: 1 },
  },
  {
    id: 'q_herbs',
    title: 'A Healer\'s Request',
    description: 'Gather 3 Forest Herbs for Elder Rowan.',
    type: 'gather',
    target: 'herb',
    count: 3,
    rewardGold: 45,
    rewardXp: 55,
    rewardItems: { potion_stamina: 1 },
  },
  {
    id: 'q_blackwood',
    title: 'Shadows of Blackwood',
    description: 'Travel through the east gate and discover Blackwood.',
    type: 'explore',
    target: 'blackwood',
    count: 1,
    rewardGold: 80,
    rewardXp: 90,
  },
];

export function defaultQuestStates(): Record<string, QuestState> {
  const states: Record<string, QuestState> = {};
  for (const q of QUESTS) states[q.id] = { status: 'available' };
  return states;
}

export function defaultQuestProgress(): Record<string, number> {
  const progress: Record<string, number> = {};
  for (const q of QUESTS) progress[q.id] = 0;
  return progress;
}
