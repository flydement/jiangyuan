import type { Flavor } from '../engine/types';

const AXES: { key: keyof Flavor; label: string }[] = [
  { key: 'umami', label: '鲜' },
  { key: 'aroma', label: '香' },
  { key: 'body', label: '醇厚' },
  { key: 'color', label: '色泽' },
];

/** 风味四维雷达图 */
export function Radar({ flavor, size = 200 }: { flavor: Flavor; size?: number }) {
  const c = size / 2;
  const r = c - 40;
  const pt = (i: number, v: number) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / AXES.length;
    return [c + Math.cos(ang) * r * (v / 100), c + Math.sin(ang) * r * (v / 100)];
  };
  const poly = AXES.map((a, i) => pt(i, flavor[a.key]).join(',')).join(' ');
  return (
    <svg className="radar" viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={AXES.map((a) => `${a.label}${Math.round(flavor[a.key])}`).join('，')}>
      {[25, 50, 75, 100].map((lv) => (
        <polygon key={lv} className="radar-grid" points={AXES.map((_, i) => pt(i, lv).join(',')).join(' ')} />
      ))}
      {AXES.map((_, i) => {
        const [x, y] = pt(i, 100);
        return <line key={i} className="radar-axis" x1={c} y1={c} x2={x} y2={y} />;
      })}
      <polygon className="radar-shape" points={poly} />
      {AXES.map((a, i) => {
        const [x, y] = pt(i, 125);
        return (
          <text key={a.key} x={x} y={y} className="radar-label" textAnchor="middle" dominantBaseline="middle">
            {a.label} {Math.round(flavor[a.key])}
          </text>
        );
      })}
    </svg>
  );
}
