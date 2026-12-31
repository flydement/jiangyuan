import { useState } from 'react';
import { LABELS, LABEL_CHANGE_COST, LABEL_COLORS } from '../engine/config';
import type { LabelStyle } from '../engine/types';
import { useGame } from './context';

/** 瓶贴画板：实时预览一瓶恒丰酱油 */
export function BottlePreview({ style, color, motto, size = 150 }: { style: LabelStyle; color: string; motto: string; size?: number }) {
  const kraft = style === 'kraft';
  return (
    <svg className="bottle-svg" viewBox="0 0 100 200" width={size * 0.5} height={size} role="img" aria-label={`瓶贴预览：${motto}`}>
      <defs>
        <linearGradient id="glass" x1="0" x2="1">
          <stop offset="0" stopColor="#2a1206" />
          <stop offset="0.35" stopColor="#4a2410" />
          <stop offset="0.5" stopColor="#6b3a1c" />
          <stop offset="1" stopColor="#1d0c04" />
        </linearGradient>
        <pattern id="paper" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="#d8b98a" />
          <circle cx="2" cy="3" r="0.6" fill="#c4a272" />
          <circle cx="5" cy="1" r="0.4" fill="#e6caa0" />
        </pattern>
      </defs>
      <rect x="40" y="4" width="20" height="14" rx="2" fill={kraft ? '#7a5a3a' : color} />
      {kraft && <path d="M38 16 h24 M40 12 l-4 10 M60 12 l4 10" stroke="#c9a36a" strokeWidth="1.2" fill="none" />}
      <path d="M42 18 h16 v18 q0 10 14 20 q8 6 8 18 v110 q0 8 -8 8 h-44 q-8 0 -8 -8 v-110 q0 -12 8 -18 q14 -10 14 -20 z" fill="url(#glass)" />
      <path d="M26 80 q2 -8 6 -10 v100 q-4 -2 -6 -8 z" fill="rgb(255 255 255 / 0.12)" />
      {kraft ? (
        <g>
          <rect x="24" y="92" width="52" height="70" fill="url(#paper)" stroke="#8a6a44" strokeWidth="0.8" />
          <rect x="28" y="96" width="44" height="62" fill="none" stroke={color} strokeWidth="1" />
          <text x="50" y="114" textAnchor="middle" fontSize="13" fill={color} fontFamily="'Kaiti SC','STKaiti',serif" fontWeight="700">恒丰</text>
          <text x="50" y="130" textAnchor="middle" fontSize="8" fill="#3b2414" fontFamily="'Kaiti SC','STKaiti',serif">酱园</text>
          <text x="50" y="150" textAnchor="middle" fontSize="5" fill="#3b2414" fontFamily="'Songti SC',serif">{motto}</text>
          <circle cx="66" cy="152" r="4" fill={color} />
          <text x="66" y="154" textAnchor="middle" fontSize="4" fill="#fff">印</text>
        </g>
      ) : (
        <g>
          <rect x="24" y="96" width="52" height="60" rx="6" fill="#f7f3ea" />
          <rect x="24" y="96" width="52" height="16" rx="6" fill={color} />
          <rect x="24" y="106" width="52" height="6" fill={color} />
          <text x="50" y="108" textAnchor="middle" fontSize="6" fill="#fff" fontFamily="system-ui,sans-serif" fontWeight="700" letterSpacing="1">HENGFENG</text>
          <text x="50" y="128" textAnchor="middle" fontSize="11" fill="#222" fontFamily="system-ui,sans-serif" fontWeight="700">恒丰酱油</text>
          <text x="50" y="142" textAnchor="middle" fontSize="5" fill="#555" fontFamily="system-ui,sans-serif">{motto}</text>
          <rect x="34" y="147" width="32" height="3" rx="1.5" fill={color} opacity="0.4" />
        </g>
      )}
    </svg>
  );
}

export function LabelDesigner() {
  const { game: s, dispatch } = useGame();
  const [style, setStyle] = useState<LabelStyle>(s.label.style);
  const [color, setColor] = useState(s.label.color);
  const [motto, setMotto] = useState(s.label.motto);
  const changed = style !== s.label.style || color !== s.label.color || motto !== s.label.motto;
  return (
    <div className="panel label-designer">
      <h2>
        瓶贴画板 <small>现用：{LABELS[s.label.style].name}</small>
      </h2>
      <div className="label-body">
        <div className="label-preview">
          <BottlePreview style={style} color={color} motto={motto} size={170} />
        </div>
        <div className="label-form">
          <div className="seg">
            {(Object.keys(LABELS) as LabelStyle[]).map((k) => (
              <button key={k} className={style === k ? 'on' : ''} onClick={() => setStyle(k)}>
                {LABELS[k].name}
                <small>{LABELS[k].desc}</small>
              </button>
            ))}
          </div>
          <div className="swatches" role="radiogroup" aria-label="主色">
            {LABEL_COLORS.map((c) => (
              <button key={c} className={`swatch ${color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c} />
            ))}
          </div>
          <label className="motto">
            标语
            <input value={motto} maxLength={10} onChange={(e) => setMotto(e.target.value)} />
          </label>
          <p className="muted small">
            零打 ×{LABELS[style].retail} · 网店 ×{LABELS[style].online} · 商超单量 ×{LABELS[style].bulk}
            {style !== s.label.style && <>，换风格设计费 ¥{LABEL_CHANGE_COST.toLocaleString()}</>}
          </p>
          <button className="btn-primary" disabled={!changed} onClick={() => dispatch({ type: 'setLabel', style, color, motto })}>
            印新瓶贴
          </button>
        </div>
      </div>
    </div>
  );
}
