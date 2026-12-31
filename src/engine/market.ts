import { dateOf, isMarketDay } from './calendar';
import { CHANNELS, ESHOP, ESHOP_DEMAND, GIFT, LABELS, PRODUCTS, PRODUCT_IDS, QUALITY_MULT, REP_LEVELS, TIERS } from './config';
import { Rng, round } from './rng';
import type { ChannelId, GameState, Order, ProductId } from './types';

export function repLevel(rep: number): number {
  let lv = 0;
  for (let i = 0; i < REP_LEVELS.length; i++) if (rep >= REP_LEVELS[i]) lv = i;
  return lv;
}

export const stockOf = (s: GameState, p: ProductId, minStars = 1) =>
  s.inventory[p].reduce((sum, q, i) => (i + 1 >= minStars ? sum + q : sum), 0);

export function avgStars(s: GameState, p: ProductId): number {
  const inv = s.inventory[p];
  const total = inv.reduce((a, b) => a + b, 0);
  if (!total) return 0;
  return inv.reduce((a, q, i) => a + q * (i + 1), 0) / total;
}

/** 从高星往低星取货；返回每档取了多少（下标 = 星级-1） */
export function takeStock(s: GameState, p: ProductId, qty: number, minStars = 1): number[] {
  const taken = [0, 0, 0, 0, 0];
  let left = qty;
  for (let i = 4; i >= minStars - 1 && left > 0; i--) {
    const t = Math.min(left, s.inventory[p][i]);
    s.inventory[p][i] -= t;
    taken[i] = t;
    left -= t;
  }
  return taken;
}

export function addStock(s: GameState, p: ProductId, qty: number, stars: number) {
  s.inventory[p][Math.max(1, Math.min(5, stars)) - 1] += round(qty);
}

export function retailUnitPrice(s: GameState, p: ProductId, stars: number): number {
  return PRODUCTS[p].retail * QUALITY_MULT[stars - 1] * TIERS[s.pricing[p]].price;
}

export function hasMod(s: GameState, id: string) {
  return s.modifiers.some((m) => m.id === id && m.until >= s.day);
}

export interface RetailResult {
  revenue: number;
  sold: Record<ProductId, number>;
  repDelta: number;
  starSum: number;
}

/** 街坊零打：每天按口碑、定价、天气、赶集日自动卖货，现结。 */
export function simulateRetail(s: GameState, rng: Rng, hawked: boolean): RetailResult {
  const lv = repLevel(s.reputation);
  const w = s.weather.today.type;
  const weatherMult = w === 'storm' ? 0.3 : w === 'rain' ? 0.75 : 1;
  const dayMult = isMarketDay(s.day) ? 1.5 : 1;
  const out: RetailResult = { revenue: 0, sold: { premium: 0, light: 0, dark: 0, pickle: 0, aged: 0, gift: 0 }, repDelta: 0, starSum: 0 };
  const festival = GIFT.festivalMonths.includes(dateOf(s.day).month);
  for (const p of PRODUCT_IDS) {
    const avg = avgStars(s, p);
    if (!avg) continue;
    const tier = TIERS[s.pricing[p]];
    let qualityMult = avg >= 4 ? 1.1 : avg < 2.5 ? 0.85 : 1;
    if (s.pricing[p] === 'premium' && avg < 4) qualityMult *= 0.6; // 高端价撑不住
    let demand = PRODUCTS[p].demand * (1 + 0.2 * lv) * tier.demand * weatherMult * dayMult * qualityMult * rng.range(0.8, 1.2);
    if (hawked) demand *= 1.5;
    if (p === 'gift') demand *= (festival ? 2.5 : 1) * (avg < GIFT.minStars ? 0.3 : 1);
    if (hasMod(s, 'dumping') && s.pricing[p] !== 'cheap') demand *= 0.7;
    if (hasMod(s, 'promo')) demand *= 1.15;
    demand *= LABELS[s.label.style].retail * (s.facilities.tourism ? 1.3 : 1);
    const qty = p === 'gift' ? Math.floor(demand) + (rng.chance(demand % 1) ? 1 : 0) : Math.round(demand);
    const taken = takeStock(s, p, qty);
    taken.forEach((q, i) => {
      if (!q) return;
      out.revenue += q * retailUnitPrice(s, p, i + 1);
      out.sold[p] += q;
      out.starSum += q * (i + 1);
      out.repDelta += (i + 1 >= 3 ? 0.1 : -0.05) * q * (p === 'premium' ? 2 : 1);
    });
  }
  if (hasMod(s, 'yearcard')) out.revenue *= 0.85;
  out.revenue = round(out.revenue);
  return out;
}

