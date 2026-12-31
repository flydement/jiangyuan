import { currentTerm, formatDate, seasonOf } from '../engine/calendar';
import { REP_LEVELS, REP_NAMES, SEASON_NAMES, WEATHER_ICONS } from '../engine/config';
import { repLevel } from '../engine/market';
import { laborLeft } from '../engine/state';
import { rainChance, weatherLabel } from '../engine/weather';
import { useGame } from './context';
import { money, pts } from './format';
import { useTween } from './fx';

export function TopBar({ speed, setSpeed, onEndDay, onMenu, sound, onSound, onHelp }: { speed: number; setSpeed: (n: number) => void; onEndDay: () => void; onMenu: () => void; sound: boolean; onSound: () => void; onHelp: () => void }) {
  const { game: s } = useGame();
  const t = s.weather.today;
  const term = currentTerm(s.day);
  const lv = repLevel(s.reputation);
  const next = REP_LEVELS[lv + 1];
  const cash = useTween(s.cash);
  return (
    <header className={`topbar sky-${t.shown}`}>
      <div className="sky-fx" aria-hidden="true" />
      <div className="brand">
        <button className="menu-btn" onClick={onMenu} aria-label="菜单">☰</button>
        <div>
          <div className="brand-name">恒丰酱园</div>
          <div className="brand-date">
            {formatDate(s.day)} · {SEASON_NAMES[seasonOf(s.day)]} · <span className="term">{term.name}</span>
          </div>
        </div>
      </div>

      <div className="weather" title={term.tip}>
        <div className="wx-today">
          <span className="wx-icon">{WEATHER_ICONS[t.shown]}</span>
          <div>
            <b>今日{weatherLabel(t.shown, s.day)}</b>
            <div className="wx-meta">
              {t.temp}℃ · 湿{t.humidity}% · 降雨 {rainChance(t.shown, s.day)}%
            </div>
          </div>
        </div>
        <ol className="wx-forecast" aria-label="未来三天预报">
          {s.weather.upcoming.map((w, i) => (
            <li key={i} className={w.shown === 'storm' ? 'wx-alert' : ''}>
              <span>{['明', '后', '大后'][i]}</span>
              <span className="wx-icon-sm">{WEATHER_ICONS[w.shown]}</span>
              <span>{weatherLabel(w.shown, s.day + i + 1)}</span>
            </li>
          ))}
        </ol>
      </div>

      <dl className="stats">
        <div data-fx-anchor="cash">
          <dt>账上</dt>
          <dd className={s.cash < 0 ? 'neg' : ''}>{money(cash)}</dd>
        </div>
        <div data-fx-anchor="rep" title={next ? `下一级还差 ${Math.ceil(next - s.reputation)}` : '最高'}>
          <dt>口碑</dt>
          <dd>
            {REP_NAMES[lv]} <small>{Math.round(s.reputation)}</small>
          </dd>
          {next && (
            <div className="rep-bar">
              <i style={{ width: `${((s.reputation - REP_LEVELS[lv]) / (next - REP_LEVELS[lv])) * 100}%` }} />
            </div>
          )}
        </div>
        <div title="上午可用工分（老师傅工分可做看曲）">
          <dt>工分</dt>
          <dd>
            {pts(laborLeft(s))}
            {s.labor.master > 0 && <small> 含师傅{pts(s.labor.master)}</small>}
          </dd>
        </div>
      </dl>

      <div className="time-ctl">
        <button className="icon-btn" onClick={onHelp} title="酿造手册（?）" aria-label="酿造手册">
          ？
        </button>
        <button className="icon-btn" onClick={onSound} aria-pressed={sound} aria-label="环境音效" title={sound ? '关掉声音' : '打开雨声、鸟叫和节气铃'}>
          {sound ? '🔊' : '🔈'}
        </button>
        <div className="speed" role="group" aria-label="时间速度">
          {[0, 1, 2, 4].map((n) => (
            <button key={n} className={speed === n ? 'on' : ''} onClick={() => setSpeed(n)} aria-pressed={speed === n} aria-label={n === 0 ? '暂停' : `${n}倍速`}>
              {n === 0 ? '⏸' : `${n}x`}
            </button>
          ))}
        </div>
        <button className="btn-primary end-day" onClick={onEndDay} title="快捷键：空格">
          结束今天 ▸
        </button>
      </div>
    </header>
  );
}
