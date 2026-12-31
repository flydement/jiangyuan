import type { BeanId, ChannelId, FacilityId, PriceTier, ProductId, SaltLevel, Season, WeatherType } from './types';

/** 所有数值为游戏化首版基准值，非真实酿造工艺。 */
export const START = {
  cash: 60000,
  totalVats: 20,
  usableVats: 12,
  rent: 2000,
  playerPoints: 2,
};

export const COSTS = {
  repairVat: 150,
  newVat: 600,
  kojiOther: 230, // 小麦粉/曲 120 + 盐 60 + 燃料水电 50
  pickleVeg: 150,
  tempWorker: 150,
  tempWorkerPoints: 4,
  maxTempsPerDay: 3,
  dregsPrice: 0.5,
};

export const BEANS: Record<BeanId, { name: string; cost: number; umami: number; aroma: number; color: number; health: number; desc: string }> = {
  local: { name: '本地豆', cost: 380, umami: 0, aroma: 3, color: 0, health: 0, desc: '顾伯用惯的豆，香气正' },
  northeast: { name: '东北豆', cost: 340, umami: 4, aroma: -3, color: 0, health: -3, desc: '蛋白高、鲜味足，略欠香' },
  black: { name: '黑豆', cost: 520, umami: 2, aroma: 7, color: 8, health: 2, desc: '贵，色香俱佳，适合做好酱' },
};

export const SALT: Record<SaltLevel, { name: string; speed: number; umami: number; rainRisk: number; dailyRisk: number; desc: string }> = {
  light: { name: '偏淡', speed: 1.1, umami: 1.1, rainRisk: 1.25, dailyRisk: 0.5, desc: '快、鲜，但容易酸' },
  std: { name: '标准', speed: 1, umami: 1, rainRisk: 1, dailyRisk: 0, desc: '老规矩' },
  heavy: { name: '偏咸', speed: 0.85, umami: 0.9, rainRisk: 0.6, dailyRisk: -0.3, desc: '慢，但稳当抗雨' },
};

export const PRODUCTS: Record<ProductId, { name: string; unit: string; factory: number; retail: number; demand: number; desc: string }> = {
  premium: { name: '头抽', unit: '斤', factory: 22, retail: 32, demand: 5, desc: '第一道油，色浅味鲜' },
  light: { name: '生抽', unit: '斤', factory: 9, retail: 13, demand: 18, desc: '走量主力' },
  dark: { name: '老抽', unit: '斤', factory: 8, retail: 11, demand: 6, desc: '复晒浓缩，上色' },
  pickle: { name: '酱菜', unit: '斤', factory: 5, retail: 9, demand: 5, desc: '酱渣腌时蔬，补现金' },
  aged: { name: '陈酿生抽', unit: '斤', factory: 20, retail: 38, demand: 2, desc: '窖藏一年，高溢价' },
  gift: { name: '头抽礼盒', unit: '盒', factory: 60, retail: 88, demand: 1.2, desc: '两斤好头抽装盒，节前好卖' },
};
export const PRODUCT_IDS: ProductId[] = ['premium', 'light', 'dark', 'pickle', 'aged', 'gift'];

/** 礼盒：每盒 2 斤 4 星以上头抽 + 包装 */
export const GIFT = { premiumPerBox: 2, boxCost: 20, minStars: 4, festivalMonths: [1, 2, 9, 10] };
/** 陈酿：生抽入窖，满一年出 80%，星级 +1 */
export const CELLAR = { capacity: 1500, days: 360, yield: 0.8, minStars: 3 };
/** 销售老周：底薪 + 送货额 2% 提成；订单更勤，送货不占下午 */
export const SALES = { name: '老周', salary: 3000, commission: 0.02, orderSpeedup: 0.7 };
/** 商超进场条码费 */
export const SUPERMARKET_FEE = 5000;

/** 瓶贴：牛皮纸老式标更招老街坊和游客，现代标更适合网店和商超 */
export const LABELS = {
  kraft: { name: '老式牛皮纸标', retail: 1.1, online: 0.9, bulk: 1, desc: '老街坊和游客认这个' },
  modern: { name: '现代设计标', retail: 0.95, online: 1.25, bulk: 1.2, desc: '网店、商超更好卖' },
} as const;
export const LABEL_CHANGE_COST = 2000;
export const LABEL_COLORS = ['#8a2b1d', '#2f4a3a', '#1f3550', '#6b4226', '#b8860b'];

/** 网店/直播：零售价 85%（含快递），T+7 回款；爆单快、差评也快 */
export const ESHOP = { setup: 3000, priceMult: 0.85, payDays: 7, minRep: 2, boomChance: 0.05, liveMult: 3 };
export const ESHOP_DEMAND: Record<ProductId, number> = { premium: 2, light: 4, dark: 2, pickle: 2, aged: 1, gift: 1.5 };

/** 厂店体验区：每天游客 = 口碑等级 × 6 ± 随机，门票 ¥20 */
export const TOURISM = { ticket: 20, perLevel: 6 };

export const YIELD = { premium: 60, light: 180, dark: 60, dregs: 100, pickle: 150, pickleDregs: 100, pickleDays: 25, pickleCapacity: 3 };

