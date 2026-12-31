import { reduce } from '../src/engine/actions';
import { EVENTS } from '../src/engine/events';
import { roomReading } from '../src/engine/koji';
import { canFulfil, stockOf } from '../src/engine/market';
import type { GameState } from '../src/engine/types';

/** 一个“认真但不精明”的玩家，用于数值回归测试与平衡模拟。直接修改 s。 */
export function botDay(s: GameState, opts: { careless?: boolean; grow?: boolean } = {}) {
  // 事件：贷款优先，其余选第一个可选项
  let guard = 0;
  while (s.pendingEvents.length && guard++ < 10) {
    const e = s.pendingEvents[0];
    const choices = EVENTS[e.id].choices(s, e);
    const idx = Math.max(0, choices.findIndex((c) => !c.disabled));
    reduce(s, { type: 'chooseEvent', index: idx });
  }
  s.notices = [];

  // 收成优先
  for (const v of s.vats) {
    if (v.status === 'mature' && v.batch && v.batch.matureDays >= 5) reduce(s, { type: 'press', vatId: v.id });
  }

  // 曲房
  const r = roomReading(s.weather.today, 'normal', s.facilities.kojiControl);
  reduce(s, { type: 'setKojiMode', mode: r.temp > 34 || r.humidity > 82 ? 'vent' : r.temp < 28 ? 'warm' : 'normal' });
  reduce(s, { type: 'inspectKoji' });
  for (const k of s.koji.batches.filter((x) => x.ready)) {
    const v = s.vats.find((x) => x.status === 'empty');
    if (v) reduce(s, { type: 'pitch', kojiId: k.id, vatId: v.id, salt: 'std' });
  }
  const empty = s.vats.filter((v) => v.status === 'empty').length - s.koji.batches.length;
  if (empty > 0 && s.cash > 12000) reduce(s, { type: 'startKoji', bean: 'local', count: Math.min(empty, 2) });

  if (!opts.careless) reduce(s, { type: 'routine' });

  if (s.cash > 15000) {
    const broken = s.vats.find((v) => v.status === 'broken');
    if (broken) reduce(s, { type: 'repair', vatId: broken.id });
  }
  const active = s.vats.filter((v) => v.status !== 'broken' && v.status !== 'empty').length;
  const pool = s.staff.filter((p) => p.role === 'helper').length * 4 + 2;
  if (!opts.grow && s.day > 120 && active > pool * 2 && s.cash > 25000) reduce(s, { type: 'hire' });
  if (s.dregs >= 100) reduce(s, { type: 'startPickle' });

  // 扩张（grow 模式）：升级、招销售、添缸、礼盒、商超
  if (opts.grow) {
    if (s.cash > 25000) reduce(s, { type: 'upgradeYard' });
    if (s.cash > 30000) reduce(s, { type: 'hireSales' });
    if (s.cash > 40000 && s.yardLevel >= 1) reduce(s, { type: 'buyVat' });
    if (s.cash > 50000 && s.yardLevel >= 2) reduce(s, { type: 'build', id: 'bottling' });
    if (s.facilities.bottling && s.cash > 20000) reduce(s, { type: 'enterSupermarket' });
    if (stockOf(s, 'premium', 4) >= 20 && stockOf(s, 'gift') < 10) reduce(s, { type: 'packGift', boxes: 5 });
    if (active > pool * 2 && s.cash > 15000 && s.day > 100) reduce(s, { type: 'hire' });
  }

  // 下午
  for (const o of s.orders.filter((x) => x.status === 'offer')) reduce(s, { type: 'acceptOrder', id: o.id });
  const deliverable = s.orders.find((o) => o.status === 'accepted' && canFulfil(s, o));
  if (deliverable) reduce(s, { type: 'deliver', id: deliverable.id });
  else reduce(s, { type: 'afternoon', act: 'hawk' });

  reduce(s, { type: 'endDay' });
}
