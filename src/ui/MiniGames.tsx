import { useEffect, useMemo, useRef, useState } from 'react';
import { reducedMotion } from './fx';

/**
 * 亲手翻缸：按住缸面画圈。转满两圈完成。
 * 键盘用户可按住空格/回车代替（每次 +45°）。
 */
export function StirPad({ disabled, onDone }: { disabled?: boolean; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);
  const [deg, setDeg] = useState(0);
  const [done, setDone] = useState(false);
  const goal = 720;

  useEffect(() => {
    if (deg >= goal && !done) {
      setDone(true);
      onDone();
    }
  }, [deg, done, onDone]);

  const angleOf = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
  };
  const move = (e: React.PointerEvent) => {
    if (disabled || done || last.current === null) return;
    const a = angleOf(e);
    let d = a - last.current;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    last.current = a;
    setDeg((x) => Math.min(goal, x + Math.abs(d)));
  };
  const pct = deg / goal;
  return (
    <div className="stir">
      <div
        ref={ref}
        className={`stir-pad ${done ? 'done' : ''} ${disabled ? 'disabled' : ''}`}
        role="slider"
        aria-label="亲手翻缸：在缸面上画圈"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct * 100)}
        tabIndex={disabled ? -1 : 0}
        onPointerDown={(e) => {
          if (disabled || done) return;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          last.current = angleOf(e);
        }}
        onPointerMove={move}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
        onKeyDown={(e) => {
          if (disabled || done) return;
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            setDeg((x) => Math.min(goal, x + 45));
          }
        }}
        style={{ ['--stir' as string]: `${deg}deg` }}
      >
        <div className="stir-surface" />
        <div className="stir-paddle" />
        <svg viewBox="0 0 100 100" className="stir-ring" aria-hidden="true">
          <circle cx="50" cy="50" r="46" pathLength={100} strokeDasharray={`${pct * 100} 100`} />
        </svg>
      </div>
      <p className="muted small">{done ? '翻好了！' : disabled ? '今天翻过了或盖着' : '按住缸面画圈，转两圈（键盘：空格）'}</p>
    </div>
  );
}

interface Spot {
  id: number;
  x: number;
  y: number;
  r: number;
  hue: number;
}

/**
 * 看曲：在曲帘上找出发霉的斑点点掉。8 秒内挑得越干净，曲质加成越高（最多 +4）。
 */
export function KojiPick({ health, onFinish, onCancel }: { health: number; onFinish: (bonus: number) => void; onCancel: () => void }) {
  const spots = useMemo<Spot[]>(() => {
    const n = Math.max(3, Math.min(10, Math.round((100 - health) / 8) + 2));
    return Array.from({ length: n }, (_, i) => ({
      id: i,
      x: 8 + Math.random() * 84,
      y: 10 + Math.random() * 78,
      r: 10 + Math.random() * 10,
      hue: Math.random() < 0.5 ? 150 : 95,
    }));
  }, [health]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [left, setLeft] = useState(reducedMotion() ? 15 : 8);
  const finished = useRef(false);

  const finish = (p: Set<number>) => {
    if (finished.current) return;
    finished.current = true;
    const ratio = p.size / spots.length;
    onFinish(Math.round(ratio * 4));
  };

  useEffect(() => {
    if (left <= 0) {
      finish(picked);
      return;
    }
    const t = setTimeout(() => setLeft((x) => x - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  return (
    <div className="modal-backdrop">
      <div className="modal koji-pick" role="dialog" aria-modal="true" aria-labelledby="kp-title">
        <header>
          <h2 id="kp-title">顾伯带你看曲</h2>
          <span className={`timer ${left <= 3 ? 'neg' : ''}`}>{left} 秒</span>
        </header>
        <p className="muted">“黄绿的是好曲花，青黑的斑是杂菌，挑出来！”</p>
        <div className="koji-tray">
          {spots.map((sp) => (
            <button
              key={sp.id}
              className={`mold ${picked.has(sp.id) ? 'gone' : ''}`}
              style={{ left: `${sp.x}%`, top: `${sp.y}%`, width: sp.r * 2, height: sp.r * 2, ['--hue' as string]: sp.hue }}
              aria-label="霉斑"
              disabled={picked.has(sp.id)}
              onClick={() => {
                const p = new Set(picked).add(sp.id);
                setPicked(p);
                if (p.size === spots.length) finish(p);
              }}
            />
          ))}
        </div>
        <div className="btns">
          <span>
            挑掉 {picked.size}/{spots.length}
          </span>
          <button className="ghost" onClick={() => finish(picked)}>
            就这样
          </button>
          <button className="ghost" onClick={onCancel}>
            让顾伯自己看
          </button>
        </div>
      </div>
    </div>
  );
}
