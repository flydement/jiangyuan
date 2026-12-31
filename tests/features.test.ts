import { describe, expect, it } from 'vitest';
import { reduce } from '../src/engine/actions';
import { endDay } from '../src/engine/day';
import { EVENTS } from '../src/engine/events';
import { stockOf } from '../src/engine/market';
import { exportSave, importSave } from '../src/engine/save';
import { computeLabor, createGame } from '../src/engine/state';
import type { GameState } from '../src/engine/types';
import { rainChance } from '../src/engine/weather';

const rich = (seed = 1): GameState => {
  const s = createGame(seed);
  s.tutorial.active = false;
  s.cash = 500000;
  s.reputation = 900;
  return s;
};

describe('礼盒', () => {
  it('用 4 星以上头抽包盒，不够就拒绝', () => {
    const s = rich();
    s.inventory.premium = [0, 0, 100, 10, 0];
    expect(reduce(s, { type: 'packGift', boxes: 6 }).ok).toBe(false);
    expect(reduce(s, { type: 'packGift', boxes: 5 }).ok).toBe(true);
    expect(stockOf(s, 'gift')).toBe(5);
    expect(s.inventory.gift[3]).toBe(5);
    expect(stockOf(s, 'premium', 4)).toBe(0);
  });
});

describe('陈酿窖', () => {
  it('没窖不能入；入窖一年后出 80%、星级 +1', () => {
    const s = rich();
    s.inventory.light = [0, 0, 200, 0, 0];
    expect(reduce(s, { type: 'cellarIn', qty: 100 }).ok).toBe(false);
    s.facilities.cellar = true;
    expect(reduce(s, { type: 'cellarIn', qty: 100 }).ok).toBe(true);
    expect(stockOf(s, 'light')).toBe(100);
    s.cellar[0].startDay = s.day - 359;
    endDay(s);
    expect(s.cellar).toHaveLength(0);
    expect(s.log.some((l) => l.text.includes('陈酿生抽 80 斤（4 星）'))).toBe(true); // 当天零打可能已卖掉一些
  });
});

describe('商超与销售', () => {
  it('没灌装线不能进商超；进场后会来大单', () => {
    const s = rich();
    expect(reduce(s, { type: 'enterSupermarket' }).ok).toBe(false);
    s.yardLevel = 2;
    expect(reduce(s, { type: 'build', id: 'bottling' }).ok).toBe(true);
    expect(reduce(s, { type: 'enterSupermarket' }).ok).toBe(true);
    for (let i = 0; i < 3; i++) {
      s.pendingEvents = [];
      endDay(s);
    }
    const o = s.orders.find((x) => x.channel === 'supermarket');
    expect(o).toBeTruthy();
    expect(o!.items.light).toBeGreaterThanOrEqual(300);
    expect(o!.payDays).toBe(60);
  });
  it('请了老周，送货不占下午、扣 2% 提成', () => {
    const s = rich();
    expect(reduce(s, { type: 'hireSales' }).ok).toBe(true);
    computeLabor(s);
    s.inventory.light = [0, 0, 500, 0, 0];
    s.orders.push({ id: 1, channel: 'grocery', items: { light: 100 }, minStars: 2, priceMult: 1, payDays: 30, dueDay: s.day + 5, status: 'accepted', offerExpires: 0 });
    s.afternoonUsed = true;
    const cash = s.cash;
    expect(reduce(s, { type: 'deliver', id: 1 }).ok).toBe(true);
    expect(s.cash).toBe(cash - 18); // 100 斤 × ¥9 × 2%
    expect(s.receivables[0].amount).toBe(900);
  });
});

describe('结局后继续经营', () => {
  it('年终结局可以继续，第二年只出年报', () => {
    const s = rich();
    s.day = 359;
    s.pendingEvents = [];
    endDay(s);
    expect(s.ending).not.toBeNull();
    expect(reduce(s, { type: 'continueGame' }).ok).toBe(true);
    expect(s.ending).toBeNull();
    s.day = 719;
    s.pendingEvents = [];
    endDay(s);
    expect(s.ending).toBeNull();
    expect(s.notices.some((n) => n.title.includes('年终'))).toBe(true);
  });
});

describe('顾伯退休', () => {
  it('有出师徒弟就接班，没有就手艺断代', () => {
    const a = rich();
    a.staff[1].graduated = true;
    a.pendingEvents = [{ id: 'master_retire' }];
    reduce(a, { type: 'chooseEvent', index: 0 });
    expect(a.staff.find((p) => p.role === 'master')?.name).toBe('阿坤');
    expect(a.flags.craftLost).toBeUndefined();

    const b = rich();
    b.pendingEvents = [{ id: 'master_retire' }];
    reduce(b, { type: 'chooseEvent', index: 0 });
    expect(b.staff.some((p) => p.role === 'master')).toBe(false);
    expect(b.flags.craftLost).toBe(1);
    computeLabor(b);
    expect(b.labor.master).toBe(0);
    expect(EVENTS.master_retire).toBeTruthy();
  });
});

