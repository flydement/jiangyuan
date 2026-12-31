import { KOJI } from './config';
import { Rng, clamp, round } from './rng';
import type { DayWeather, KojiBatch, KojiGrade, KojiMode } from './types';

export const KOJI_MODE_NAMES: Record<KojiMode, string> = { vent: '开窗通风', normal: '照常', warm: '关窗保温' };

export function roomReading(w: DayWeather, mode: KojiMode, control: boolean): { temp: number; humidity: number } {
  if (control) return { temp: 31, humidity: 74 };
  const adj = { vent: [-4, -10], normal: [0, 0], warm: [3, 4] }[mode];
  return { temp: w.temp + 4 + adj[0], humidity: clamp(w.humidity + adj[1], 30, 99) }; // 曲料自身发热约 +4℃
}

export function readingVerdict(r: { temp: number; humidity: number }): string[] {
  const out: string[] = [];
  if (r.temp < KOJI.idealTemp[0]) out.push('偏凉，曲长得慢');
  if (r.temp > KOJI.idealTemp[1]) out.push(r.temp > 37 ? '太热，要烧曲' : '偏热');
  if (r.humidity < KOJI.idealHum[0]) out.push('偏干');
  if (r.humidity > KOJI.idealHum[1]) out.push(r.humidity > 88 ? '太潮，易霉' : '偏潮');
  return out;
}

export function kojiGradeOf(health: number): KojiGrade {
  if (health >= 75) return 'good';
  if (health >= 45) return 'ok';
  return 'bad';
}

export const KOJI_GRADE_NAMES: Record<KojiGrade, string> = { good: '好曲', ok: '一般', bad: '坏曲' };

export interface KojiDayResult {
  mishap: 'none' | 'caught' | 'hidden';
  becameReady: boolean;
}

export function simulateKojiDay(k: KojiBatch, w: DayWeather, mode: KojiMode, control: boolean, today: number, rng: Rng, craftLost = false): KojiDayResult {
  const res: KojiDayResult = { mishap: 'none', becameReady: false };
  if (k.ready) {
    k.readyDays += 1;
    if (k.readyDays > KOJI.staleAfter) k.health = clamp(k.health - 8, 0, 100); // 曲放老了
    return res;
  }
  const r = roomReading(w, mode, control);
  const [tLo, tHi] = KOJI.idealTemp;
  const [hLo, hHi] = KOJI.idealHum;
  let d = 0;
  if (r.temp >= tLo && r.temp <= tHi && r.humidity >= hLo && r.humidity <= hHi) d += 2;
  if (r.temp < tLo) d -= (tLo - r.temp) * 0.8;
  if (r.temp > tHi) d -= (r.temp - tHi) * 1.5 + (r.temp > 37 ? 6 : 0);
  if (r.humidity < hLo) d -= (hLo - r.humidity) * 0.4;
  if (r.humidity > hHi) d -= (r.humidity - hHi) * 0.8;

  const inspected = k.inspectedDay === today;
  let p = 0.06 + (r.humidity > 85 ? 0.08 : 0);
  if (control) p /= 2;
  if (craftLost) p *= 2;
  if (rng.chance(p)) {
    if (inspected) {
      d -= 4;
      res.mishap = 'caught';
    } else {
      d -= 15;
      res.mishap = 'hidden';
    }
  }
  k.health = round(clamp(k.health + d, 0, 100), 1);
  if (today - k.startDay + 1 >= k.duration) {
    k.ready = true;
    k.readyDays = 0;
    res.becameReady = true;
  }
  return res;
}
