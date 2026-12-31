import { useState } from 'react';
import { formatDate } from '../engine/calendar';
import { yearScore } from '../engine/ending';
import type { Tone } from '../engine/types';
import { useGame } from './context';
import { money } from './format';

export function Ledger() {
  const { game: s } = useGame();
  const [tone, setTone] = useState<Tone | 'all'>('all');
  const ys = yearScore(s);
  const maxRev = Math.max(1, ...s.reports.map((r) => Math.max(r.revenue, r.expense)));
  const logs = s.log.filter((l) => tone === 'all' || l.tone === tone).slice(0, 150);
  return (
    <section className="ledger">
      <div className="panel">
        <h2>目标</h2>
        <p>一年内保住老号口碑，让「恒丰酱园」入选市级老字号（每年 9 月 15 日评选）。</p>
        <ul className="plain">
          <li>
            <b>百年老字号</b>：入选老字号 + 有徒弟出师 + 口碑「县里知名」
          </li>
          <li>
            <b>晒场大亨</b>：60 口缸，或年营收 ¥600,000
          </li>
          <li>
            <b>守味人</b>：小而美，坚持晒足日子
          </li>
          <li>
            <b>曲房失守</b>：钱断了，关园
          </li>
        </ul>
        <h3>年度评分预估：{Math.round(ys.score)}</h3>
        <table className="table compact">
          <tbody>
            {ys.breakdown.map((b) => (
              <tr key={b.label}>
                <td>{b.label}</td>
                <td>{Math.round(b.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h2>月账</h2>
        {s.reports.length === 0 && <p className="muted">第一个月还没过完。</p>}
        <div className="bars" role="img" aria-label="每月进账与支出">
          {s.reports.map((r) => (
            <div key={r.label} className="bar-col" title={`${r.label} 进 ${money(r.revenue)} 出 ${money(r.expense)}`}>
              <div className="bar-pair">
                <i className="in" style={{ height: `${(r.revenue / maxRev) * 100}%` }} />
                <i className="out" style={{ height: `${(r.expense / maxRev) * 100}%` }} />
              </div>
              <span>{r.label.replace(/第\d+年/, '')}</span>
            </div>
          ))}
        </div>
        <table className="table compact">
          <thead>
            <tr>
              <th>月份</th>
              <th>进账</th>
              <th>支出</th>
              <th>月末</th>
            </tr>
          </thead>
          <tbody>
            {[...s.reports].reverse().map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td>{money(r.revenue)}</td>
                <td>{money(r.expense)}</td>
                <td className={r.cashEnd < 0 ? 'neg' : ''}>{money(r.cashEnd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">
          累计营收 {money(s.stats.revenue)} · 压榨 {s.stats.pressed} 缸 · 坏缸 {s.stats.lost} · 送货 {s.stats.delivered} 单
        </p>
      </div>

      <div className="panel wide">
        <h2>流水账</h2>
        <div className="seg small">
          {(['all', 'good', 'warn', 'bad', 'info'] as const).map((t) => (
            <button key={t} className={tone === t ? 'on' : ''} onClick={() => setTone(t)}>
              {{ all: '全部', good: '好事', warn: '提醒', bad: '坏事', info: '日常' }[t]}
            </button>
          ))}
        </div>
        <ol className="log">
          {logs.map((l, i) => (
            <li key={i} className={`tone-${l.tone}`}>
              <time>{formatDate(l.day).replace(/^第\d+年 /, '')}</time> {l.text}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
