import { dateOf, isPlumRain, seasonOf } from './calendar';
import { PLUM_RAIN_TABLE, RAIN_CHANCE, SEASON_NAMES, TEMP_RANGE, WEATHER_NAMES, WEATHER_TABLE } from './config';
import { Rng, clamp, round } from './rng';
import type { DayWeather, WeatherType } from './types';

const TYPES: WeatherType[] = ['sunny', 'cloudy', 'rain', 'storm'];

/** 新手引导前 7 天的固定天气：第 3 天必下雨 */
export const TUTORIAL_WEATHER: WeatherType[] = ['sunny', 'sunny', 'rain', 'cloudy', 'sunny', 'sunny', 'cloudy'];

function weightsFor(dayIndex: number): number[] {
  if (isPlumRain(dayIndex)) return [...PLUM_RAIN_TABLE];
  const season = seasonOf(dayIndex);
  const w = [...WEATHER_TABLE[season]];
  if (season === 'summer' && dateOf(dayIndex).month === 6) {
    // 6 月台风少，多出的概率归雨
    w[2] += w[3] - 0.03;
    w[3] = 0.03;
  }
  return w;
}

export function genWeather(dayIndex: number, rng: Rng, tutorial = false): DayWeather {
  const forced = tutorial ? TUTORIAL_WEATHER[dayIndex] : undefined;
  const type = forced ?? rng.weighted(TYPES, weightsFor(dayIndex));
  const season = seasonOf(dayIndex);
  const [lo, hi] = TEMP_RANGE[season];
  const typeTemp = { sunny: 2, cloudy: 0, rain: -3, storm: -4 }[type];
  const temp = round(rng.range(lo, hi) + typeTemp);
  const baseHum = { sunny: 58, cloudy: 72, rain: 90, storm: 95 }[type];
  const seasonHum = { spring: 8, summer: 4, autumn: -6, winter: -12 }[season];
  const humidity = clamp(round(baseHum + seasonHum + rng.range(-5, 5)), 30, 99);
  return { type, shown: forced ? type : forecastOf(type, rng), temp, humidity };
}

/** 约 80% 准确；暴雨/台风总能提前报出 */
function forecastOf(type: WeatherType, rng: Rng): WeatherType {
  if (type === 'storm' || rng.chance(0.8)) return type;
  if (type === 'sunny') return 'cloudy';
  if (type === 'rain') return 'cloudy';
  return rng.chance(0.5) ? 'sunny' : 'rain';
}

export function weatherLabel(w: DayWeather | WeatherType, dayIndex: number): string {
  const type = typeof w === 'string' ? w : w.type;
  if (type !== 'storm') return WEATHER_NAMES[type];
  const s = seasonOf(dayIndex);
  return s === 'summer' || s === 'autumn' ? '台风' : s === 'winter' ? '寒潮大风' : '暴雨';
}

export function seasonLabel(dayIndex: number): string {
  return SEASON_NAMES[seasonOf(dayIndex)];
}

export const isHot = (w: DayWeather) => w.temp >= 35;

/** 预报的降雨概率；梅雨期报“阴”也常下雨 */
export function rainChance(shown: WeatherType, dayIndex: number): number {
  if (shown === 'cloudy' && isPlumRain(dayIndex)) return 55;
  return RAIN_CHANCE[shown];
}
