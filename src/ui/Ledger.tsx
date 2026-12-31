import { useRef, useState } from 'react';
import { exportSave, importSave } from '../engine/save';
import { ACHIEVEMENTS } from '../engine/achievements';
import { formatDate } from '../engine/calendar';
import { yearScore } from '../engine/ending';
import type { Tone } from '../engine/types';
import { useGame } from './context';
import { money } from './format';

export function Ledger({ onLoad }: { onLoad?: (s: import('../engine/types').GameState) => void }) {
  const { game: s } = useGame();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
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
        <h2>
          成就 <small>{ACHIEVEMENTS.filter((a) => s.flags[`ach_${a.id}`] !== undefined).length}/{ACHIEVEMENTS.length}</small>
        </h2>
        <ul className="ach-grid">
          {ACHIEVEMENTS.map((a) => {
            const day = s.flags[`ach_${a.id}`];
            return (
              <li key={a.id} className={day !== undefined ? 'got' : ''} title={day !== undefined ? `第 ${day + 1} 天达成` : '未达成'}>
                <span className="ach-icon">{day !== undefined ? a.icon : '🔒'}</span>
                <b>{a.name}</b>
                <small>{a.desc}</small>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="panel">
        <h2>存档</h2>
        <p className="muted">每过一天自动存在本机浏览器。换设备可导出存档文件。</p>
        <div className="btns">
          <button
            onClick={() => {
              const blob = new Blob([exportSave(s)], { type: 'application/json' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = `酱园存档-第${s.day + 1}天.json`;
              a.click();
              URL.revokeObjectURL(a.href);
            }}
          >
            导出存档
          </button>
          <button onClick={() => fileRef.current?.click()}>导入存档</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const loaded = importSave(await f.text());
              setMsg(loaded ? '读档成功。' : '这个文件不是酱园存档。');
              if (loaded) onLoad?.(loaded);
              e.target.value = '';
            }}
          />
        </div>
        {msg && <p className="muted">{msg}</p>}
        <p className="muted small">快捷键：空格 结束今天 · R 老规矩排工 · P 暂停/播放 · 1—6 切分区</p>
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
