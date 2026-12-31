import { canFulfil } from './market';
import { currentSteps } from './tutorial';
import type { GameState } from './types';

export interface PauseReason {
  text: string;
  /** soft：玩家继续后 7 天内不再因同一原因暂停 */
  soft: boolean;
}

/** 自动推进时，遇到需要玩家拿主意的情况就停下，返回原因；null 表示可以继续。 */
export function autoPauseReason(s: GameState, acked: Record<string, number> = {}): PauseReason | null {
  const hard = hardReason(s);
  if (hard) return { text: hard, soft: false };
  for (const text of softReasons(s)) if (!(acked[text] !== undefined && s.day - acked[text] < 7)) return { text, soft: true };
  return null;
}

function hardReason(s: GameState): string | null {
  if (s.ending) return '这一局结束了';
  if (s.pendingEvents.length) return '有事要你拿主意';
  if (s.notices.length) return '有消息';
  if (s.tutorial.active && currentSteps(s).length) return '先跟着引导做完今天的事';
  if (s.weather.upcoming[0]?.shown === 'storm' || s.weather.today.shown === 'storm') return '台风/暴雨要来，先加固';
  if (s.orders.some((o) => o.status === 'offer')) return '有人来要货';
  return null;
}

function softReasons(s: GameState): string[] {
  const out: string[] = [];
  if (s.vats.some((v) => v.status === 'mature')) out.push('有缸熟了，可以压榨');
  if (s.koji.batches.some((k) => k.ready) && s.vats.some((v) => v.status === 'empty')) out.push('曲出房了，该下缸');
  if (!s.afternoonUsed && s.orders.some((o) => o.status === 'accepted' && canFulfil(s, o))) out.push('有订单可以送');
  if (s.vats.some((v) => (v.batch?.risk ?? 0) >= 60)) out.push('有缸风险很高');
  return out;
}
