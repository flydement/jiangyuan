import { CELLAR, CHANNELS, COSTS, ESHOP, LABELS, LABEL_CHANGE_COST, FACILITIES, GIFT, HIRE, KOJI, SALES, SUPERMARKET_FEE, LABOR_COST, PRODUCTS, QUALITY_MULT, SALT, SHED_COVERS, YARD_LEVELS, YIELD } from './config';
import { endDay } from './day';
import { EVENTS } from './events';
import { addStock, canFulfil, hasMod, repLevel, stockOf, takeStock } from './market';
import { kojiGradeOf } from './koji';
import { round } from './rng';
import { rainChance } from './weather';
import { seasonOf } from './calendar';
import { canInspect, laborLeft, log, masterPresent, pay, useLabor, withRng } from './state';
import { checkTutorial } from './tutorial';
import { checkAchievements } from './achievements';
import type { BeanId, FacilityId, LabelStyle, GameState, KojiMode, PriceTier, ProductId, SaltLevel, Vat } from './types';
import { BEANS } from './config';
import { batchStars, emptyVat, isActive, newBatch } from './vat';

export type Action =
  | { type: 'turn'; vatId: number; hand?: boolean }
  | { type: 'greet' }
  | { type: 'openEshop' }
  | { type: 'setLabel'; style: LabelStyle; color: string; motto: string }
  | { type: 'turnAll' }
  | { type: 'cover'; vatId: number }
  | { type: 'uncover'; vatId: number }
  | { type: 'coverAll' }
  | { type: 'uncoverAll' }
  | { type: 'reinforce'; vatId: number }
  | { type: 'reinforceAll' }
  | { type: 'routine' }
  | { type: 'repair'; vatId: number }
  | { type: 'buyVat' }
  | { type: 'renameVat'; vatId: number; name: string }
  | { type: 'startKoji'; bean: BeanId; count: number }
  | { type: 'setKojiMode'; mode: KojiMode }
  | { type: 'inspectKoji'; bonus?: number }
  | { type: 'pitch'; kojiId: number; vatId: number; salt: SaltLevel }
  | { type: 'press'; vatId: number }
  | { type: 'startPickle' }
  | { type: 'sellDregs' }
  | { type: 'setPrice'; product: ProductId; tier: PriceTier }
  | { type: 'acceptOrder'; id: number }
  | { type: 'declineOrder'; id: number }
  | { type: 'afternoon'; act: 'hawk' | 'learn' | 'visit' | 'rest' | 'live' }
  | { type: 'deliver'; id: number }
  | { type: 'hireTemp' }
  | { type: 'apprentice'; staffId: string }
  | { type: 'hire' }
  | { type: 'hireSales' }
  | { type: 'packGift'; boxes: number }
  | { type: 'cellarIn'; qty: number }
  | { type: 'enterSupermarket' }
  | { type: 'continueGame' }
  | { type: 'fire'; staffId: string }
  | { type: 'build'; id: FacilityId }
  | { type: 'upgradeYard' }
  | { type: 'repayLoan' }
  | { type: 'chooseEvent'; index: number }
  | { type: 'dismissNotice' }
  | { type: 'viewVat' }
  | { type: 'skipTutorial' }
  | { type: 'endDay' };

export interface ActionResult {
  ok: boolean;
  msg?: string;
}

const vatOf = (s: GameState, id: number) => s.vats.find((v) => v.id === id);
const fail = (msg: string): ActionResult => ({ ok: false, msg });
const OK: ActionResult = { ok: true };

function turn(s: GameState, v: Vat): ActionResult {
  if (!isActive(v)) return fail('这口缸里没有酱。');
  if (v.covered) return fail('先开盖才能翻缸。');
  if (v.turnedToday) return fail('今天已经翻过了。');
  if (!useLabor(s, LABOR_COST.turn)) return fail('今天没有人手了。');
  v.turnedToday = true;
  if (v.batch) v.batch.turns += 1;
  s.stats.turns += 1;
  return OK;
}

function cover(s: GameState, v: Vat): ActionResult {
  if (v.covered) return fail('已经盖着了。');
  if (v.status === 'broken') return fail('破缸不用盖。');
  if (!useLabor(s, LABOR_COST.cover)) return fail('今天没有人手了。');
  v.covered = true;
  s.stats.covers += 1;
  return OK;
}

