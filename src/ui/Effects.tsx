import { useCallback, useEffect, useState } from 'react';
import { formatDate, termToday } from '../engine/calendar';
import { WEATHER_ICONS } from '../engine/config';
import { weatherLabel } from '../engine/weather';
import { type Fx, reducedMotion, useFx } from './fx';
import { money } from './format';

interface Floater {
  id: number;
  text: string;
  tone: string;
  x: number;
  y: number;
}

let seq = 0;

/** 钱、口碑、库存变化时飘出的小字 */
export function FloatLayer() {
  const [items, setItems] = useState<Floater[]>([]);
  const onFx = useCallback((fx: Fx) => {
    if (fx.kind !== 'float') return;
    const sel = fx.anchor === 'stock' ? '[data-fx-anchor="shop"]' : `[data-fx-anchor="${fx.anchor}"]`;
    const el = document.querySelector(sel);
    const r = el?.getBoundingClientRect();
    const x = r ? r.left + r.width / 2 : window.innerWidth / 2;
    const y = r ? r.bottom : 80;
    const id = ++seq;
    setItems((xs) => [...xs.slice(-8), { id, text: fx.text, tone: fx.tone, x, y: y + (xs.length % 3) * 4 }]);
    setTimeout(() => setItems((xs) => xs.filter((i) => i.id !== id)), 1600);
  }, []);
  useFx(onFx);
  return (
    <div className="float-layer" aria-hidden="true">
      {items.map((i) => (
        <span key={i.id} className={`floater ${i.tone}`} style={{ left: i.x, top: i.y }}>
          {i.text}
        </span>
      ))}
    </div>
  );
}

/** 过一天的转场：日落、日出、新日期 */
export function DayCurtain({ enabled }: { enabled: boolean }) {
  const [show, setShow] = useState<{ id: number; date: string; term: string | null; wx: string; retail: number; next: string } | null>(null);
  const onFx = useCallback(
    (fx: Fx) => {
      if (fx.kind !== 'day' || !enabled || reducedMotion()) return;
      const t = termToday(fx.to.day);
      setShow({
        id: ++seq,
        date: formatDate(fx.to.day),
        term: t ? `${t.name} · ${t.tip}` : null,
        wx: `${WEATHER_ICONS[fx.from.weather.today.type]} 昨天${weatherLabel(fx.from.weather.today.type, fx.from.day)}`,
        retail: fx.to.lastSummary?.retail ?? 0,
        next: `${WEATHER_ICONS[fx.to.weather.today.shown]} 今天${weatherLabel(fx.to.weather.today.shown, fx.to.day)}`,
      });
    },
    [enabled],
  );
  useFx(onFx);
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setShow(null), 1500);
    return () => clearTimeout(t);
  }, [show]);
  if (!show) return null;
  return (
    <div key={show.id} className="day-curtain" aria-hidden="true" onClick={() => setShow(null)}>
      <div className="curtain-sky">
        <span className="curtain-moon">🌙</span>
        <span className="curtain-sun">☀️</span>
      </div>
      <div className="curtain-card">
        <div className="curtain-date">{show.date}</div>
        {show.term && <div className="curtain-term">{show.term}</div>}
        <div className="curtain-row">
          <span>{show.wx}</span>
          <span>零打 {money(show.retail)}</span>
          <span>{show.next}</span>
        </div>
      </div>
    </div>
  );
}

/** 成就达成的横幅（不打断游戏） */
export function AchievementBanner() {
  const [queue, setQueue] = useState<{ id: number; icon: string; name: string; desc: string }[]>([]);
  const onFx = useCallback((fx: Fx) => {
    if (fx.kind !== 'achievement') return;
    const id = ++seq;
    setQueue((q) => [...q, { id, icon: fx.ach.icon, name: fx.ach.name, desc: fx.ach.desc }]);
    setTimeout(() => setQueue((q) => q.filter((x) => x.id !== id)), 3800);
  }, []);
  useFx(onFx);
  return (
    <div className="ach-stack" role="status" aria-live="polite">
      {queue.map((a) => (
        <div key={a.id} className="ach-banner">
          <span className="ach-icon">{a.icon}</span>
          <div>
            <small>成就达成</small>
            <b>{a.name}</b>
            <span className="muted">{a.desc}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
