export type WeatherType = 'sunny' | 'cloudy' | 'rain' | 'storm';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type ProductId = 'premium' | 'light' | 'dark' | 'pickle' | 'aged' | 'gift';
export type BeanId = 'local' | 'northeast' | 'black';
export type SaltLevel = 'light' | 'std' | 'heavy';
export type KojiGrade = 'good' | 'ok' | 'bad';
export type PriceTier = 'cheap' | 'normal' | 'premium';
export type KojiMode = 'vent' | 'normal' | 'warm';
export type FacilityId = 'shed' | 'kojiControl' | 'pressRoom' | 'bottling' | 'cellar' | 'tourism';
export type LabelStyle = 'kraft' | 'modern';
export type ChannelId = 'grocery' | 'restaurant' | 'supermarket';
export type Tone = 'info' | 'good' | 'warn' | 'bad';

export interface DayWeather {
  type: WeatherType;
  /** 预报显示的天气（约 80% 与实际一致） */
  shown: WeatherType;
  temp: number;
  humidity: number;
}

export interface Flavor {
  umami: number;
  aroma: number;
  body: number;
  color: number;
}

export interface Batch {
  id: number;
  bean: BeanId;
  kojiGrade: KojiGrade;
  salt: SaltLevel;
  startDay: number;
  progress: number;
  sunHours: number;
  flavor: Flavor;
  risk: number;
  matureDays: number;
  turns: number;
  pressedStars?: number;
}

export type VatStatus = 'broken' | 'empty' | 'ferment' | 'mature';

export interface CellarLot {
  id: number;
  qty: number;
  stars: number;
  startDay: number;
}

/** 压榨后余料移到复晒区晒成老抽，不占缸 */
export interface ResunBatch {
  id: number;
  vatName: string;
  startDay: number;
  /** 需要的有效晒制天数 */
  need: number;
  done: number;
  batch: Batch;
}

export interface Vat {
  id: number;
  name: string;
  status: VatStatus;
  covered: boolean;
  reinforced: boolean;
  sheltered: boolean;
  turnedToday: boolean;
  legendary: boolean;
  batch: Batch | null;
}

export interface KojiBatch {
  id: number;
  bean: BeanId;
  startDay: number;
  duration: number;
  health: number;
  inspectedDay: number;
  lastSeenHealth: number | null;
  ready: boolean;
  readyDays: number;
}

export interface PickleBatch {
  id: number;
  startDay: number;
  days: number;
}

export interface Order {
  id: number;
  channel: ChannelId;
  items: Partial<Record<ProductId, number>>;
  minStars: number;
  priceMult: number;
  payDays: number;
  dueDay: number;
  status: 'offer' | 'accepted';
  offerExpires: number;
  note?: string;
}

export interface Receivable {
  id: number;
  from: string;
  amount: number;
  dueDay: number;
}

export interface Staff {
  id: string;
  name: string;
  role: 'master' | 'helper' | 'sales';
  salary: number;
  points: number;
  awayDays: number;
  /** 拜师进度 0—60，-1 表示未拜师 */
  apprentice: number;
  graduated: boolean;
}

export interface Modifier {
  id: string;
  label: string;
  until: number;
  value?: number;
}

export interface LogEntry {
  day: number;
  text: string;
  tone: Tone;
}

export interface MonthReport {
  label: string;
  revenue: number;
  expense: number;
  cashEnd: number;
  rep: number;
}

export interface PendingEvent {
  id: string;
  data?: Record<string, number | string>;
}

export interface DaySummary {
  day: number;
  weather: WeatherType;
  retail: number;
  notes: LogEntry[];
}

export interface Ending {
  id: 'legacy' | 'tycoon' | 'keeper' | 'closed';
  title: string;
  text: string;
  score: number;
  breakdown: { label: string; value: number }[];
}

export interface Stats {
  revenue: number;
  expense: number;
  soldQty: number;
  soldStarSum: number;
  pressed: number;
  lost: number;
  failStreak: number;
  turns: number;
  covers: number;
  kojiMade: number;
  delivered: number;
  monthRevenue: number;
  monthExpense: number;
}

export interface Labor {
  pool: number;
  master: number;
  temps: number;
}

export interface GameState {
  version: 1;
  seed: number;
  rng: number;
  day: number;
  cash: number;
  reputation: number;
  yardLevel: number;
  labor: Labor;
  afternoonUsed: boolean;
  weather: { today: DayWeather; upcoming: DayWeather[] };
  vats: Vat[];
  koji: { mode: KojiMode; batches: KojiBatch[]; capacity: number };
  pickles: PickleBatch[];
  resun: ResunBatch[];
  /** 陈酿窖里的生抽 */
  cellar: CellarLot[];
  /** 瓶贴设计 */
  label: { style: LabelStyle; color: string; motto: string };
  dregs: number;
  inventory: Record<ProductId, number[]>;
  pricing: Record<ProductId, PriceTier>;
  orders: Order[];
  receivables: Receivable[];
  staff: Staff[];
  playerCraft: number;
  facilities: Record<FacilityId, boolean>;
  modifiers: Modifier[];
  flags: Record<string, number>;
  pendingEvents: PendingEvent[];
  log: LogEntry[];
  reports: MonthReport[];
  stats: Stats;
  loan: number;
  nextId: number;
  lastSummary: DaySummary | null;
  tutorial: { active: boolean; done: Record<string, boolean> };
  /** 需要玩家看一眼的弹窗：事件结果、月结、里程碑 */
  notices: { title: string; text: string }[];
  ending: Ending | null;
}