function reinforce(s: GameState, v: Vat): ActionResult {
  if (!isActive(v)) return fail('空缸不用加固。');
  if (v.reinforced) return fail('已经加固过。');
  if (!useLabor(s, LABOR_COST.reinforce)) return fail('今天没有人手了。');
  v.reinforced = true;
  if (!v.covered) {
    v.covered = true;
    s.stats.covers += 1;
  }
  return OK;
}

/** 按风险从高到低批量处理，人手用完为止 */
function batchDo(s: GameState, list: Vat[], fn: (v: Vat) => ActionResult): ActionResult {
  const sorted = [...list].sort((a, b) => (b.batch?.risk ?? 0) - (a.batch?.risk ?? 0));
  let n = 0;
  for (const v of sorted) {
    if (laborLeft(s) <= 0) break;
    if (fn(v).ok) n++;
  }
  const rest = list.length - n;
  if (!n && list.length) return fail('今天没有人手了。');
  return { ok: true, msg: `处理了 ${n} 口缸${rest > 0 ? `，还剩 ${rest} 口没顾上` : ''}。` };
}

const needsCover = (s: GameState, v: Vat) => isActive(v) && !v.covered && !(v.sheltered && s.facilities.shed);

export function reduce(s: GameState, a: Action): ActionResult {
  if (s.ending && a.type !== 'dismissNotice' && a.type !== 'continueGame') return fail('这一局已经结束了。');
  const res = apply(s, a);
  if (res.ok) {
    checkTutorial(s);
    for (const ach of checkAchievements(s)) log(s, `成就达成 ${ach.icon}「${ach.name}」：${ach.desc}。`, 'good');
  }
  return res;
}