describe('杂项', () => {
  it('梅雨期报阴，降雨概率调高', () => {
    expect(rainChance('cloudy', 30)).toBe(35);
    expect(rainChance('cloudy', 96)).toBe(55);
  });
  it('扩园后曲房变大', () => {
    const s = rich();
    s.reputation = 300;
    expect(reduce(s, { type: 'upgradeYard' }).ok).toBe(true);
    expect(s.koji.capacity).toBe(8);
  });
  it('存档导出再导入一致', () => {
    const store: Record<string, string> = {};
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => (store[k] = v),
      removeItem: (k: string) => delete store[k],
    };
    const s = rich(77);
    s.day = 42;
    const back = importSave(exportSave(s));
    expect(back?.day).toBe(42);
    expect(back?.seed).toBe(77);
    expect(importSave('{"hello":1}')).toBeNull();
    expect(importSave('not json')).toBeNull();
  });
});

describe('互动', () => {
  it('亲手翻缸多出香气；街坊招呼一天最多 3 次', () => {
    const s = rich();
    const a0 = s.vats[0].batch!.flavor.aroma;
    expect(reduce(s, { type: 'turn', vatId: 1, hand: true }).ok).toBe(true);
    expect(s.vats[0].batch!.flavor.aroma).toBeCloseTo(a0 + 0.8);
    const rep = s.reputation;
    for (let i = 0; i < 3; i++) expect(reduce(s, { type: 'greet' }).ok).toBe(true);
    expect(reduce(s, { type: 'greet' }).ok).toBe(false);
    expect(s.reputation).toBe(rep + 3);
  });
  it('看曲小游戏的加成有上限', () => {
    const s = rich();
    reduce(s, { type: 'startKoji', bean: 'local', count: 1 });
    const h = s.koji.batches[0].health;
    reduce(s, { type: 'inspectKoji', bonus: 99 });
    expect(s.koji.batches[0].health).toBeCloseTo(Math.min(100, h + 7));
  });
});

describe('网店、瓶贴、厂店、成就', () => {
  it('开网店要灌装线；开了以后每天有平台回款', () => {
    const s = rich();
    expect(reduce(s, { type: 'openEshop' }).ok).toBe(false);
    s.facilities.bottling = true;
    expect(reduce(s, { type: 'openEshop' }).ok).toBe(true);
    s.inventory.light = [0, 0, 500, 0, 0];
    endDay(s);
    expect(s.receivables.some((r) => r.from === '网店平台')).toBe(true);
  });
  it('直播当天网店卖得更多', () => {
    const base = rich(5);
    base.facilities.bottling = true;
    reduce(base, { type: 'openEshop' });
    base.inventory.light = [0, 0, 5000, 0, 0];
    const a = structuredClone(base);
    const b = structuredClone(base);
    reduce(b, { type: 'afternoon', act: 'live' });
    endDay(a);
    endDay(b);
    const online = (x: GameState) => x.receivables.filter((r) => r.from === '网店平台').reduce((t, r) => t + r.amount, 0);
    expect(online(b)).toBeGreaterThan(online(a) * 2);
  });
  it('换瓶贴风格收设计费，颜色乱填被拒', () => {
    const s = rich();
    const cash = s.cash;
    expect(reduce(s, { type: 'setLabel', style: 'kraft', color: '#123456', motto: '老味道' }).ok).toBe(true);
    expect(s.cash).toBe(cash);
    expect(reduce(s, { type: 'setLabel', style: 'modern', color: '#123456', motto: '老味道' }).ok).toBe(true);
    expect(s.cash).toBe(cash - 2000);
    expect(reduce(s, { type: 'setLabel', style: 'modern', color: 'red;}', motto: 'x' }).ok).toBe(false);
  });
  it('厂店体验区卖门票', () => {
    const s = rich();
    s.facilities.tourism = true;
    s.inventory = { premium: [0, 0, 0, 0, 0], light: [0, 0, 0, 0, 0], dark: [0, 0, 0, 0, 0], pickle: [0, 0, 0, 0, 0], aged: [0, 0, 0, 0, 0], gift: [0, 0, 0, 0, 0] };
    const rev = s.stats.revenue;
    endDay(s);
    expect(s.flags.visitorsToday).toBeGreaterThan(0);
    expect(s.stats.revenue).toBeGreaterThan(rev);
  });
  it('成就只记一次，写进流水账', () => {
    const s = rich();
    s.stats.turns = 99;
    reduce(s, { type: 'turn', vatId: 1 });
    expect(s.flags.ach_turn100).toBe(s.day);
    const n = s.log.filter((l) => l.text.includes('翻缸百遍')).length;
    reduce(s, { type: 'turn', vatId: 2 });
    expect(s.log.filter((l) => l.text.includes('翻缸百遍')).length).toBe(n);
  });
});
