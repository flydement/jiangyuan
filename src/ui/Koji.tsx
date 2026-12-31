import { useState } from 'react';
import { BEANS, COSTS, KOJI, SALT, YIELD } from '../engine/config';
import { KOJI_GRADE_NAMES, KOJI_MODE_NAMES, kojiGradeOf, readingVerdict, roomReading } from '../engine/koji';
import { hasMod } from '../engine/market';
import { canInspect, masterPresent } from '../engine/state';
import type { BeanId, KojiMode, SaltLevel } from '../engine/types';
import { useGame } from './context';
import { KojiPick } from './MiniGames';

export function Koji() {
  const { game: s, dispatch } = useGame();
  const [bean, setBean] = useState<BeanId>('local');
  const [count, setCount] = useState(1);
  const [salt, setSalt] = useState<SaltLevel>('std');
  const [picking, setPicking] = useState(false);
  const reading = roomReading(s.weather.today, s.koji.mode, s.facilities.kojiControl);
  const verdict = readingVerdict(reading);
  const free = s.koji.capacity - s.koji.batches.length;
  const emptyVats = s.vats.filter((v) => v.status === 'empty');
  const beanCost = BEANS[bean].cost * (hasMod(s, 'beanUp') ? 1.2 : 1);
  const prepaid = bean === 'local' ? Math.min(count, s.flags.beanStock ?? 0) : 0;
  const cost = Math.round(beanCost * (count - prepaid) + COSTS.kojiOther * count);

  return (
    <section className="koji">
      <div className="panel">
        <h2>曲房</h2>
        <div className="room-reading">
          <Gauge label="温度" value={reading.temp} unit="℃" lo={KOJI.idealTemp[0]} hi={KOJI.idealTemp[1]} min={10} max={45} />
          <Gauge label="湿度" value={reading.humidity} unit="%" lo={KOJI.idealHum[0]} hi={KOJI.idealHum[1]} min={30} max={100} />
          <p className={verdict.length ? 'warn' : 'good'}>{s.facilities.kojiControl ? '控温控湿设备运转中。' : verdict.length ? verdict.join('，') : '温湿正合适。'}</p>
        </div>
        {!s.facilities.kojiControl && (
          <div className="seg" role="radiogroup" aria-label="曲房门窗">
            {(Object.keys(KOJI_MODE_NAMES) as KojiMode[]).map((m) => (
              <button key={m} className={s.koji.mode === m ? 'on' : ''} onClick={() => dispatch({ type: 'setKojiMode', mode: m })}>
                {KOJI_MODE_NAMES[m]}
              </button>
            ))}
          </div>
        )}
        <p className="muted">适宜：{KOJI.idealTemp[0]}—{KOJI.idealTemp[1]}℃，湿度 {KOJI.idealHum[0]}%—{KOJI.idealHum[1]}%。曲料自己会发热约 4℃。</p>
      </div>

      <div className="panel">
        <h2>
          在做的曲 <small>{s.koji.batches.length}/{s.koji.capacity}</small>
        </h2>
        <button
          className="btn-primary"
          disabled={!s.koji.batches.some((k) => !k.ready) || !canInspect(s)}
          onClick={() => setPicking(true)}
          title="提前发现杂菌，曲质 +3"
        >
          {masterPresent(s) ? '请顾伯看曲' : s.playerCraft >= 20 ? '自己看曲' : '顾伯不在'} <small>1 师傅工分</small>
        </button>
        {s.koji.batches.length === 0 && <p className="muted">曲房空着。</p>}
        <ul className="koji-list">
          {s.koji.batches.map((k) => {
            const seen = k.inspectedDay === s.day;
            const days = s.day - k.startDay;
            return (
              <li key={k.id} className={k.ready ? 'ready' : ''}>
                <b>{BEANS[k.bean].name}</b>
                {k.ready ? (
                  <span>
                    出房了 · {KOJI_GRADE_NAMES[kojiGradeOf(k.health)]}（{Math.round(k.health)}）
                    {k.readyDays >= KOJI.staleAfter && <em className="neg"> 放老了，快下缸</em>}
                  </span>
                ) : (
                  <span>
                    第 {days + 1} 天 · 曲质 {seen ? Math.round(k.health) : k.lastSeenHealth !== null ? `上次看 ${Math.round(k.lastSeenHealth)}` : '没看过'}
                  </span>
                )}
                {k.ready && (
                  <span className="pitch-inline">
                    <select value={salt} onChange={(e) => setSalt(e.target.value as SaltLevel)} aria-label="盐水">
                      {(Object.keys(SALT) as SaltLevel[]).map((x) => (
                        <option key={x} value={x}>
                          {SALT[x].name}盐水
                        </option>
                      ))}
                    </select>
                    <button disabled={!emptyVats.length} onClick={() => emptyVats[0] && dispatch({ type: 'pitch', kojiId: k.id, vatId: emptyVats[0].id, salt })}>
                      {emptyVats.length ? `下到「${emptyVats[0].name}」` : '没空缸'}
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {picking && (
        <KojiPick
          health={Math.min(...s.koji.batches.filter((k) => !k.ready).map((k) => k.health))}
          onFinish={(bonus) => {
            setPicking(false);
            dispatch({ type: 'inspectKoji', bonus });
          }}
          onCancel={() => {
            setPicking(false);
            dispatch({ type: 'inspectKoji' });
          }}
        />
      )}

      <div className="panel">
        <h2>蒸豆制曲</h2>
        <div className="bean-pick">
          {(Object.keys(BEANS) as BeanId[]).map((b) => (
            <button key={b} className={bean === b ? 'on' : ''} onClick={() => setBean(b)}>
              <b>{BEANS[b].name}</b>
              <small>¥{BEANS[b].cost}/批 · {BEANS[b].desc}</small>
            </button>
          ))}
        </div>
        <label className="count">
          批数（每批 100 斤豆，下 1 口缸）
          <input type="number" min={1} max={Math.max(1, free)} value={count} onChange={(e) => setCount(Math.max(1, Math.min(free || 1, Number(e.target.value) || 1)))} />
        </label>
        <p className="muted">
          合计 ¥{cost.toLocaleString()}（豆 + 麦粉/盐/燃料 ¥{COSTS.kojiOther}）{prepaid ? `，用掉囤的 ${prepaid} 批豆` : ''}
          {hasMod(s, 'beanUp') && <em className="neg"> 黄豆涨价中</em>}
          ，每批 1 工分。空缸 {emptyVats.length} 口。
        </p>
        <button className="btn-primary" disabled={free <= 0} onClick={() => dispatch({ type: 'startKoji', bean, count })}>
          {free > 0 ? '入曲房' : '曲房满了'}
        </button>
      </div>

      <div className="panel">
        <h2>
          酱渣与酱菜 <small>酱渣 {s.dregs} 斤</small>
        </h2>
        <p className="muted">
          {YIELD.pickleDregs} 斤酱渣 + ¥{COSTS.pickleVeg} 时蔬，{YIELD.pickleDays} 天出 {YIELD.pickle} 斤酱菜。坛子 {s.pickles.length}/{YIELD.pickleCapacity}。
        </p>
        <ul className="chips">
          {s.pickles.map((p) => (
            <li key={p.id}>
              酱菜坛 <progress max={p.days} value={s.day - p.startDay} /> {s.day - p.startDay}/{p.days} 天
            </li>
          ))}
        </ul>
        <div className="btns">
          <button onClick={() => dispatch({ type: 'startPickle' })}>腌一坛酱菜</button>
          <button onClick={() => dispatch({ type: 'sellDregs' })}>酱渣卖饲料厂（¥{COSTS.dregsPrice}/斤）</button>
        </div>
      </div>
    </section>
  );
}

function Gauge({ label, value, unit, lo, hi, min, max }: { label: string; value: number; unit: string; lo: number; hi: number; min: number; max: number }) {
  const pct = (x: number) => `${((Math.max(min, Math.min(max, x)) - min) / (max - min)) * 100}%`;
  const ok = value >= lo && value <= hi;
  return (
    <div className="gauge">
      <span>{label}</span>
      <div className="gauge-track">
        <i className="gauge-ok" style={{ left: pct(lo), width: `calc(${pct(hi)} - ${pct(lo)})` }} />
        <b className={ok ? 'ok' : 'bad'} style={{ left: pct(value) }} />
      </div>
      <strong className={ok ? 'good' : 'neg'}>
        {Math.round(value)}
        {unit}
      </strong>
    </div>
  );
}
