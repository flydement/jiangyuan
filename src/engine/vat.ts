import { BASE_DAYS, BEANS, RISK_SPOIL, SALT, SEASON_SPEED } from './config';
import { Rng, clamp } from './rng';
import { isHot } from './weather';
import type { Batch, BeanId, DayWeather, Flavor, KojiGrade, SaltLevel, Season, Vat } from './types';

export function flavorScore(f: Flavor): number {
  return f.umami * 0.35 + f.aroma * 0.25 + f.body * 0.2 + f.color * 0.2;
}

export function batchScore(b: Batch): number {
  return flavorScore(b.flavor) - Math.max(0, b.risk - 30) * 0.25;
}

export function scoreToStars(score: number): number {
  if (score < 32) return 1;
  if (score < 45) return 2;
  if (score < 58) return 3;
  if (score < 72) return 4;
  return 5;
}

export function batchStars(b: Batch): number {
  const s = scoreToStars(batchScore(b));
  return b.kojiGrade === 'bad' ? Math.min(2, s) : s;
}

/** 老抽看重色泽与醇厚 */
export function darkStars(b: Batch): number {
  const f = b.flavor;
  const s = scoreToStars(f.body * 0.4 + f.color * 0.4 + f.umami * 0.2 - Math.max(0, b.risk - 30) * 0.25);
  return b.kojiGrade === 'bad' ? Math.min(2, s) : s;
}

export function newBatch(id: number, day: number, bean: BeanId, kojiGrade: KojiGrade, salt: SaltLevel, legendary = false): Batch {
  const b = BEANS[bean];
  const kojiBonus = kojiGrade === 'good' ? 10 : kojiGrade === 'bad' ? -6 : 0;
  const leg = legendary ? 5 : 0;
  return {
    id,
    bean,
    kojiGrade,
    salt,
    startDay: day,
    progress: 0,
    sunHours: 0,
    flavor: {
      umami: 10 + b.umami + kojiBonus + leg,
      aroma: 10 + b.aroma + kojiBonus + leg,
      body: 10 + leg,
      color: 12 + b.color,
    },
    risk: kojiGrade === 'bad' ? 15 : 5,
    matureDays: 0,
    turns: 0,
  };
}

export interface VatDayResult {
  gain: number;
  spoiled: boolean;
  cracked: boolean;
  becameMature: boolean;
  riskDelta: number;
}

export interface VatDayCtx {
  season: Season;
  shedProtects: boolean;
}

/**
 * 一口缸过一天。直接修改 vat；返回当天发生了什么。
 * 规则见设计文档 4.4：晴天翻缸促熟增香降风险；雨天须盖缸；高温加速但风险升；暴雨台风可能缸裂。
 */
export function simulateVatDay(vat: Vat, w: DayWeather, ctx: VatDayCtx, rng: Rng): VatDayResult {
  const res: VatDayResult = { gain: 0, spoiled: false, cracked: false, becameMature: false, riskDelta: 0 };
  const b = vat.batch;
  if (!b || (vat.status !== 'ferment' && vat.status !== 'mature')) return res;

  const salt = SALT[b.salt];
  const sheltered = vat.sheltered && ctx.shedProtects;
  const wet = w.type === 'rain' || w.type === 'storm';
  const protectedFromRain = vat.covered || sheltered;
  const open = !vat.covered;
  const turned = vat.turnedToday;
  const f = b.flavor;
  let risk = 0;
  let factor = 0;
  let sun = 0;

  if (w.type === 'sunny') {
    if (open) {
      factor = turned ? 1.5 : 1;
      sun = 8;
      risk += turned ? -4 : 1;
      f.aroma += 0.35 + (turned ? rng.range(0.8, 1.2) : 0);
      if (isHot(w)) {
        factor *= 1.5;
        risk += 2;
      }
    } else {
      risk += 1; // 晴天捂着盖，闷缸
    }
  } else if (w.type === 'cloudy') {
    if (open) {
      factor = turned ? 0.8 : 0.7;
      sun = 3;
      risk += turned ? -1 : 0.5;
      if (turned) f.aroma += 0.4;
    } else {
      risk -= 0.3;
    }
  } else if (wet) {
    if (!protectedFromRain) {
      // 预报没报雨的“阵雨”雨量小，风险减半
      const surprise = w.shown !== 'rain' && w.shown !== 'storm' ? 0.5 : 1;
      const base = w.type === 'storm' ? rng.range(35, 50) : rng.range(15, 30) * surprise;
      risk += base * salt.rainRisk;
      f.umami -= 2;
      factor = 0.2;
    }
    if (w.type === 'storm' && !sheltered) {
      const crackP = vat.reinforced ? 0 : vat.covered ? 0.08 : 0.2;
      if (rng.chance(crackP)) {
        res.cracked = true;
        return res;
      }
    }
  }

  risk += salt.dailyRisk;
  const speed = (100 / BASE_DAYS) * SEASON_SPEED[ctx.season] * salt.speed * factor;

  if (vat.status === 'ferment') {
    const gain = speed;
    b.progress = Math.min(100, b.progress + gain);
    res.gain = gain;
    const kojiMult = b.kojiGrade === 'good' ? 1.15 : b.kojiGrade === 'bad' ? 0.75 : 1;
    f.umami += gain * 0.5 * kojiMult * salt.umami;
    f.body += 0.3 * (ctx.season === 'winter' ? 0.6 : 1);
    f.color += sun === 8 ? 0.8 : sun === 3 ? 0.25 : 0;
    if (b.progress >= 100) {
      vat.status = 'mature';
      res.becameMature = true;
    }
  } else if (vat.status === 'mature') {
    b.matureDays += 1;
    f.body += 0.5;
    if (sun) f.color += sun === 8 ? 1.2 : 0.4;
    if (open) risk += 0.3;
    if (b.matureDays > 40) f.umami -= 0.4; // 过晒
  }

  b.sunHours += sun;
  for (const k of ['umami', 'aroma', 'body', 'color'] as const) f[k] = clamp(f[k], 0, 100);
  const before = b.risk;
  b.risk = clamp(b.risk + risk, 0, 100);
  res.riskDelta = b.risk - before;

  if (b.risk > RISK_SPOIL) {
    const p = 0.15 + (b.risk - RISK_SPOIL) * 0.015;
    if (rng.chance(p)) res.spoiled = true;
  }
  return res;
}

export function emptyVat(vat: Vat) {
  vat.status = 'empty';
  vat.batch = null;
  vat.covered = false;
  vat.reinforced = false;
  vat.turnedToday = false;
}

export const isActive = (v: Vat) => v.status === 'ferment' || v.status === 'mature';

/** 估算还要多少天成熟（按季节速度和一般天气折算，仅供参考） */
export function etaDays(b: Batch, today: number, seasonAt: (day: number) => Season): number {
  let p = b.progress;
  let d = 0;
  while (p < 100 && d < 720) {
    p += (100 / BASE_DAYS) * SEASON_SPEED[seasonAt(today + d)] * SALT[b.salt].speed * 0.85;
    d++;
  }
  return d;
}
