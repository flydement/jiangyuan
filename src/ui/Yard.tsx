import { useCallback, useMemo, useState } from 'react';
import { BEANS, COSTS, RISK_SPOIL, SALT } from '../engine/config';
import { rainChance } from '../engine/weather';
import { KOJI_GRADE_NAMES, kojiGradeOf } from '../engine/koji';
import type { SaltLevel, Vat } from '../engine/types';
import { batchStars, etaDays, isActive } from '../engine/vat';
import { seasonOf } from '../engine/calendar';
import { useGame } from './context';
import { starText } from './format';
import { Radar } from './Radar';
import { type Fx, useFx } from './fx';
import { StirPad } from './MiniGames';

const STATUS: Record<Vat['status'], string> = { broken: '待修', empty: '空缸', ferment: '发酵中', mature: '可压榨' };

function vatTone(v: Vat): string {
  if (v.status === 'broken') return 'vat-broken';
  if (v.status === 'empty') return 'vat-empty';
  if (v.status === 'mature') return 'vat-mature';
  const p = v.batch?.progress ?? 0;
  return p < 33 ? 'vat-young' : p < 70 ? 'vat-mid' : 'vat-late';
}

export function VatGlyph({ v, size = 64, anim }: { v: Vat; size?: number; anim?: string }) {
  const { game: s } = useGame();
  const prog = v.batch ? (v.status === 'mature' ? 100 : v.batch.progress) : 0;
  const risk = v.batch?.risk ?? 0;
  const r = size / 2 - 3;
  const circ = 2 * Math.PI * r;
  const shed = v.sheltered && s.facilities.shed;
  return (
    <div
      className={`vat ${vatTone(v)} ${risk >= 50 ? 'vat-danger' : ''} ${anim ? `anim-${anim}` : ''} ${v.status === 'mature' || (v.status === 'ferment' && !v.covered && s.weather.today.type === 'sunny') ? 'vat-steam' : ''}`}
      style={{ width: size, height: size }}
    >
      <svg className="vat-ring" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-bg" />
        {v.batch && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            className="ring-fg"
            strokeDasharray={`${(circ * prog) / 100} ${circ}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <div className="vat-mouth" />
      {v.covered && <div className="vat-lid">{v.reinforced ? '⛓' : ''}</div>}
      {shed && <div className="vat-shed" title="遮雨棚下">⌂</div>}
      {v.turnedToday && <div className="vat-turned" title="今天翻过">↻</div>}
      {v.legendary && <div className="vat-legend" title="镇园缸">印</div>}
    </div>
  );
}

function VatCard({ v, onOpen, anim }: { v: Vat; onOpen: () => void; anim?: string }) {
  const { game: s, dispatch } = useGame();
  const b = v.batch;
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <article className={`vat-card ${v.status}`} onClick={onOpen} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()} aria-label={`${v.name}，${STATUS[v.status]}`}>
      <VatGlyph v={v} anim={anim} />
      <div className="vat-info">
        <div className="vat-name">{v.name}</div>
        <div className="vat-status">
          {STATUS[v.status]}
          {b && v.status === 'ferment' && ` ${Math.floor(b.progress)}% · 约${etaDays(b, s.day, seasonOf)}天`}
        </div>
        {b && (
          <>
            <div className={`risk-bar ${b.risk >= RISK_SPOIL ? 'crit' : b.risk >= 40 ? 'warn' : ''}`} title={`风险 ${Math.round(b.risk)}`}>
              <i style={{ width: `${b.risk}%` }} />
            </div>
            <div className="vat-stars" title="当前质量预估">{starText(batchStars(b))}</div>
          </>
        )}
      </div>
      {isActive(v) && (
        <div className="vat-quick" onClick={stop}>
          {v.covered ? (
            <button onClick={() => dispatch({ type: 'uncover', vatId: v.id })}>开盖</button>
          ) : (
            <>
              <button disabled={v.turnedToday} onClick={() => dispatch({ type: 'turn', vatId: v.id })}>翻</button>
              <button onClick={() => dispatch({ type: 'cover', vatId: v.id })}>盖</button>
            </>
          )}
          {v.status === 'mature' && (
            <button className="hot" onClick={() => dispatch({ type: 'press', vatId: v.id })}>
              压榨
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export function VatDrawer({ vatId, onClose }: { vatId: number; onClose: () => void }) {
  const { game: s, dispatch } = useGame();
  const v = s.vats.find((x) => x.id === vatId);
  const [salt, setSalt] = useState<SaltLevel>('std');
  const [name, setName] = useState('');
  if (!v) return null;
  const b = v.batch;
  const ready = s.koji.batches.filter((k) => k.ready);
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={v.name}>
        <header>
          <h2>
            {v.name} <small>{STATUS[v.status]}</small>
          </h2>
          <button className="close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="drawer-body">
          <div className="drawer-hero">
            <VatGlyph v={v} size={110} />
            {b && <Radar flavor={b.flavor} />}
          </div>
          {b && (
            <dl className="kv">
              <dt>投料</dt>
              <dd>
                {BEANS[b.bean].name} · {KOJI_GRADE_NAMES[b.kojiGrade]} · {SALT[b.salt].name}盐水
              </dd>
              <dt>进度</dt>
              <dd>{v.status === 'mature' ? `熟了 ${b.matureDays} 天${b.matureDays > 40 ? '（过晒，鲜味在掉）' : ''}` : `${b.progress.toFixed(1)}%`}</dd>
              <dt>在缸</dt>
              <dd>
                {s.day - b.startDay} 天{v.status === 'ferment' && <span className="muted">，预计还要约 {etaDays(b, s.day, seasonOf)} 天</span>}
              </dd>
              <dt>日晒</dt>
              <dd>{Math.round(b.sunHours)} 小时 · 翻缸 {b.turns} 次</dd>
              <dt>风险</dt>
              <dd className={b.risk >= 50 ? 'neg' : ''}>
                {Math.round(b.risk)} / 100 {b.risk >= RISK_SPOIL ? '（随时酸败！多翻缸晒太阳）' : b.risk >= 40 ? '（偏高）' : ''}
              </dd>
              <dt>质量预估</dt>
              <dd className="stars">{starText(batchStars(b))}</dd>
            </dl>
          )}

          {isActive(v) && (
            <StirPad key={`${v.id}-${s.day}`} disabled={v.covered || v.turnedToday} onDone={() => dispatch({ type: 'turn', vatId: v.id, hand: true })} />
          )}

          <div className="drawer-actions">
            {isActive(v) && (
              <>
                <button disabled={v.covered || v.turnedToday} onClick={() => dispatch({ type: 'turn', vatId: v.id })}>
                  翻缸 <small>0.5 工分</small>
                </button>
                {v.covered ? (
                  <button onClick={() => dispatch({ type: 'uncover', vatId: v.id })}>开盖</button>
                ) : (
                  <button onClick={() => dispatch({ type: 'cover', vatId: v.id })}>
                    盖缸 <small>0.5</small>
                  </button>
                )}
                <button disabled={v.reinforced} onClick={() => dispatch({ type: 'reinforce', vatId: v.id })}>
                  加固 <small>0.5，防台风</small>
                </button>
              </>
            )}
            {v.status === 'mature' && (
              <button className="btn-primary" onClick={() => dispatch({ type: 'press', vatId: v.id })}>
                压榨取油 <small>{s.facilities.pressRoom ? 1 : 2} 工分</small>
              </button>
            )}
            {v.status === 'broken' && (
              <button className="btn-primary" onClick={() => dispatch({ type: 'repair', vatId: v.id })}>
                修缸 <small>¥{COSTS.repairVat} + 1 工分</small>
              </button>
            )}
          </div>

          {v.status === 'empty' && (
            <section className="pitch">
              <h3>下缸</h3>
              {ready.length ? (
                <>
                  <div className="seg" role="radiogroup" aria-label="盐水">
                    {(Object.keys(SALT) as SaltLevel[]).map((k) => (
                      <button key={k} className={salt === k ? 'on' : ''} onClick={() => setSalt(k)} title={SALT[k].desc}>
                        {SALT[k].name}
                        <small>{SALT[k].desc}</small>
                      </button>
                    ))}
                  </div>
                  {ready.map((k) => (
                    <button key={k.id} className="btn-primary" onClick={() => dispatch({ type: 'pitch', kojiId: k.id, vatId: v.id, salt })}>
                      用这批{BEANS[k.bean].name}曲下缸（{KOJI_GRADE_NAMES[kojiGradeOf(k.health)]}）
                    </button>
                  ))}
                </>
              ) : (
                <p className="muted">没有出房的曲。先去「曲房」制曲，7—10 天后出曲。</p>
              )}
            </section>
          )}

          <form
            className="rename"
            onSubmit={(e) => {
              e.preventDefault();
              if (dispatch({ type: 'renameVat', vatId: v.id, name }).ok) setName('');
            }}
          >
            <input value={name} maxLength={8} onChange={(e) => setName(e.target.value)} placeholder="给这口缸起个名字" aria-label="新名字" />
            <button type="submit">改名</button>
          </form>
        </div>
      </aside>
    </div>
  );
}

export function Yard() {
  const { game: s, dispatch } = useGame();
  const [open, setOpen] = useState<number | null>(null);
  const [anims, setAnims] = useState<Record<number, string>>({});
  const onFx = useCallback((fx: Fx) => {
    if (fx.kind !== 'vat') return;
    setAnims((a) => ({ ...a, [fx.vatId]: fx.anim }));
    setTimeout(
      () =>
        setAnims((a) => {
          if (a[fx.vatId] !== fx.anim) return a;
          const { [fx.vatId]: _, ...rest } = a;
          return rest;
        }),
      1100,
    );
  }, []);
  useFx(onFx);
  const w = s.weather.today;
  const active = s.vats.filter(isActive);
  const uncovered = active.filter((v) => !v.covered && !(v.sheltered && s.facilities.shed)).length;
  const untuned = active.filter((v) => !v.covered && !v.turnedToday).length;
  const advice =
    w.shown === 'storm' || s.weather.upcoming[0]?.shown === 'storm'
      ? '台风/暴雨要来，全部加固！'
      : rainChance(w.shown, s.day) >= 50
        ? `今天多半下雨，还有 ${uncovered} 口缸没盖。`
        : w.shown === 'cloudy'
          ? `阴天，降雨约 ${rainChance('cloudy', s.day)}%。翻不翻、盖不盖，你拿主意。`
          : `晴天！还有 ${untuned} 口缸能翻。`;
  return (
    <section className="yard">
      <div className="toolbar">
        <p className={`advice ${w.shown === 'rain' || w.shown === 'storm' ? 'warn' : ''}`}>{advice}</p>
        <div className="btns">
          <button className="btn-primary" onClick={() => dispatch({ type: 'routine' })} title="雨大就盖，否则开盖翻缸；台风前加固">
            按老规矩排工
          </button>
          <button onClick={() => dispatch({ type: 'turnAll' })}>全部翻缸</button>
          <button onClick={() => dispatch({ type: 'coverAll' })}>全部盖缸</button>
          <button onClick={() => dispatch({ type: 'uncoverAll' })}>全部开盖</button>
          <button onClick={() => dispatch({ type: 'reinforceAll' })}>全部加固</button>
          <button onClick={() => dispatch({ type: 'hireTemp' })} title="今天多 4 工分">
            雇临时工 <small>¥{COSTS.tempWorker}</small>
          </button>
        </div>
      </div>

      <Street />

      <div className={`vat-grid wx-${w.type === 'storm' ? 'storm' : w.shown}`}>
        <YardWeather type={w.type === 'storm' ? 'storm' : w.shown} />
        {s.vats.map((v) => (
          <VatCard
            key={v.id}
            v={v}
            anim={anims[v.id]}
            onOpen={() => {
              setOpen(v.id);
              dispatch({ type: 'viewVat' });
            }}
          />
        ))}
      </div>

      {s.resun.length > 0 && (
        <div className="side-area">
          <h3>复晒区 · 老抽</h3>
          <ul className="chips">
            {s.resun.map((r) => (
              <li key={r.id}>
                {r.vatName}余料 <progress max={r.need} value={r.done} /> {Math.floor(r.done)}/{r.need} 天
              </li>
            ))}
          </ul>
        </div>
      )}
      {open !== null && <VatDrawer vatId={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

/** 晒场上的天气：雨丝、阳光、台风闪电 */
function YardWeather({ type }: { type: string }) {
  const drops = useMemo(
    () => Array.from({ length: 36 }, (_, i) => ({ id: i, left: (i * 97) % 100, delay: ((i * 37) % 100) / 100, dur: 0.5 + ((i * 13) % 5) / 10 })),
    [],
  );
  return (
    <div className={`yard-weather yw-${type}`} aria-hidden="true">
      {(type === 'rain' || type === 'storm') &&
        drops.map((d) => <i key={d.id} className="drop" style={{ left: `${d.left}%`, animationDelay: `${d.delay}s`, animationDuration: `${d.dur}s` }} />)}
      {type === 'sunny' && <div className="sunbeam" />}
      {type === 'storm' && <div className="flash" />}
    </div>
  );
}

const FOLKS = ['👵', '👴', '🧑‍🍳', '👩', '🧒', '👨‍🌾', '🧓', '👩‍🦳'];

/** 门口街景：昨天零打卖得越多，来打酱油的街坊越多；点一下打招呼 */
function Street() {
  const { game: s, dispatch } = useGame();
  const retail = s.lastSummary?.retail ?? 300;
  const rain = s.weather.today.shown === 'rain' || s.weather.today.shown === 'storm';
  const n = Math.max(1, Math.min(7, Math.round(retail / 80)));
  const folks = useMemo(
    () => Array.from({ length: n }, (_, i) => ({ id: `${s.day}-${i}`, face: FOLKS[(s.day * 3 + i) % FOLKS.length], delay: i * 2.3, dur: 13 + ((i * 7) % 6), rtl: i % 2 === 1 })),
    [n, s.day],
  );
  const greeted = s.flags.greetDay === s.day ? s.flags.greetCount : 0;
  return (
    <div className={`street ${rain ? 'street-rain' : ''}`}>
      <div className="shopfront" title="恒丰酱园门面">
        <span className="sign">恒丰</span>
        <span className="jars">🏺🏺</span>
      </div>
      {folks.map((f) => (
        <button
          key={f.id}
          className={`walker ${f.rtl ? 'rtl' : ''}`}
          style={{ animationDelay: `${f.delay}s`, animationDuration: `${f.dur}s` }}
          onClick={() => dispatch({ type: 'greet' })}
          title="打个招呼"
          aria-label="跟街坊打个招呼"
        >
          <span className="face">{f.face}</span>
          <span className="bottle">{rain ? '☂️' : '🍶'}</span>
        </button>
      ))}
      <span className="street-hint">点街坊打招呼 {greeted}/3</span>
    </div>
  );
}
