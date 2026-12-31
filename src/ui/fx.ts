import { useEffect, useState } from 'react';
import { PRODUCTS, PRODUCT_IDS } from '../engine/config';
import { ACHIEVEMENTS, type Achievement } from '../engine/achievements';
import type { GameState } from '../engine/types';

/** 动画事件总线：dispatch 前后对比状态，发出“哪口缸翻了、钱多了多少”等视觉事件。 */
export type Fx =
  | { kind: 'vat'; vatId: number; anim: 'turn' | 'cover' | 'uncover' | 'press' | 'pitch' | 'repair' | 'crack' }
  | { kind: 'float'; text: string; tone: 'good' | 'bad' | 'info'; anchor: 'cash' | 'rep' | 'stock' }
  | { kind: 'day'; from: GameState; to: GameState }
  | { kind: 'achievement'; ach: Achievement };

type Listener = (fx: Fx) => void;
const listeners = new Set<Listener>();

export function emit(fx: Fx) {
  listeners.forEach((l) => l(fx));
}

export function useFx(fn: Listener) {
  useEffect(() => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, [fn]);
}

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 对比两次状态，发出动画事件 */
export function diffFx(prev: GameState, next: GameState, actionType: string) {
  const dayChanged = next.day !== prev.day;
  for (const v of next.vats) {
    const p = prev.vats.find((x) => x.id === v.id);
    if (!p) continue;
    if (!dayChanged && v.turnedToday && !p.turnedToday) emit({ kind: 'vat', vatId: v.id, anim: 'turn' });
    if (v.covered && !p.covered) emit({ kind: 'vat', vatId: v.id, anim: 'cover' });
    if (!v.covered && p.covered) emit({ kind: 'vat', vatId: v.id, anim: 'uncover' });
    if (p.status === 'mature' && v.status === 'empty') emit({ kind: 'vat', vatId: v.id, anim: 'press' });
    if (p.status === 'empty' && v.status === 'ferment') emit({ kind: 'vat', vatId: v.id, anim: 'pitch' });
    if (p.status === 'broken' && v.status === 'empty') emit({ kind: 'vat', vatId: v.id, anim: 'repair' });
    if (p.status !== 'broken' && v.status === 'broken') emit({ kind: 'vat', vatId: v.id, anim: 'crack' });
  }
  const dc = Math.round(next.cash - prev.cash);
  if (dc) emit({ kind: 'float', anchor: 'cash', text: `${dc > 0 ? '+' : '−'}¥${Math.abs(dc).toLocaleString()}`, tone: dc > 0 ? 'good' : 'bad' });
  const dr = Math.round(next.reputation - prev.reputation);
  if (dr) emit({ kind: 'float', anchor: 'rep', text: `口碑 ${dr > 0 ? '+' : ''}${dr}`, tone: dr > 0 ? 'good' : 'bad' });
  if (!dayChanged) {
    for (const p of PRODUCT_IDS) {
      const d = next.inventory[p].reduce((a, b) => a + b, 0) - prev.inventory[p].reduce((a, b) => a + b, 0);
      if (d > 0) emit({ kind: 'float', anchor: 'stock', text: `+${Math.round(d)} ${PRODUCTS[p].unit}${PRODUCTS[p].name}`, tone: 'good' });
    }
  }
  for (const ach of ACHIEVEMENTS) if (next.flags[`ach_${ach.id}`] !== undefined && prev.flags[`ach_${ach.id}`] === undefined) emit({ kind: 'achievement', ach });
  if (dayChanged && actionType === 'endDay') emit({ kind: 'day', from: prev, to: next });
}

/** 数字缓动 */
export function useTween(value: number, ms = 600): number {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (reducedMotion()) {
      setShown(value);
      return;
    }
    const from = shown;
    if (from === value) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - (1 - k) ** 3;
      setShown(from + (value - from) * e);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, ms]);
  return shown;
}
