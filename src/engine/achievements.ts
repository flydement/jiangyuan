import { batchStars } from './vat';
import { repLevel } from './market';
import type { GameState } from './types';

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  icon: string;
  check: (s: GameState) => boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_press', name: '第一滴头抽', desc: '压榨第一缸酱', icon: '🫙', check: (s) => s.stats.pressed >= 1 },
  { id: 'koji10', name: '曲房常客', desc: '累计制曲 10 批', icon: '🌾', check: (s) => s.stats.kojiMade >= 10 },
  { id: 'turn100', name: '翻缸百遍', desc: '累计翻缸 100 次', icon: '🥄', check: (s) => s.stats.turns >= 100 },
  { id: 'turn1000', name: '一身酱香', desc: '累计翻缸 1000 次', icon: '💪', check: (s) => s.stats.turns >= 1000 },
  { id: 'five_star', name: '五星好酱', desc: '养出一缸 5 星酱', icon: '⭐', check: (s) => s.vats.some((v) => v.batch && batchStars(v.batch) >= 5) || s.inventory.premium[4] > 0 },
  { id: 'rep2', name: '镇上有名', desc: '口碑到「镇上有名」', icon: '🏮', check: (s) => repLevel(s.reputation) >= 2 },
  { id: 'rep4', name: '府城名产', desc: '口碑到「府城名产」', icon: '🏯', check: (s) => repLevel(s.reputation) >= 4 },
  { id: 'deliver10', name: '跑断腿', desc: '送货 10 单', icon: '🚲', check: (s) => s.stats.delivered >= 10 },
  { id: 'rich', name: '十万存款', desc: '账上超过 ¥100,000', icon: '💰', check: (s) => s.cash >= 100000 },
  { id: 'vats40', name: '缸满晒场', desc: '拥有 40 口能用的缸', icon: '🏺', check: (s) => s.vats.filter((v) => v.status !== 'broken').length >= 40 },
  { id: 'apprentice', name: '薪火相传', desc: '有徒弟出师', icon: '🎓', check: (s) => s.staff.some((p) => p.graduated) || !!(s.flags.retired && !s.flags.craftLost) },
  { id: 'craft', name: '自己会看曲', desc: '跟顾伯学满 20 次', icon: '👃', check: (s) => s.playerCraft >= 20 },
  { id: 'legend_vat', name: '镇园之宝', desc: '修复出土的老缸', icon: '🔱', check: (s) => s.vats.some((v) => v.legendary) },
  { id: 'honored', name: '老字号', desc: '入选市级老字号', icon: '🏅', check: (s) => !!s.flags.honored },
  { id: 'no_loss', name: '一缸不坏', desc: '过完 90 天一缸没坏', icon: '🛡️', check: (s) => s.day >= 90 && s.stats.lost === 0 },
  { id: 'eshop', name: '酱油上网', desc: '开网店', icon: '📱', check: (s) => !!s.flags.eshop },
  { id: 'aged', name: '陈年好味', desc: '开出第一坛陈酿', icon: '🍶', check: (s) => s.inventory.aged.some(Boolean) },
  { id: 'year2', name: '又是一年', desc: '经营满一年后继续', icon: '🎆', check: (s) => s.day >= 360 },
];

/** 检查新达成的成就，记进 flags，返回新达成的名单 */
export function checkAchievements(s: GameState): Achievement[] {
  const got: Achievement[] = [];
  for (const a of ACHIEVEMENTS) {
    const key = `ach_${a.id}`;
    if (s.flags[key] === undefined && a.check(s)) {
      s.flags[key] = s.day;
      got.push(a);
    }
  }
  return got;
}
