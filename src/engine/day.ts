import { DAYS_PER_YEAR, dateOf, formatDate, isMonthEnd, seasonOf, termToday } from './calendar';
import { APPRENTICE_GOAL, CELLAR, CHANNELS, COSTS, ESHOP, FACILITIES, KOJI, LOAN, REP_NAMES, SALES, START, TOURISM, YIELD } from './config';
import { rollEvents } from './events';
import { simulateKojiDay } from './koji';
import { addStock, makeOrder, repLevel, simulateOnline, simulateRetail } from './market';
import { Rng, round } from './rng';
import { apprentice, computeLabor, earn, log, masterPresent, pay } from './state';
import { computeEnding } from './ending';
import { checkTutorial } from './tutorial';
import type { GameState, LogEntry } from './types';
import { darkStars, emptyVat, simulateVatDay } from './vat';
import { genWeather, weatherLabel } from './weather';

/** 结束今天：结算天气、缸、曲房、零打、账期、月结，进入下一天。直接修改 s。 */
export function endDay(s: GameState) {
  if (s.ending) return;
  const rng = new Rng(s.rng);
  const w = s.weather.today;
  const season = seasonOf(s.day);
  const wName = weatherLabel(w, s.day);

  // 1. 曲房
  for (const k of s.koji.batches) {
    const r = simulateKojiDay(k, w, s.koji.mode, s.facilities.kojiControl, s.day, rng, !!s.flags.craftLost);
    if (r.mishap === 'caught') log(s, '顾伯看曲时发现一角起了杂菌，及时挑掉了。', 'warn');
    if (r.becameReady) log(s, `一批${k.health >= 75 ? '好' : ''}曲出房了，${KOJI.staleAfter} 天内要下缸，放久了曲会老。`, 'good');
  }

  // 2. 晒场
  for (const v of s.vats) {
    if (!v.batch) continue;
    const res = simulateVatDay(v, w, { season, shedProtects: s.facilities.shed }, rng);
    if (res.cracked) {
      log(s, `${wName}把「${v.name}」吹倒裂开，一整缸酱全没了。`, 'bad');
      emptyVat(v);
      v.status = 'broken';
      s.stats.lost += 1;
      s.stats.failStreak += 1;
      continue;
    }
    if (res.spoiled) {
      log(s, `「${v.name}」酸败发臭，只能倒掉。`, 'bad');
      emptyVat(v);
      s.stats.lost += 1;
      s.stats.failStreak += 1;
      continue;
    }
    if (res.riskDelta >= 15) log(s, `「${v.name}」淋了雨，风险涨到 ${Math.round(v.batch.risk)}。`, 'bad');
    if (res.becameMature) log(s, `「${v.name}」晒够火候，可以压榨了。`, 'good');
  }

  // 2b. 复晒区：晴天晒得快，雨天竹匾盖上不长
  const resunGain = { sunny: 1.2, cloudy: 0.7, rain: 0.2, storm: 0 }[w.type];
  for (const r of [...s.resun]) {
    r.done += resunGain;
    if (w.type === 'sunny') {
      r.batch.flavor.color = Math.min(100, r.batch.flavor.color + 1.2);
      r.batch.flavor.body = Math.min(100, r.batch.flavor.body + 0.6);
    }
    if (r.done >= r.need) {
      const stars = darkStars(r.batch);
      const qty = round(YIELD.dark * (s.facilities.pressRoom ? 1.08 : 1) * (1 - r.batch.risk / 250));
      addStock(s, 'dark', qty, stars);
      s.dregs += YIELD.dregs;
      s.resun = s.resun.filter((x) => x !== r);
      log(s, `「${r.vatName}」的余料复晒成老抽 ${qty} 斤（${stars} 星），出酱渣 ${YIELD.dregs} 斤。`, 'good');
    }
  }

  // 2c. 陈酿窖
  for (const lot of [...s.cellar]) {
    if (s.day - lot.startDay + 1 >= CELLAR.days) {
      const qty = round(lot.qty * CELLAR.yield);
      addStock(s, 'aged', qty, Math.min(5, lot.stars + 1));
      s.cellar = s.cellar.filter((x) => x !== lot);
      log(s, `窖藏一年的生抽开坛了：陈酿生抽 ${qty} 斤（${Math.min(5, lot.stars + 1)} 星）。`, 'good');
    }
  }

  // 3. 酱菜坛
  for (const p of [...s.pickles]) {
    if (s.day - p.startDay + 1 >= p.days) {
      addStock(s, 'pickle', YIELD.pickle, 3);
      s.pickles = s.pickles.filter((x) => x !== p);
      log(s, `一坛酱菜腌好了，+${YIELD.pickle} 斤。`, 'good');
    }
  }

  // 4. 零打
  const hawked = s.flags.hawkDay === s.day;
  const retail = simulateRetail(s, rng, hawked);
  if (retail.revenue > 0) {
    earn(s, retail.revenue);
    const qty = Object.values(retail.sold).reduce((a, b) => a + b, 0);
    s.stats.soldQty += qty;
    s.stats.soldStarSum += retail.starSum;
    s.reputation = Math.max(0, s.reputation + retail.repDelta);
  }

  // 4b. 网店
  const online = simulateOnline(s, rng, s.flags.liveDay === s.day);
  if (online.revenue > 0) {
    s.receivables.push({ id: s.nextId++, from: '网店平台', amount: online.revenue, dueDay: s.day + ESHOP.payDays });
    s.stats.soldQty += Object.values(online.sold).reduce((a, b) => a + b, 0);
    s.stats.soldStarSum += online.starSum;
    if (online.boom) log(s, `网店爆单了！一天卖出 ¥${online.revenue.toLocaleString()}，7 天后到账。`, 'good');
  }
  if (online.badReview) {
    s.reputation = Math.max(0, s.reputation + online.repDelta);
    log(s, '网店来了条差评：“酱油寡淡，不如超市的。”口碑 -8。', 'bad');
  }

  // 4c. 厂店体验区门票
  if (s.facilities.tourism && w.type !== 'storm') {
    const visitors = Math.max(0, Math.round(repLevel(s.reputation) * TOURISM.perLevel * (w.type === 'rain' ? 0.4 : 1) * rng.range(0.6, 1.4)));
    if (visitors) earn(s, visitors * TOURISM.ticket);
    s.flags.visitorsToday = visitors;
  }

  // 5. 订单过期、回款
  for (const o of [...s.orders]) {
    if (o.status === 'offer' && s.day >= o.offerExpires) {
      s.orders = s.orders.filter((x) => x !== o);
    } else if (o.status === 'accepted' && s.day >= o.dueDay) {
      s.orders = s.orders.filter((x) => x !== o);
      s.reputation = Math.max(0, s.reputation - 20);
      log(s, `${CHANNELS[o.channel].who}的订单过期没送到，口碑 -20。`, 'bad');
    }
  }
  for (const r of [...s.receivables]) {
    if (s.day >= r.dueDay) {
      earn(s, r.amount);
      s.receivables = s.receivables.filter((x) => x !== r);
      log(s, `${r.from}结账 ¥${r.amount.toLocaleString()}。`, 'good');
    }
  }

  // 6. 人手
  for (const p of s.staff) {
    if (p.awayDays > 0) {
      p.awayDays -= 1;
      if (p.awayDays === 0) log(s, `${p.name}回来上工了。`, 'good');
    }
  }
  const ap = apprentice(s);
  if (ap && masterPresent(s) && ap.awayDays <= 0) {
    ap.apprentice += 1;
    if (ap.apprentice >= APPRENTICE_GOAL) {
      ap.graduated = true;
      log(s, `${ap.name}出师了！以后顾伯不在，${ap.name}也能看曲。`, 'good');
      s.reputation += 30;
    }
  }

  // 7. 月结
  if (isMonthEnd(s.day)) monthEnd(s);

  // 存下今日小结
  const notes: LogEntry[] = s.log.filter((l) => l.day === s.day).slice(0, 12);
  s.lastSummary = { day: s.day, weather: w.type, retail: retail.revenue, notes };

  // 8. 进入下一天
  s.day += 1;
  s.weather.today = s.weather.upcoming.shift()!;
  s.weather.upcoming.push(genWeather(s.day + 3, rng, s.tutorial.active && s.day + 3 < 7));
  s.afternoonUsed = false;
  s.labor.temps = s.flags.tempsTomorrow ?? 0;
  if (s.labor.temps) {
    if (pay(s, s.labor.temps * COSTS.tempWorker)) log(s, `${s.labor.temps} 个临时工到了。`);
    else s.labor.temps = 0;
    delete s.flags.tempsTomorrow;
  }
  for (const v of s.vats) {
    v.turnedToday = false;
    if (w.type === 'storm') v.reinforced = false;
  }
  s.modifiers = s.modifiers.filter((m) => m.until >= s.day);
  computeLabor(s);
  morning(s, rng);
  s.rng = rng.state;
}