export interface OnlineResult extends RetailResult {
  boom: boolean;
  badReview: boolean;
}

/** 网店：按零售价 85% 卖，平台 T+7 回款；偶尔爆单，品质差会招差评 */
export function simulateOnline(s: GameState, rng: Rng, live: boolean): OnlineResult {
  const out: OnlineResult = { revenue: 0, sold: { premium: 0, light: 0, dark: 0, pickle: 0, aged: 0, gift: 0 }, repDelta: 0, starSum: 0, boom: false, badReview: false };
  if (!s.flags.eshop) return out;
  const lv = repLevel(s.reputation);
  out.boom = rng.chance(ESHOP.boomChance);
  const mult = (0.5 + 0.25 * lv) * LABELS[s.label.style].online * (live ? ESHOP.liveMult : 1) * (out.boom ? 4 : 1);
  for (const p of PRODUCT_IDS) {
    const avg = avgStars(s, p);
    if (!avg) continue;
    const qty = Math.round(ESHOP_DEMAND[p] * mult * TIERS[s.pricing[p]].demand * rng.range(0.6, 1.4));
    const taken = takeStock(s, p, qty);
    taken.forEach((q, i) => {
      if (!q) return;
      out.revenue += q * PRODUCTS[p].retail * QUALITY_MULT[i] * TIERS[s.pricing[p]].price * ESHOP.priceMult;
      out.sold[p] += q;
      out.starSum += q * (i + 1);
      if (i + 1 <= 2 && rng.chance(0.02 * q)) out.badReview = true;
    });
  }
  if (out.badReview) out.repDelta -= 8;
  out.revenue = round(out.revenue);
  return out;
}

export function orderValue(o: Order, starsByProduct?: Partial<Record<ProductId, number>>): number {
  let v = 0;
  for (const [p, q] of Object.entries(o.items) as [ProductId, number][]) {
    const stars = starsByProduct?.[p] ?? 3;
    v += q * PRODUCTS[p].factory * QUALITY_MULT[Math.round(stars) - 1] * o.priceMult;
  }
  return round(v);
}

export function makeOrder(s: GameState, ch: ChannelId, rng: Rng, opts: { priceMult?: number; payDays?: number; scale?: number; note?: string } = {}): Order {
  const c = CHANNELS[ch];
  const scale = (opts.scale ?? 1) * (1 + repLevel(s.reputation) * 0.1) * (ch === 'supermarket' ? LABELS[s.label.style].bulk : 1);
  const items: Partial<Record<ProductId, number>> = {};
  const r = (a: number, b: number) => Math.round((rng.int(a, b) * scale) / 10) * 10;
  if (ch === 'grocery') {
    items.light = r(60, 100);
    items.dark = r(30, 50);
    if (rng.chance(0.5)) items.pickle = r(20, 40);
  } else if (ch === 'supermarket') {
    items.light = r(300, 500);
    items.dark = r(150, 250);
    if (s.inventory.gift.some(Boolean) || rng.chance(0.3)) items.premium = r(40, 80);
  } else {
    items.light = r(120, 200);
    items.dark = r(60, 100);
    items.premium = r(15, 30);
  }
  return {
    id: s.nextId++,
    channel: ch,
    items,
    minStars: c.minStars,
    priceMult: opts.priceMult ?? c.priceMult,
    payDays: opts.payDays ?? rng.int(c.payDays[0], c.payDays[1]),
    dueDay: s.day + (ch === 'grocery' ? 6 : ch === 'supermarket' ? 10 : 8),
    status: 'offer',
    offerExpires: s.day + 2,
    note: opts.note,
  };
}

export function canFulfil(s: GameState, o: Order): boolean {
  return (Object.entries(o.items) as [ProductId, number][]).every(([p, q]) => stockOf(s, p, o.minStars) >= q);
}
