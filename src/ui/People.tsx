import { APPRENTICE_GOAL, HIRE, SALES } from '../engine/config';
import { useGame } from './context';
import { money } from './format';

export function People() {
  const { game: s, dispatch } = useGame();
  const hasApprentice = s.staff.some((p) => p.apprentice >= 0 && !p.graduated);
  const payroll = s.staff.reduce((a, p) => a + p.salary, 0);
  return (
    <section className="people">
      <div className="panel wide">
        <h2>
          人手 <small>月工资 {money(payroll)}</small>
        </h2>
        <div className="staff-grid">
          <article className="staff-card me">
            <h3>你（店主）</h3>
            <p>每天 2 工分。下午跑外：吆喝、送货、学艺。</p>
            <p>
              看曲手艺 <progress max={20} value={s.playerCraft} /> {s.playerCraft}/20
            </p>
          </article>
          {s.staff.map((p) => (
            <article key={p.id} className={`staff-card ${p.awayDays > 0 ? 'away' : ''}`}>
              <h3>
                {p.name} <small>{p.role === 'master' ? '老师傅' : p.role === 'sales' ? '销售' : p.graduated ? '出师帮工' : '帮工'}</small>
              </h3>
              <p>
                月薪 {money(p.salary)}
                {p.role === 'sales' ? ' + 2% 提成 · 跑酒楼、商超、收账' : ` · ${p.points} 工分/天`}
              </p>
              {p.awayDays > 0 && <p className="neg">{p.awayDays > 1 ? `休息中，还要 ${p.awayDays} 天` : '明天到岗'}</p>}
              {p.role === 'master' && <p className="muted">会看曲、带徒。顾伯年纪大了，换季容易病。</p>}
              {p.role === 'helper' && p.apprentice >= 0 && (
                <p>
                  拜师 <progress max={APPRENTICE_GOAL} value={p.apprentice} /> {p.graduated ? '已出师' : `${p.apprentice}/${APPRENTICE_GOAL}`}
                </p>
              )}
              {p.role === 'helper' && p.apprentice < 0 && (
                <button disabled={hasApprentice} onClick={() => dispatch({ type: 'apprentice', staffId: p.id })} title="顾伯每天分 1 工分带徒，60 天出师">
                  拜顾伯为师
                </button>
              )}
              {p.role !== 'master' && !['kun', 'lan'].includes(p.id) && (
                <button className="ghost" onClick={() => dispatch({ type: 'fire', staffId: p.id })}>
                  辞退
                </button>
              )}
            </article>
          ))}
        </div>
        <div className="btns">
          <button className="btn-primary" onClick={() => dispatch({ type: 'hire' })}>
            招一个帮工 <small>{money(HIRE.salary)}/月，+{HIRE.points} 工分</small>
          </button>
          {!s.staff.some((p) => p.role === 'sales') && (
            <button onClick={() => dispatch({ type: 'hireSales' })} title="口碑到「镇上有名」可请">
              请销售{SALES.name} <small>{money(SALES.salary)}/月 + 2% 提成</small>
            </button>
          )}
        </div>
        <p className="muted">顾伯退休前，最好有人出师接班。出师的徒弟能在顾伯不在时看曲，也算老字号评选里的“传承”。</p>
      </div>
    </section>
  );
}
