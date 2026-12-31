import { START } from './config';
import { Rng } from './rng';
import { genWeather } from './weather';
import type { Batch, GameState, Staff, Tone, Vat } from './types';
import { newBatch } from './vat';

export function log(s: GameState, text: string, tone: Tone = 'info') {
  s.log.unshift({ day: s.day, text, tone });
  if (s.log.length > 300) s.log.length = 300;
}

export function earn(s: GameState, amount: number) {
  s.cash += amount;
  s.stats.revenue += amount;
  s.stats.monthRevenue += amount;
}

/** 花钱；钱不够返回 false 且不扣 */
export function pay(s: GameState, amount: number, force = false): boolean {
  if (!force && s.cash < amount) return false;
  s.cash -= amount;
  s.stats.expense += amount;
  s.stats.monthExpense += amount;
  return true;
}

export const master = (s: GameState) => s.staff.find((p) => p.role === 'master');
export const masterPresent = (s: GameState) => {
  const m = master(s);
  return !!m && m.awayDays <= 0;
};
export const apprentice = (s: GameState) => s.staff.find((p) => p.apprentice >= 0 && !p.graduated);
export const canInspect = (s: GameState) => s.labor.master > 0 || (s.playerCraft >= 20 && s.labor.pool > 0);

export function computeLabor(s: GameState) {
  let pool = START.playerPoints + s.labor.temps * 4;
  let masterPts = 0;
  for (const p of s.staff) {
    if (p.awayDays > 0) continue;
    if (p.role === 'master') masterPts += p.points;
    else if (p.role === 'helper') {
      pool += p.points;
      if (p.graduated) masterPts += 1;
    }
  }
  if (apprentice(s) && masterPresent(s)) masterPts = Math.max(0, masterPts - 1); // 带徒占 1 工分
  s.labor.pool = pool;
  s.labor.master = masterPts;
}

/** 扣工分；needMaster 要求老师傅（或出师徒弟）的工分 */
export function useLabor(s: GameState, n: number, needMaster = false): boolean {
  if (n <= 0) return true;
  if (needMaster) {
    if (s.labor.master >= n) {
      s.labor.master -= n;
      return true;
    }
    if (s.playerCraft >= 20 && s.labor.pool >= n) {
      s.labor.pool -= n;
      return true;
    }
    return false;
  }
  if (s.labor.pool + s.labor.master < n) return false;
  const fromPool = Math.min(s.labor.pool, n);
  s.labor.pool -= fromPool;
  s.labor.master -= n - fromPool;
  return true;
}

export const laborLeft = (s: GameState) => s.labor.pool + s.labor.master;

function agedBatch(id: number, progress: number, f: [number, number, number, number], risk: number): Batch {
  const b = newBatch(id, -Math.round(progress * 1.2), 'local', 'ok', 'std');
  b.progress = progress;
  b.flavor = { umami: f[0], aroma: f[1], body: f[2], color: f[3] };
  b.risk = risk;
  b.sunHours = Math.round(progress * 3.2);
  b.turns = Math.round(progress * 0.35);
  return b;
}

const VAT_NAMES = ['元老一号', '二号缸', '三号缸'];

export function createGame(seed = Date.now() % 2147483647): GameState {
  const rng = new Rng(seed);
  const vats: Vat[] = [];
  for (let i = 1; i <= START.totalVats; i++) {
    vats.push({
      id: i,
      name: VAT_NAMES[i - 1] ?? `${i}号缸`,
      status: i <= START.usableVats ? 'empty' : 'broken',
      covered: false,
      reinforced: false,
      sheltered: false,
      turnedToday: false,
      legendary: false,
      batch: null,
    });
  }
  const initial: [number, [number, number, number, number], number][] = [
    [96, [64, 58, 42, 50], 12],
    [72, [48, 42, 34, 40], 15],
    [45, [32, 28, 24, 28], 10],
  ];
  initial.forEach(([prog, f, risk], i) => {
    vats[i].status = 'ferment';
    vats[i].batch = agedBatch(i + 1, prog, f, risk);
  });

  const staff: Staff[] = [
    { id: 'gu', name: '顾伯', role: 'master', salary: 5500, points: 3, awayDays: 0, apprentice: -1, graduated: false },
    { id: 'kun', name: '阿坤', role: 'helper', salary: 3200, points: 4, awayDays: 0, apprentice: -1, graduated: false },
    { id: 'lan', name: '秀兰', role: 'helper', salary: 3200, points: 4, awayDays: 0, apprentice: -1, graduated: false },
  ];

  const s: GameState = {
    version: 1,
    seed,
    rng: 0,
    day: 0,
    cash: START.cash,
    reputation: 0,
    yardLevel: 0,
    labor: { pool: 0, master: 0, temps: 0 },
    afternoonUsed: false,
    weather: { today: genWeather(0, rng, true), upcoming: [1, 2, 3].map((d) => genWeather(d, rng, true)) },
    vats,
    koji: { mode: 'normal', batches: [], capacity: 4 },
    pickles: [],
    resun: [],
    cellar: [],
    label: { style: 'kraft', color: '#8a2b1d', motto: '晒足一百八十天' },
    dregs: 0,
    inventory: { premium: [0, 0, 0, 0, 0], light: [0, 0, 200, 0, 0], dark: [0, 0, 300, 0, 0], pickle: [0, 0, 0, 0, 0], aged: [0, 0, 0, 0, 0], gift: [0, 0, 0, 0, 0] },
    pricing: { premium: 'normal', light: 'normal', dark: 'normal', pickle: 'normal', aged: 'normal', gift: 'normal' },
    orders: [],
    receivables: [],
    staff,
    playerCraft: 0,
    facilities: { shed: false, kojiControl: false, pressRoom: false, bottling: false, cellar: false, tourism: false },
    modifiers: [],
    flags: {},
    pendingEvents: [],
    log: [],
    reports: [],
    stats: {
      revenue: 0, expense: 0, soldQty: 0, soldStarSum: 0, pressed: 0, lost: 0, failStreak: 0,
      turns: 0, covers: 0, kojiMade: 0, delivered: 0, monthRevenue: 0, monthExpense: 0,
    },
    loan: 0,
    nextId: 100,
    lastSummary: null,
    tutorial: { active: true, done: {} },
    notices: [],
    ending: null,
  };
  s.rng = rng.state;
  computeLabor(s);
  log(s, '接手恒丰酱园：20 口老缸，12 口能用，3 口正在晒。顾伯说：“酱是急不来的。”', 'good');
  return s;
}

export const withRng = <T>(s: GameState, fn: (r: Rng) => T): T => {
  const r = new Rng(s.rng);
  const out = fn(r);
  s.rng = r.state;
  return out;
};
