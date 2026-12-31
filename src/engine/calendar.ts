import type { Season } from './types';

export const DAYS_PER_MONTH = 30;
export const DAYS_PER_YEAR = 360;

export interface GameDate {
  year: number;
  month: number;
  day: number;
}

/** 第 0 天 = 第 1 年 3 月 1 日 */
export function dateOf(dayIndex: number): GameDate {
  const year = Math.floor(dayIndex / DAYS_PER_YEAR) + 1;
  const doy = dayIndex % DAYS_PER_YEAR;
  const mi = Math.floor(doy / DAYS_PER_MONTH);
  return { year, month: ((2 + mi) % 12) + 1, day: (doy % DAYS_PER_MONTH) + 1 };
}

export function seasonOfMonth(month: number): Season {
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

export const seasonOf = (dayIndex: number) => seasonOfMonth(dateOf(dayIndex).month);

export function formatDate(dayIndex: number): string {
  const d = dateOf(dayIndex);
  return `第${d.year}年 ${d.month}月${d.day}日`;
}

export const isMonthEnd = (dayIndex: number) => dayIndex % DAYS_PER_MONTH === DAYS_PER_MONTH - 1;
export const isMarketDay = (dayIndex: number) => dateOf(dayIndex).day % 5 === 0;

export interface SolarTerm {
  name: string;
  month: number;
  day: number;
  tip: string;
}

export const SOLAR_TERMS: SolarTerm[] = [
  { name: '立春', month: 2, day: 4, tip: '天气回暖，备豆检修，准备开春制曲。' },
  { name: '惊蛰', month: 3, day: 6, tip: '春雷动，回南天要来，曲房防潮。' },
  { name: '清明', month: 4, day: 5, tip: '雨纷纷，晴天抓紧开盖翻缸。' },
  { name: '立夏', month: 5, day: 6, tip: '温度上来，发酵加快，下缸好时候。' },
  { name: '芒种', month: 6, day: 6, tip: '入梅了，连阴雨多，勤看天勤盖缸。' },
  { name: '夏至', month: 6, day: 21, tip: '梅雨正盛，曲房开窗通风，防生花。' },
  { name: '大暑', month: 7, day: 23, tip: '一年最热，发酵快风险也高；台风季开始。' },
  { name: '立秋', month: 8, day: 8, tip: '暑气未消，台风多，提前加固缸盖。' },
  { name: '白露', month: 9, day: 8, tip: '秋高气爽，晒酱黄金期，产香上色。' },
  { name: '秋分', month: 9, day: 23, tip: '大批成熟，抓紧压榨复晒。' },
  { name: '霜降', month: 10, day: 23, tip: '昼夜温差大，酱香最足；备冬藏。' },
  { name: '冬至', month: 12, day: 22, tip: '发酵近乎停滞，冬藏后熟，做礼盒、修设备。' },
];

const ordinal = (m: number, d: number) => ((m + 12 - 3) % 12) * 30 + d; // 以 3 月为年首

export function currentTerm(dayIndex: number): SolarTerm {
  const { month, day } = dateOf(dayIndex);
  const now = ordinal(month, day);
  let best = SOLAR_TERMS[0];
  let bestOrd = -Infinity;
  for (const t of SOLAR_TERMS) {
    const o = ordinal(t.month, t.day);
    if (o <= now && o > bestOrd) {
      best = t;
      bestOrd = o;
    }
  }
  if (bestOrd === -Infinity) {
    // 3 月 1—5 日：仍属上一年的立春
    return SOLAR_TERMS[0];
  }
  return best;
}

export function termToday(dayIndex: number): SolarTerm | null {
  const { month, day } = dateOf(dayIndex);
  return SOLAR_TERMS.find((t) => t.month === month && t.day === day) ?? null;
}

export function isPlumRain(dayIndex: number): boolean {
  const { month, day } = dateOf(dayIndex);
  return (month === 6 && day >= 6) || (month === 7 && day <= 10);
}