function morning(s: GameState, rng: Rng) {
  const t = termToday(s.day);
  if (t) log(s, `【${t.name}】${t.tip}`, 'info');
  if (s.tutorial.active && s.day === 3) {
    const v = s.vats[0];
    if (v.status === 'ferment' && v.batch) {
      v.batch.progress = 100;
      v.status = 'mature';
      log(s, `顾伯拍拍「${v.name}」：“到火候了，今天压了它。”`, 'good');
    }
  }
  // 订单
  const lv = repLevel(s.reputation);
  const hasSales = s.staff.some((p) => p.role === 'sales');
  for (const ch of ['grocery', 'restaurant', 'supermarket'] as const) {
    const c = CHANNELS[ch];
    const scripted = ch === 'grocery' && s.day === 5 && !s.flags.firstGrocery;
    let unlocked = lv >= c.minRep || (ch === 'grocery' && !!s.flags.firstGrocery);
    if (ch === 'supermarket') unlocked = s.facilities.bottling && !!s.flags.supermarket;
    const every = Math.round(c.every * (hasSales ? SALES.orderSpeedup : 1));
    const key = `lastOrder_${ch}`;
    if (scripted || (unlocked && s.day - (s.flags[key] ?? -99) >= every && !s.orders.some((o) => o.channel === ch))) {
      const o = makeOrder(s, ch, rng, scripted ? { scale: 0.7, note: '第一单' } : {});
      s.orders.push(o);
      s.flags[key] = s.day;
      if (scripted) s.flags.firstGrocery = 1;
      log(s, `${c.who}（${c.name}）来要货了，去「铺子」看看订单。`, 'good');
    }
  }
  rollEvents(s, rng);
  checkTutorial(s);
  if (s.day === 90) {
    s.notices.push({
      title: '九十天小结',
      text: `你守了恒丰酱园三个月。营收 ¥${Math.round(s.stats.revenue).toLocaleString()}，压榨 ${s.stats.pressed} 缸，坏了 ${s.stats.lost} 缸，口碑「${REP_NAMES[repLevel(s.reputation)]}」。好酱还在缸里慢慢长，往后会越来越好。`,
    });
  }
  if (s.day > 0 && s.day % DAYS_PER_YEAR === 0) {
    const e = computeEnding(s, false);
    if (s.flags.freePlay) {
      s.notices.push({ title: `第${dateOf(s.day - 1).year}年年终`, text: `这一年的走向：「${e.title}」，年度评分 ${Math.round(e.score)}。${e.text}` });
      s.flags.honored = 0;
    } else s.ending = e;
  }
}

