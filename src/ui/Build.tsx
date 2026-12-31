import { COSTS, FACILITIES, REP_NAMES, YARD_LEVELS } from '../engine/config';
import type { FacilityId } from '../engine/types';
import { useGame } from './context';
import { money } from './format';

export function Build() {
  const { game: s, dispatch } = useGame();
  const lv = YARD_LEVELS[s.yardLevel];
  const next = YARD_LEVELS[s.yardLevel + 1];
  const broken = s.vats.filter((v) => v.status === 'broken');
  return (
    <section className="build">
      <div className="panel">
        <h2>
          酱园等级 <small>{lv.name}</small>
        </h2>
        <p>
          缸 {s.vats.length}/{lv.maxVats} 口（能用 {s.vats.length - broken.length}）
        </p>
        {next ? (
          <>
            <p className="muted">
              下一级「{next.name}」：口碑到「{REP_NAMES[next.minRep]}」，花 {money(next.cost)}，能摆 {next.maxVats} 口缸，曲房扩到 {next.koji} 批。
            </p>
            <button className="btn-primary" onClick={() => dispatch({ type: 'upgradeYard' })}>
              扩园
            </button>
          </>
        ) : (
          <p>已经是最高等级。</p>
        )}
      </div>

      <div className="panel">
        <h2>缸</h2>
        <div className="btns">
          <button onClick={() => dispatch({ type: 'buyVat' })}>添一口新缸 {money(COSTS.newVat)}</button>
        </div>
        {broken.length > 0 && (
          <>
            <h3>待修的旧缸（{money(COSTS.repairVat)} + 1 工分）</h3>
            <div className="btns">
              {broken.map((v) => (
                <button key={v.id} onClick={() => dispatch({ type: 'repair', vatId: v.id })}>
                  修 {v.name}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="panel wide">
        <h2>设施</h2>
        <div className="facility-grid">
          {(Object.keys(FACILITIES) as FacilityId[]).map((id) => {
            const f = FACILITIES[id];
            const has = s.facilities[id];
            const locked = s.yardLevel + 1 < f.minYard;
            return (
              <article key={id} className={`facility ${has ? 'owned' : ''}`}>
                <h3>{f.name}</h3>
                <p>{f.desc}</p>
                {has ? (
                  <p className="good">已建好</p>
                ) : (
                  <button disabled={locked} onClick={() => dispatch({ type: 'build', id })}>
                    {locked ? `要「${YARD_LEVELS[f.minYard - 1].name}」` : `建造 ${money(f.cost)}`}
                  </button>
                )}
              </article>
            );
          })}
        </div>
        <p className="muted">电商直播、文旅体验区、鱼露在后续版本开放。</p>
      </div>

      {s.loan > 0 && (
        <div className="panel">
          <h2>信用社贷款</h2>
          <p>
            欠 {money(s.loan)}，月息 0.8%（每月 {money(s.loan * 0.008)}）。
          </p>
          <button onClick={() => dispatch({ type: 'repayLoan' })}>一次还清</button>
        </div>
      )}
    </section>
  );
}
