import { describe, expect, it } from 'vitest';
import { botDay } from '../scripts/bot';
import { gameReducer, reduce } from '../src/engine/actions';
import { autoPauseReason } from '../src/engine/autoplay';
import { currentTerm, dateOf, isPlumRain } from '../src/engine/calendar';
import { EVENTS } from '../src/engine/events';
import { kojiGradeOf } from '../src/engine/koji';
import { repLevel, stockOf } from '../src/engine/market';
import { Rng } from '../src/engine/rng';
import { createGame } from '../src/engine/state';
import type { DayWeather, GameState, Vat } from '../src/engine/types';
import { batchStars, newBatch, scoreToStars, simulateVatDay } from '../src/engine/vat';
import { genWeather } from '../src/engine/weather';

/** 清掉挡路的事件后结束今天 */
const skipDay = (s: GameState) => {
  while (s.pendingEvents.length) {
    const e = s.pendingEvents[0];
    reduce(s, { type: 'chooseEvent', index: EVENTS[e.id].choices(s, e).findIndex((c) => !c.disabled) });
  }
  reduce(s, { type: 'endDay' });
};

const play = (s: GameState, days: number) => {
  for (let i = 0; i < days && !s.ending; i++) botDay(s);
};

describe('日历', () => {
  it('第 0 天是 3 月 1 日，一年 360 天', () => {
    expect(dateOf(0)).toEqual({ year: 1, month: 3, day: 1 });
    expect(dateOf(29)).toEqual({ year: 1, month: 3, day: 30 });
    expect(dateOf(300)).toEqual({ year: 1, month: 1, day: 1 });
    expect(dateOf(360)).toEqual({ year: 2, month: 3, day: 1 });
  });
  it('节气与梅雨', () => {
    expect(currentTerm(0).name).toBe('立春');
    expect(currentTerm(5).name).toBe('惊蛰');
    expect(currentTerm(185).name).toBe('立秋'); // 9 月 6 日
    expect(currentTerm(188).name).toBe('白露'); // 9 月 9 日
    expect(isPlumRain(96)).toBe(true); // 6 月 7 日
    expect(isPlumRain(30)).toBe(false);
  });
});

describe('天气', () => {
  it('引导期第 3 天必下雨，预报准确', () => {
    const r = new Rng(1);
    const d2 = genWeather(2, r, true);
    expect(d2.type).toBe('rain');
    expect(d2.shown).toBe('rain');
  });
  it('预报约 80% 准确，暴雨总能报出', () => {
    const r = new Rng(7);
    let hit = 0;
    let storms = 0;
    for (let i = 0; i < 4000; i++) {
      const w = genWeather(90 + (i % 200), r);
      if (w.type === w.shown) hit++;
      if (w.type === 'storm') {
        storms++;
        expect(w.shown).toBe('storm');
      }
    }
    expect(hit / 4000).toBeGreaterThan(0.75);
    expect(hit / 4000).toBeLessThan(0.9);
    expect(storms).toBeGreaterThan(0);
  });
});

const W = (type: DayWeather['type'], temp = 26): DayWeather => ({ type, shown: type, temp, humidity: 70 });
const vatWith = (over: Partial<Vat> = {}): Vat => ({
  id: 1, name: 't', status: 'ferment', covered: false, reinforced: false, sheltered: false, turnedToday: false, legendary: false,
  batch: newBatch(1, 0, 'local', 'ok', 'std'), ...over,
});

describe('酱缸', () => {
  const ctx = { season: 'spring' as const, shedProtects: false };
  it('晴天翻缸：进度更快、风险下降、香气上升', () => {
    const a = vatWith({ turnedToday: true });
    const b = vatWith();
    a.batch!.risk = b.batch!.risk = 30;
    simulateVatDay(a, W('sunny'), ctx, new Rng(1));
    simulateVatDay(b, W('sunny'), ctx, new Rng(1));
    expect(a.batch!.progress).toBeGreaterThan(b.batch!.progress);
    expect(a.batch!.risk).toBeLessThan(30);
    expect(b.batch!.risk).toBeGreaterThan(30);
    expect(a.batch!.flavor.aroma).toBeGreaterThan(b.batch!.flavor.aroma);
  });
  it('雨天盖缸没事、没盖风险大涨，盖着当天不长进度', () => {
    const covered = vatWith({ covered: true });
    const open = vatWith();
    simulateVatDay(covered, W('rain'), ctx, new Rng(2));
    simulateVatDay(open, W('rain'), ctx, new Rng(2));
    expect(covered.batch!.progress).toBe(0);
    expect(covered.batch!.risk).toBe(5);
    expect(open.batch!.risk).toBeGreaterThanOrEqual(20);
  });
  it('台风：加固的缸不会裂', () => {
    for (let seed = 1; seed < 200; seed++) {
      const v = vatWith({ covered: true, reinforced: true });
      expect(simulateVatDay(v, W('storm'), ctx, new Rng(seed)).cracked).toBe(false);
    }
  });
  it('坏曲锁定上限 2 星', () => {
    const b = newBatch(1, 0, 'black', 'bad', 'std');
    b.flavor = { umami: 90, aroma: 90, body: 90, color: 90 };
    expect(batchStars(b)).toBe(2);
    expect(scoreToStars(80)).toBe(5);
    expect(kojiGradeOf(80)).toBe('good');
    expect(kojiGradeOf(40)).toBe('bad');
  });
});

