import { REP_NAMES } from './config';
import { repLevel } from './market';
import { round } from './rng';
import type { Ending, GameState } from './types';

export function yearScore(s: GameState) {
  const avg = s.stats.soldQty ? s.stats.soldStarSum / s.stats.soldQty : 0;
  const lv = repLevel(s.reputation);
  const grad = s.staff.some((p) => p.graduated);
  const breakdown = [
    { label: '产品品质', value: round(avg * 8) },
    { label: '口碑', value: lv * 6 },
    { label: '年产量', value: Math.min(20, s.stats.pressed) },
    { label: '现金健康', value: s.cash > 0 ? Math.min(15, round(s.cash / 10000)) : 0 },
    { label: '传承', value: (grad ? 10 : 0) + (s.flags.honored ? 10 : 0) + Math.min(5, (s.flags.tradition ?? 0) * 5) },
  ];
  return { score: breakdown.reduce((a, b) => a + b.value, 0), breakdown, avg, lv, grad };
}

export function computeEnding(s: GameState, bankrupt: boolean): Ending {
  const { score, breakdown, avg, lv, grad } = yearScore(s);
  if (bankrupt) {
    return {
      id: 'closed',
      title: '曲房失守',
      text: '钱压在缸里出不来，工资发不出，恒丰酱园挂上了“暂停营业”的牌子。顾伯把曲房的钥匙交还给你：“酱没错，是我们太急了。”',
      score,
      breakdown,
    };
  }
  const usable = s.vats.filter((v) => v.status !== 'broken').length;
  if (s.flags.honored && (grad || s.staff.some((p) => p.apprentice >= 45)) && lv >= 3) {
    return {
      id: 'legacy',
      title: '百年老字号',
      text: `恒丰酱园入选市级老字号，徒弟接过了看曲的手艺。镇上人说起酱油，还是那句“去恒丰打”。口碑「${REP_NAMES[lv]}」。`,
      score,
      breakdown,
    };
  }
  if (usable >= 60 || s.stats.revenue >= 600000) {
    return {
      id: 'tycoon',
      title: '晒场大亨',
      text: `${usable} 口缸排满了晒场，一年营收 ¥${Math.round(s.stats.revenue).toLocaleString()}。恒丰的酱油铺进了更远的地方，顾伯偶尔念叨“缸多了，曲要看不过来了”。`,
      score,
      breakdown,
    };
  }
  return {
    id: 'keeper',
    title: '守味人',
    text: `规模不大，但每一缸都晒足了日子。卖出的酱油平均 ${avg.toFixed(1)} 星，老街坊还是认这个味道。`,
    score,
    breakdown,
  };
}
