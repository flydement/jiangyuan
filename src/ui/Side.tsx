import { formatDate } from '../engine/calendar';
import { WEATHER_ICONS } from '../engine/config';
import { masterPresent } from '../engine/state';
import { currentSteps } from '../engine/tutorial';
import { useGame } from './context';
import { money } from './format';

export function Side() {
  const { game: s, dispatch } = useGame();
  const steps = currentSteps(s);
  const sum = s.lastSummary;
  return (
    <aside className="side">
      {s.tutorial.active && (
        <section className="card tutorial">
          <header>
            <h3>顾伯带你上手</h3>
            <button className="ghost small" onClick={() => dispatch({ type: 'skipTutorial' })}>
              跳过引导
            </button>
          </header>
          {steps.length ? (
            <ol>
              {steps.map((t) => (
                <li key={t.key}>
                  <b>{t.title}</b>
                  <p>{t.hint}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">今天的事都做完了，点「结束今天」。</p>
          )}
        </section>
      )}

      <section className="card">
        <h3>下午跑外</h3>
        {s.afternoonUsed ? (
          <p className="muted">今天下午已经安排了。</p>
        ) : (
          <div className="afternoon">
            <button onClick={() => dispatch({ type: 'afternoon', act: 'hawk' })} title="今天零打销量 ×1.5">
              门口吆喝零打
            </button>
            <button onClick={() => dispatch({ type: 'afternoon', act: 'visit' })} title="口碑 +6">
              镇上走访送样
            </button>
            <button disabled={!masterPresent(s)} onClick={() => dispatch({ type: 'afternoon', act: 'learn' })} title="学满 20 次你也会看曲">
              跟顾伯学艺
            </button>
            {!!s.flags.eshop && (
              <button className="hot" onClick={() => dispatch({ type: 'afternoon', act: 'live' })} title="今天网店销量 ×3">
                📱 直播带货
              </button>
            )}
            <button className="ghost" onClick={() => dispatch({ type: 'afternoon', act: 'rest' })}>
              歇一歇
            </button>
          </div>
        )}
        <p className="muted small">送货在「铺子」的订单里。</p>
      </section>

      {sum && (
        <section className="card">
          <h3>
            昨天 {WEATHER_ICONS[sum.weather]} <small>{formatDate(sum.day)}</small>
          </h3>
          <p>零打进账 {money(sum.retail)}</p>
        </section>
      )}

      <section className="card">
        <h3>最近</h3>
        <ol className="log mini">
          {s.log.slice(0, 8).map((l, i) => (
            <li key={i} className={`tone-${l.tone}`}>
              {l.text}
            </li>
          ))}
        </ol>
      </section>

      {s.modifiers.length > 0 && (
        <section className="card">
          <h3>近期影响</h3>
          <ul className="plain">
            {s.modifiers.map((m) => (
              <li key={m.id}>
                {m.label} <small className="muted">还剩 {m.until - s.day + 1} 天</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