describe('引导与核心流程', () => {
  it('第 4 天元老一号成熟，压榨出头抽和生抽，余料进复晒区', () => {
    const s = createGame(11);
    for (let i = 0; i < 3; i++) reduce(s, { type: 'endDay' });
    expect(s.day).toBe(3);
    expect(s.vats[0].status).toBe('mature');
    const before = stockOf(s, 'light');
    expect(reduce(s, { type: 'press', vatId: 1 }).ok).toBe(true);
    expect(stockOf(s, 'premium')).toBeGreaterThan(50);
    expect(stockOf(s, 'light') - before).toBeGreaterThan(150);
    expect(s.vats[0].status).toBe('empty');
    expect(s.resun).toHaveLength(1);
  });

  it('工分用完就不能再翻缸', () => {
    const s = createGame(3);
    s.labor.pool = 0;
    s.labor.master = 0;
    expect(reduce(s, { type: 'turn', vatId: 1 }).ok).toBe(false);
  });

  it('制曲 → 出曲 → 下缸', () => {
    const s = createGame(5);
    expect(reduce(s, { type: 'startKoji', bean: 'local', count: 2 }).ok).toBe(true);
    expect(s.koji.batches).toHaveLength(2);
    for (let i = 0; i < 12; i++) skipDay(s);
    const ready = s.koji.batches.find((k) => k.ready);
    expect(ready).toBeTruthy();
    const empty = s.vats.find((v) => v.status === 'empty')!;
    expect(reduce(s, { type: 'pitch', kojiId: ready!.id, vatId: empty.id, salt: 'std' }).ok).toBe(true);
    expect(empty.status).toBe('ferment');
  });

  it('gameReducer 不修改原状态，失败时返回原对象', () => {
    const s = createGame(9);
    const snap = JSON.stringify(s);
    const { state, result } = gameReducer(s, { type: 'turn', vatId: 1 });
    expect(result.ok).toBe(true);
    expect(JSON.stringify(s)).toBe(snap);
    expect(state).not.toBe(s);
    const bad = gameReducer(s, { type: 'press', vatId: 5 });
    expect(bad.result.ok).toBe(false);
    expect(bad.state).toBe(s);
  });

  it('月底发工资并出月结', () => {
    const s = createGame(4);
    s.tutorial.active = false;
    const cash0 = s.cash;
    for (let i = 0; i < 30; i++) skipDay(s);
    expect(s.reports).toHaveLength(1);
    expect(s.notices.some((n) => n.title.includes('月结'))).toBe(true);
    expect(s.cash).toBeLessThan(cash0); // 没卖多少货，工资照发
  });
});

describe('数值验收（设计文档 12.3）', () => {
  const seeds = [1, 2, 3, 42, 777];
  it('首月不会因固定工资断裂', () => {
    for (const seed of seeds) {
      const s = createGame(seed);
      play(s, 31);
      expect(s.cash, `seed ${seed}`).toBeGreaterThan(20000);
    }
  });
  it('90 天内至少经历一次完整压榨与一次天气风险', () => {
    for (const seed of seeds) {
      const s = createGame(seed);
      play(s, 90);
      expect(s.stats.pressed).toBeGreaterThanOrEqual(1);
      expect(s.log.some((l) => /雨|台风|暴雨/.test(l.text))).toBe(true);
    }
  });
  it('认真经营一年多数种子能活下来', () => {
    let alive = 0;
    for (const seed of seeds) {
      const s = createGame(seed);
      play(s, 360);
      if (s.ending?.id !== 'closed') alive++;
    }
    expect(alive).toBeGreaterThanOrEqual(4);
  });
  it('完全不管天气（不翻不盖）会明显更差', () => {
    let careful = 0;
    let careless = 0;
    for (const seed of seeds) {
      const a = createGame(seed);
      const b = createGame(seed);
      for (let i = 0; i < 150 && !a.ending; i++) botDay(a);
      for (let i = 0; i < 150 && !b.ending; i++) botDay(b, { careless: true });
      careful += a.stats.lost;
      careless += b.stats.lost;
    }
    expect(careless).toBeGreaterThan(careful + 5);
  });
});

describe('其它', () => {
  it('口碑等级', () => {
    expect(repLevel(0)).toBe(0);
    expect(repLevel(80)).toBe(1);
    expect(repLevel(10000)).toBe(5);
  });
  it('有事件时不能结束今天，自动推进会暂停', () => {
    const s = createGame(1);
    s.pendingEvents.push({ id: 'old_customer' });
    expect(reduce(s, { type: 'endDay' }).ok).toBe(false);
    expect(autoPauseReason(s)?.soft).toBe(false);
  });
  it('所有事件的每个选项都能执行', () => {
    for (const id of Object.keys(EVENTS)) {
      const base = createGame(123);
      base.cash = 50000;
      base.dregs = 200;
      base.inventory.premium[4] = 50;
      base.koji.batches.push({ id: 999, bean: 'local', startDay: 0, duration: 8, health: 40, inspectedDay: 0, lastSeenHealth: 40, ready: false, readyDays: 0 });
      const e = { id, data: { batch: 999, vat: 13 } };
      EVENTS[id].choices(base, e).forEach((c, i) => {
        if (c.disabled) return;
        const s = structuredClone(base);
        s.pendingEvents = [e];
        const r = reduce(s, { type: 'chooseEvent', index: i });
        expect(r.ok, `${id}#${i}`).toBe(true);
        expect(typeof r.msg).toBe('string');
      });
    }
  });
});

describe('成熟预估', () => {
  it('越接近 100 剩的天数越少，冬天更慢', async () => {
    const { etaDays } = await import('../src/engine/vat');
    const { seasonOf } = await import('../src/engine/calendar');
    const b = newBatch(1, 0, 'local', 'ok', 'std');
    b.progress = 50;
    const spring = etaDays(b, 0, seasonOf);
    const winter = etaDays(b, 280, seasonOf);
    b.progress = 90;
    expect(etaDays(b, 0, seasonOf)).toBeLessThan(spring);
    expect(winter).toBeGreaterThan(spring);
  });
});
