import type { GameState } from './types';

export interface TutorialStep {
  day: number;
  key: string;
  title: string;
  hint: string;
  done: (s: GameState) => boolean;
}

/** 前 14 天引导（设计文档 12.1） */
export const TUTORIAL: TutorialStep[] = [
  { day: 0, key: 'look', title: '看天、认缸', hint: '看顶部天气和 3 天预报。点开「元老一号」等 3 口在缸的酱，看风味和风险。', done: (s) => !!s.flags.viewedVat },
  { day: 0, key: 'turn', title: '晴天翻缸', hint: '今天晴。给在晒的缸“翻缸”：促熟、增香、降风险。', done: (s) => s.stats.turns > 0 },
  { day: 1, key: 'koji', title: '蒸豆制曲', hint: '去「曲房」选豆子，做一批曲。7—10 天后出曲下缸。', done: (s) => s.stats.kojiMade > 0 },
  { day: 2, key: 'cover', title: '下雨抢盖', hint: '今天有雨！把在晒的缸都“盖缸”，没盖的缸淋雨会发酸。', done: (s) => s.stats.covers > 0 },
  { day: 3, key: 'press', title: '压榨第一缸', hint: '「元老一号」熟了。点它“压榨”，出头抽和生抽，余料复晒成老抽。', done: (s) => s.stats.pressed > 0 },
  { day: 4, key: 'retail', title: '开门零打', hint: '去「铺子」调定价。下午选“门口吆喝”，零打卖得更多。', done: (s) => !!s.flags.hawked },
  { day: 5, key: 'order', title: '杂货铺第一单', hint: '林掌柜来要货。接单后，下午“送货”；货款 30 天后到账。', done: (s) => s.stats.delivered > 0 },
  { day: 6, key: 'repair', title: '修缸扩产', hint: '去「扩园」修一口旧缸（¥150）。月底要发工资，留够钱。', done: (s) => !!s.flags.repaired },
];

export function currentSteps(s: GameState): TutorialStep[] {
  return TUTORIAL.filter((t) => t.day <= s.day && !s.tutorial.done[t.key]);
}

export function checkTutorial(s: GameState) {
  if (!s.tutorial.active) return;
  for (const t of TUTORIAL) if (!s.tutorial.done[t.key] && t.done(s)) s.tutorial.done[t.key] = true;
  if (s.day >= 14) s.tutorial.active = false;
}