function monthEnd(s: GameState) {
  const salaries = s.staff.reduce((a, p) => a + p.salary, 0);
  const upkeep = (Object.keys(s.facilities) as (keyof typeof FACILITIES)[]).reduce(
    (a, k) => a + (s.facilities[k] ? FACILITIES[k].upkeep : 0),
    0,
  );
  const interest = round(s.loan * LOAN.monthlyRate);
  pay(s, salaries + START.rent + upkeep + interest, true);
  const d = dateOf(s.day);
  const label = `第${d.year}年${d.month}月`;
  s.reports.push({ label, revenue: round(s.stats.monthRevenue), expense: round(s.stats.monthExpense), cashEnd: round(s.cash), rep: round(s.reputation) });
  log(s, `${label}月结：工资 ¥${salaries.toLocaleString()}、房租水电 ¥${START.rent.toLocaleString()}${upkeep ? `、设备 ¥${upkeep}` : ''}${interest ? `、利息 ¥${interest}` : ''}。账上 ¥${Math.round(s.cash).toLocaleString()}。`, s.cash < 0 ? 'bad' : 'info');
  s.notices.push({
    title: `${label} 月结`,
    text: `进账 ¥${Math.round(s.stats.monthRevenue).toLocaleString()}，支出 ¥${Math.round(s.stats.monthExpense).toLocaleString()}（含工资 ¥${salaries.toLocaleString()}）。账上 ¥${Math.round(s.cash).toLocaleString()}。`,
  });
  s.stats.monthRevenue = 0;
  s.stats.monthExpense = 0;

  if ((s.cash < -10000 && s.loan > 0) || (s.cash < 0 && s.loan > 0 && (s.flags.yearcardYear ?? 0) === d.year)) {
    s.ending = computeEnding(s, true);
    return;
  }
  if (s.cash < LOAN.threshold) s.pendingEvents.push({ id: 'cash_low' });
}

export { formatDate };