function apply(s: GameState, a: Action): ActionResult {
  switch (a.type) {
    case 'turn': {
      const v = vatOf(s, a.vatId);
      if (!v) return fail('没有这口缸');
      const r = turn(s, v);
      if (r.ok && a.hand && v.batch) {
        // 亲手翻缸：手感好，多出一点香
        v.batch.flavor.aroma = Math.min(100, v.batch.flavor.aroma + 0.8);
        return { ok: true, msg: '你亲手翻了一遍，酱香扑鼻。香 +0.8' };
      }
      return r;
    }
    case 'openEshop': {
      if (s.flags.eshop) return fail('网店已经开了。');
      if (!s.facilities.bottling) return fail('网店要瓶装货，先建灌装线。');
      if (repLevel(s.reputation) < ESHOP.minRep) return fail('口碑还不够，开了也没人买。');
      if (!pay(s, ESHOP.setup)) return fail('开店钱不够。');
      s.flags.eshop = 1;
      log(s, `恒丰酱园网店开张！每天按零售价 85% 卖，平台 ${ESHOP.payDays} 天回款。下午可以“直播带货”。`, 'good');
      return OK;
    }
    case 'setLabel': {
      const motto = a.motto.trim().slice(0, 10) || '晒足一百八十天';
      if (!/^#[0-9a-f]{6}$/i.test(a.color)) return fail('颜色不对。');
      const styleChanged = a.style !== s.label.style;
      if (styleChanged && !pay(s, LABEL_CHANGE_COST)) return fail(`换标设计费 ¥${LABEL_CHANGE_COST}，钱不够。`);
      s.label = { style: a.style, color: a.color, motto };
      if (styleChanged) log(s, `瓶贴换成「${LABELS[a.style].name}」。`, 'good');
      return { ok: true, msg: styleChanged ? `换成${LABELS[a.style].name}，${LABELS[a.style].desc}。` : '瓶贴改好了。' };
    }
    case 'greet': {
      if (s.flags.greetDay !== s.day) {
        s.flags.greetDay = s.day;
        s.flags.greetCount = 0;
      }
      if (s.flags.greetCount >= 3) return fail('街坊都打过招呼了。');
      s.flags.greetCount += 1;
      s.reputation += 1;
      const lines = ['“恒丰的酱油，还是老味道！”', '“今天晒得好，闻着就香。”', '“给我留两斤头抽啊。”', '“顾伯身子还硬朗吧？”'];
      return { ok: true, msg: `${lines[(s.day + s.flags.greetCount) % lines.length]} 口碑 +1` };
    }
    case 'turnAll':
      return batchDo(s, s.vats.filter((v) => isActive(v) && !v.covered && !v.turnedToday), (v) => turn(s, v));
    case 'cover': {
      const v = vatOf(s, a.vatId);
      return v ? cover(s, v) : fail('没有这口缸');
    }
    case 'uncover': {
      const v = vatOf(s, a.vatId);
      if (!v || !v.covered) return fail('没盖着。');
      v.covered = false;
      v.reinforced = false;
      return OK;
    }
    case 'coverAll':
      return batchDo(s, s.vats.filter((v) => needsCover(s, v)), (v) => cover(s, v));
    case 'uncoverAll': {
      s.vats.forEach((v) => {
        if (v.covered) {
          v.covered = false;
          v.reinforced = false;
        }
      });
      return OK;
    }
    case 'reinforce': {
      const v = vatOf(s, a.vatId);
      return v ? reinforce(s, v) : fail('没有这口缸');
    }
    case 'reinforceAll':
      return batchDo(s, s.vats.filter((v) => isActive(v) && !v.reinforced && !(v.sheltered && s.facilities.shed)), (v) => reinforce(s, v));
    case 'routine': {
      // 老规矩：雨大就盖，否则开盖翻缸
      const w = s.weather.today;
      const chance = rainChance(w.shown, s.day);
      if (w.shown === 'storm' || s.weather.upcoming[0]?.shown === 'storm') return apply(s, { type: 'reinforceAll' });
      if (chance >= 50) return apply(s, { type: 'coverAll' });
      apply(s, { type: 'uncoverAll' });
      return apply(s, { type: 'turnAll' });
    }
    case 'repair': {
      const v = vatOf(s, a.vatId);
      if (!v || v.status !== 'broken') return fail('这口缸是好的。');
      if (s.cash < COSTS.repairVat) return fail('钱不够。');
      if (!useLabor(s, LABOR_COST.repair)) return fail('今天没有人手了。');
      pay(s, COSTS.repairVat);
      v.status = 'empty';
      s.flags.repaired = 1;
      log(s, `修好了「${v.name}」。`, 'good');
      withRng(s, (r) => {
        if (!s.flags.oldVatFound && s.day > 3 && r.chance(0.12)) {
          s.flags.oldVatFound = 1;
          s.pendingEvents.push({ id: 'old_vat', data: { vat: v.id } });
        }
      });
      return OK;
    }
    case 'buyVat': {
      const max = YARD_LEVELS[s.yardLevel].maxVats;
      if (s.vats.length >= max) return fail(`晒场只摆得下 ${max} 口缸，先扩园。`);
      if (!pay(s, COSTS.newVat)) return fail('钱不够。');
      const id = Math.max(...s.vats.map((v) => v.id)) + 1;
      s.vats.push({ id, name: `${id}号缸`, status: 'empty', covered: false, reinforced: false, sheltered: false, turnedToday: false, legendary: false, batch: null });
      log(s, `添了一口新缸（${id}号）。`);
      return OK;
    }
    case 'renameVat': {
      const v = vatOf(s, a.vatId);
      const name = a.name.trim().slice(0, 8);
      if (!v || !name) return fail('名字不能为空。');
      v.name = name;
      return OK;
    }
    case 'startKoji': {
      const room = s.koji.batches.length;
      const count = Math.max(1, Math.min(a.count, s.koji.capacity - room));
      if (room >= s.koji.capacity) return fail('曲房满了。');
      const bean = BEANS[a.bean];
      const beanCost = bean.cost * (hasMod(s, 'beanUp') ? 1.2 : 1);
      let prepaid = 0;
      if (a.bean === 'local' && s.flags.beanStock) prepaid = Math.min(count, s.flags.beanStock);
      const cost = round(beanCost * (count - prepaid) + COSTS.kojiOther * count);
      if (s.cash < cost) return fail(`钱不够（要 ¥${cost}）。`);
      if (laborLeft(s) < count * LABOR_COST.koji) return fail('人手不够。');
      useLabor(s, count * LABOR_COST.koji);
      pay(s, cost);
      if (prepaid) s.flags.beanStock -= prepaid;
      withRng(s, (r) => {
        for (let i = 0; i < count; i++) {
          const health = 72 + bean.health + (s.flags.guildHelp ? 20 : 0) + r.range(-4, 4);
          s.koji.batches.push({
            id: s.nextId++,
            bean: a.bean,
            startDay: s.day,
            duration: r.int(KOJI.minDays, KOJI.maxDays),
            health: round(Math.min(100, health), 1),
            inspectedDay: -1,
            lastSeenHealth: null,
            ready: false,
            readyDays: 0,
          });
        }
      });
      if (s.flags.guildHelp) delete s.flags.guildHelp;
      s.stats.kojiMade += count;
      log(s, `蒸豆拌粉，${count} 批${bean.name}进了曲房（¥${cost}）。`);
      return OK;
    }
    case 'setKojiMode':
      s.koji.mode = a.mode;
      return OK;
    case 'inspectKoji': {
      const list = s.koji.batches.filter((k) => !k.ready);
      if (!list.length) return fail('曲房里没有在做的曲。');
      if (list.every((k) => k.inspectedDay === s.day)) return fail('今天看过了。');
      if (!canInspect(s)) return fail(masterPresent(s) ? '顾伯今天的工分用完了。' : '顾伯不在，没人会看曲。');
      useLabor(s, LABOR_COST.inspect, true);
      const bonus = Math.max(0, Math.min(4, a.bonus ?? 0));
      for (const k of list) {
        k.inspectedDay = s.day;
        k.health = Math.min(100, k.health + 3 + bonus);
        k.lastSeenHealth = k.health;
      }
      return { ok: true, msg: bonus >= 3 ? '杂菌挑得干干净净，顾伯点头。' : '看过曲了，曲质看得见了。' };
    }
    case 'pitch': {
      const k = s.koji.batches.find((x) => x.id === a.kojiId);
      const v = vatOf(s, a.vatId);
      if (!k || !k.ready) return fail('曲还没好。');
      if (!v || v.status !== 'empty') return fail('要选一口空缸。');
      if (!useLabor(s, LABOR_COST.pitch)) return fail('今天没有人手了。');
      const grade = kojiGradeOf(k.health);
      v.batch = newBatch(s.nextId++, s.day, k.bean, grade, a.salt, v.legendary);
      v.status = 'ferment';
      v.covered = false;
      s.koji.batches = s.koji.batches.filter((x) => x !== k);
      if (grade === 'bad') s.stats.failStreak += 1;
      else s.stats.failStreak = 0;
      log(s, `「${v.name}」下缸：${BEANS[k.bean].name}、${SALT[a.salt].name}盐水，曲质${grade === 'good' ? '好' : grade === 'ok' ? '一般' : '差'}。`, grade === 'bad' ? 'warn' : 'good');
      return OK;
    }
    case 'press': {
      const v = vatOf(s, a.vatId);
      if (!v || v.status !== 'mature' || !v.batch) return fail('还没熟，急不得。');
      const cost = s.facilities.pressRoom ? 1 : LABOR_COST.press;
      if (!useLabor(s, cost)) return fail(`压榨要 ${cost} 个工分。`);
      const b = v.batch;
      const stars = batchStars(b);
      const mult = (s.facilities.pressRoom ? 1.08 : 1) * (1 - b.risk / 250);
      const prem = round(YIELD.premium * mult);
      const light = round(YIELD.light * mult);
      addStock(s, 'premium', prem, stars);
      addStock(s, 'light', light, stars);
      b.pressedStars = stars;
      const season = seasonOf(s.day);
      s.resun.push({ id: s.nextId++, vatName: v.name, startDay: s.day, need: season === 'winter' ? 30 : season === 'summer' ? 15 : 20, done: 0, batch: structuredClone(b) });
      emptyVat(v);
      s.stats.pressed += 1;
      s.stats.failStreak = 0;
      log(s, `压榨「${v.name}」：头抽 ${prem} 斤、生抽 ${light} 斤，${stars} 星。余料移到复晒区晒老抽，缸空出来了。`, 'good');
      return { ok: true, msg: `${stars} 星！头抽 ${prem} 斤、生抽 ${light} 斤` };
    }
    case 'startPickle': {
      if (s.dregs < YIELD.pickleDregs) return fail(`要 ${YIELD.pickleDregs} 斤酱渣。`);
      if (s.pickles.length >= YIELD.pickleCapacity) return fail('酱菜坛都满了。');
      if (s.cash < COSTS.pickleVeg) return fail('钱不够买菜。');
      if (!useLabor(s, LABOR_COST.pickle)) return fail('今天没有人手了。');
      pay(s, COSTS.pickleVeg);
      s.dregs -= YIELD.pickleDregs;
      s.pickles.push({ id: s.nextId++, startDay: s.day, days: YIELD.pickleDays });
      log(s, `腌了一坛酱菜，${YIELD.pickleDays} 天后出坛。`);
      return OK;
    }
    case 'sellDregs': {
      if (!s.dregs) return fail('没有酱渣。');
      const amt = round(s.dregs * COSTS.dregsPrice);
      s.cash += amt;
      s.stats.revenue += amt;
      s.stats.monthRevenue += amt;
      log(s, `${s.dregs} 斤酱渣卖给饲料厂，¥${amt}。`);
      s.dregs = 0;
      return OK;
    }
    case 'setPrice':
      s.pricing[a.product] = a.tier;
      return OK;
    case 'acceptOrder': {
      const o = s.orders.find((x) => x.id === a.id);
      if (!o || o.status !== 'offer') return fail('订单没了。');
      o.status = 'accepted';
      return { ok: true, msg: `接下了，${o.dueDay - s.day} 天内送到。` };
    }
    case 'declineOrder':
      s.orders = s.orders.filter((x) => x.id !== a.id);
      return OK;
    case 'deliver': {
      const sales = s.staff.find((p) => p.role === 'sales' && p.awayDays <= 0);
      if (s.afternoonUsed && !sales) return fail('今天下午已经安排了。');
      const o = s.orders.find((x) => x.id === a.id);
      if (!o || o.status !== 'accepted') return fail('先接单。');
      if (!canFulfil(s, o)) return fail(`货不够（要 ${o.minStars} 星以上）。`);
      let amount = 0;
      for (const [p, q] of Object.entries(o.items) as [ProductId, number][]) {
        const taken = takeStock(s, p, q, o.minStars);
        taken.forEach((t, i) => (amount += t * PRODUCTS[p].factory * QUALITY_MULT[i] * o.priceMult));
        s.stats.soldQty += q;
        s.stats.soldStarSum += taken.reduce((acc, t, i) => acc + t * (i + 1), 0);
      }
      amount = round(amount);
      const c = CHANNELS[o.channel];
      s.receivables.push({ id: s.nextId++, from: c.who, amount, dueDay: s.day + o.payDays });
      s.orders = s.orders.filter((x) => x !== o);
      if (sales) pay(s, round(amount * SALES.commission), true);
      else s.afternoonUsed = true;
      s.stats.delivered += 1;
      s.reputation += o.channel === 'restaurant' ? 25 : o.channel === 'supermarket' ? 30 : 12;
      log(s, `${sales ? `${sales.name}去` : ''}给${c.who}送了货，¥${amount.toLocaleString()}，${o.payDays} 天后结账。`, 'good');
      return OK;
    }
    case 'afternoon': {
      if (s.afternoonUsed) return fail('今天下午已经安排了。');
      s.afternoonUsed = true;
      if (a.act === 'hawk') {
        s.flags.hawkDay = s.day;
        s.flags.hawked = 1;
        s.reputation += 2;
        return { ok: true, msg: '你站在门口吆喝：“恒丰老酱油，自带瓶打！”' };
      }
      if (a.act === 'live') {
        if (!s.flags.eshop) {
          s.afternoonUsed = false;
          return fail('还没开网店。');
        }
        s.flags.liveDay = s.day;
        s.reputation += 3;
        return { ok: true, msg: '你在晒场架起手机直播：“家人们看，这就是晒了一百八十天的酱！”今天网店销量 ×3' };
      }
      if (a.act === 'learn') {
        if (!masterPresent(s)) {
          s.afternoonUsed = false;
          return fail('顾伯不在。');
        }
        s.playerCraft += 1;
        const msg = s.playerCraft === 20 ? '你学会了看曲！以后顾伯不在你也能看。' : `跟顾伯学艺（${s.playerCraft}/20）。`;
        return { ok: true, msg };
      }
      if (a.act === 'visit') {
        s.reputation += 6;
        return { ok: true, msg: '在镇上转了一圈，给几家老主顾送了小样。' };
      }
      return { ok: true, msg: '歇了一下午。' };
    }
    case 'hireTemp': {
      if (s.labor.temps >= COSTS.maxTempsPerDay) return fail('今天找不到更多临时工了。');
      if (!pay(s, COSTS.tempWorker)) return fail('钱不够。');
      s.labor.temps += 1;
      s.labor.pool += COSTS.tempWorkerPoints;
      return OK;
    }
    case 'apprentice': {
      const p = s.staff.find((x) => x.id === a.staffId);
      if (!p || p.role !== 'helper') return fail('只有帮工能拜师。');
      if (s.staff.some((x) => x.apprentice >= 0 && !x.graduated)) return fail('顾伯一次只带一个徒弟。');
      if (p.graduated) return fail('已经出师了。');
      p.apprentice = 0;
      log(s, `${p.name}给顾伯敬了茶，拜师学艺。顾伯每天要分出 1 个工分带徒。`, 'good');
      return OK;
    }
    case 'hire': {
      const helpers = s.staff.filter((p) => p.role === 'helper');
      if (helpers.length >= HIRE.max) return fail('人够多了。');
      const used = new Set(s.staff.map((p) => p.name));
      const name = HIRE.names.find((n) => !used.has(n)) ?? `帮工${helpers.length + 1}`;
      s.staff.push({ id: `h${s.nextId++}`, name, role: 'helper', salary: HIRE.salary, points: HIRE.points, awayDays: 1, apprentice: -1, graduated: false });
      log(s, `招了帮工${name}，明天上工，月薪 ¥${HIRE.salary.toLocaleString()}。`, 'good');
      return OK;
    }
    case 'hireSales': {
      if (s.staff.some((p) => p.role === 'sales')) return fail('已经有销售了。');
      if (repLevel(s.reputation) < 2) return fail('口碑到「镇上有名」才请得动老周。');
      s.staff.push({ id: 'zhou', name: SALES.name, role: 'sales', salary: SALES.salary, points: 0, awayDays: 0, apprentice: -1, graduated: false });
      log(s, `请来销售${SALES.name}：订单来得更勤，送货不用你跑，提成 2%。`, 'good');
      return OK;
    }
    case 'packGift': {
      const boxes = Math.floor(a.boxes);
      if (boxes < 1) return fail('至少一盒。');
      const need = boxes * GIFT.premiumPerBox;
      if (stockOf(s, 'premium', GIFT.minStars) < need) return fail(`要 ${need} 斤 ${GIFT.minStars} 星以上头抽。`);
      if (!pay(s, boxes * GIFT.boxCost)) return fail('钱不够买礼盒。');
      const taken = takeStock(s, 'premium', need, GIFT.minStars);
      let left = boxes;
      for (let i = 4; i >= 0 && left > 0; i--) {
        const b = Math.min(left, Math.floor(taken[i] / GIFT.premiumPerBox));
        if (b) addStock(s, 'gift', b, i + 1);
        left -= b;
      }
      if (left > 0) addStock(s, 'gift', left, GIFT.minStars);
      log(s, `包了 ${boxes} 盒头抽礼盒。`, 'good');
      return OK;
    }
    case 'cellarIn': {
      if (!s.facilities.cellar) return fail('还没有陈酿窖。');
      const qty = Math.floor(a.qty);
      const used = s.cellar.reduce((x, l) => x + l.qty, 0);
      if (qty < 10) return fail('至少 10 斤。');
      if (used + qty > CELLAR.capacity) return fail(`窖里只剩 ${CELLAR.capacity - used} 斤的位置。`);
      if (stockOf(s, 'light', CELLAR.minStars) < qty) return fail(`要 ${CELLAR.minStars} 星以上生抽 ${qty} 斤。`);
      const taken = takeStock(s, 'light', qty, CELLAR.minStars);
      taken.forEach((t, i) => t && s.cellar.push({ id: s.nextId++, qty: t, stars: i + 1, startDay: s.day }));
      log(s, `${qty} 斤生抽入窖，${CELLAR.days} 天后开坛。`);
      return OK;
    }
    case 'enterSupermarket': {
      if (!s.facilities.bottling) return fail('先建灌装线。');
      if (s.flags.supermarket) return fail('已经进场了。');
      if (repLevel(s.reputation) < CHANNELS.supermarket.minRep) return fail('口碑还不够，商超不收。');
      if (!pay(s, SUPERMARKET_FEE)) return fail('条码费不够。');
      s.flags.supermarket = 1;
      log(s, `交了条码费 ¥${SUPERMARKET_FEE.toLocaleString()}，恒丰酱油上了府城商超的货架。账期 60 天。`, 'good');
      return OK;
    }
    case 'continueGame': {
      if (!s.ending || s.ending.id === 'closed') return fail('不能继续。');
      s.ending = null;
      s.flags.freePlay = 1;
      log(s, '恒丰酱园继续开门，新的一年开始了。', 'good');
      return OK;
    }
    case 'fire': {
      const p = s.staff.find((x) => x.id === a.staffId);
      if (!p || p.role === 'master') return fail('不能辞退。');
      if (['kun', 'lan'].includes(p.id)) return fail(`${p.name}是老伙计，顾伯不答应。`);
      s.staff = s.staff.filter((x) => x !== p);
      s.reputation = Math.max(0, s.reputation - 5);
      log(s, `${p.name}结了工钱走了。`);
      return OK;
    }
    case 'build': {
      const f = FACILITIES[a.id];
      if (s.facilities[a.id]) return fail('已经有了。');
      if (s.yardLevel + 1 < f.minYard) return fail('酱园等级不够。');
      if (!pay(s, f.cost)) return fail('钱不够。');
      s.facilities[a.id] = true;
      if (a.id === 'shed') s.vats.slice(0, SHED_COVERS).forEach((v) => (v.sheltered = true));
      if (a.id === 'kojiControl' && (s.flags.tradition ?? 0) > 0) log(s, '顾伯看着新装的控温器，半天没说话。', 'warn');
      log(s, `建好了${f.name}。`, 'good');
      return OK;
    }
    case 'upgradeYard': {
      const next = YARD_LEVELS[s.yardLevel + 1];
      if (!next) return fail('已经是最高等级。');
      if (repLevel(s.reputation) < next.minRep) return fail('口碑还不够。');
      if (!pay(s, next.cost)) return fail('钱不够。');
      s.yardLevel += 1;
      s.koji.capacity = Math.max(s.koji.capacity, next.koji);
      log(s, `酱园升级为「${next.name}」，晒场能摆 ${next.maxVats} 口缸。`, 'good');
      return OK;
    }
    case 'repayLoan': {
      if (!s.loan) return fail('没有贷款。');
      if (!pay(s, s.loan)) return fail('钱不够还。');
      log(s, `还清信用社贷款 ¥${s.loan.toLocaleString()}。`, 'good');
      s.loan = 0;
      return OK;
    }
    case 'chooseEvent': {
      const e = s.pendingEvents[0];
      if (!e) return fail('没有事件。');
      const def = EVENTS[e.id];
      const choice = def?.choices(s, e)[a.index];
      if (!choice || choice.disabled) return fail(choice?.disabled ?? '不能选这个。');
      s.pendingEvents.shift();
      const text = withRng(s, (r) => choice.apply(s, r));
      log(s, `${def.title}：${text}`, 'info');
      return { ok: true, msg: text };
    }
    case 'dismissNotice':
      s.notices.shift();
      return OK;
    case 'viewVat':
      s.flags.viewedVat = 1;
      return OK;
    case 'skipTutorial':
      s.tutorial.active = false;
      return OK;
    case 'endDay':
      if (s.pendingEvents.length) return fail('先处理眼前的事。');
      endDay(s);
      return OK;
  }
}

export function gameReducer(state: GameState, a: Action): { state: GameState; result: ActionResult } {
  const s = structuredClone(state);
  const result = reduce(s, a);
  return { state: result.ok ? s : state, result };
}