/** 星级对应的价格倍率，下标 0 = 1 星 */
export const QUALITY_MULT = [0.6, 0.8, 1, 1.2, 1.45];

export const TIERS: Record<PriceTier, { name: string; price: number; demand: number }> = {
  cheap: { name: '实惠', price: 0.85, demand: 1.2 },
  normal: { name: '常规', price: 1, demand: 1 },
  premium: { name: '高端', price: 1.25, demand: 0.8 },
};

export const REP_LEVELS = [0, 80, 220, 450, 800, 1300];
export const REP_NAMES = ['观望', '街坊认', '镇上有名', '县里知名', '府城名产', '百年老号'];

export const CHANNELS: Record<ChannelId, { name: string; who: string; minRep: number; priceMult: number; payDays: [number, number]; every: number; minStars: number }> = {
  grocery: { name: '镇杂货铺', who: '林掌柜', minRep: 1, priceMult: 1.05, payDays: [30, 30], every: 7, minStars: 2 },
  restaurant: { name: '本地酒楼', who: '陈老板', minRep: 2, priceMult: 1.1, payDays: [30, 45], every: 10, minStars: 3 },
  supermarket: { name: '府城商超', who: '华联采购', minRep: 3, priceMult: 1.0, payDays: [60, 60], every: 15, minStars: 3 },
};

export const FACILITIES: Record<FacilityId, { name: string; cost: number; upkeep: number; desc: string; minYard: number }> = {
  shed: { name: '遮雨棚', cost: 12000, upkeep: 0, desc: '前 8 口缸雨天自动受保护，不用抢盖', minYard: 1 },
  kojiControl: { name: '曲房控温控湿', cost: 8000, upkeep: 200, desc: '曲房稳在适宜区间，坏曲率减半；电费 ¥200/月', minYard: 1 },
  pressRoom: { name: '压榨间', cost: 18000, upkeep: 0, desc: '出油率 +8%，压榨只耗 1 工分', minYard: 2 },
  bottling: { name: '灌装线', cost: 35000, upkeep: 300, desc: '瓶装产能上来，能进商超（另交条码费 ¥5,000）；电费 ¥300/月', minYard: 3 },
  cellar: { name: '陈酿窖', cost: 25000, upkeep: 0, desc: '生抽入窖一年变陈酿，星级 +1，售价翻倍', minYard: 3 },
  tourism: { name: '厂店体验区', cost: 30000, upkeep: 500, desc: '游客来打酱油、看晒场：门票收入，零打客流 +30%', minYard: 4 },
};
export const SHED_COVERS = 8;

export const YARD_LEVELS = [
  { name: '镇东小酱园', maxVats: 20, minRep: 0, cost: 0, koji: 4 },
  { name: '恒丰老号', maxVats: 60, minRep: 2, cost: 10000, koji: 8 },
  { name: '府城名产', maxVats: 120, minRep: 3, cost: 40000, koji: 16 },
  { name: '百年酱文化园', maxVats: 200, minRep: 4, cost: 90000, koji: 24 },
];

export const LABOR_COST = { turn: 0.5, cover: 0.5, uncover: 0, reinforce: 0.5, repair: 1, koji: 1, inspect: 1, pitch: 1, press: 2, collect: 1, pickle: 1 };

export const WEATHER_NAMES: Record<WeatherType, string> = { sunny: '晴', cloudy: '阴', rain: '雨', storm: '暴雨' };
export const WEATHER_ICONS: Record<WeatherType, string> = { sunny: '☀️', cloudy: '☁️', rain: '🌧️', storm: '🌀' };
export const RAIN_CHANCE: Record<WeatherType, number> = { sunny: 10, cloudy: 35, rain: 85, storm: 100 };

/** 晴/阴/雨/暴雨 基准概率 */
export const WEATHER_TABLE: Record<Season, [number, number, number, number]> = {
  spring: [0.35, 0.3, 0.3, 0.05],
  summer: [0.45, 0.2, 0.25, 0.1],
  autumn: [0.55, 0.25, 0.15, 0.05],
  winter: [0.5, 0.3, 0.15, 0.05],
};
export const PLUM_RAIN_TABLE: [number, number, number, number] = [0.2, 0.25, 0.5, 0.05];
export const TEMP_RANGE: Record<Season, [number, number]> = {
  spring: [18, 26],
  summer: [28, 36],
  autumn: [20, 28],
  winter: [8, 15],
};
export const SEASON_SPEED: Record<Season, number> = { spring: 1.1, summer: 1.35, autumn: 1.2, winter: 0.5 };
export const SEASON_NAMES: Record<Season, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };

export const KOJI = { idealTemp: [28, 34] as const, idealHum: [65, 82] as const, capacity: 4, minDays: 7, maxDays: 10, staleAfter: 3 };

export const RISK_SPOIL = 70;
export const HIRE = { salary: 3200, points: 4, names: ['阿明', '桂芳', '小武', '春妹', '老钟', '阿娣'], max: 12 };
export const BASE_DAYS = 90;
export const APPRENTICE_GOAL = 60;
export const LOAN = { amount: 20000, monthlyRate: 0.008, threshold: 5000 };
