import { EVENTS } from '../engine/events';
import { useGame } from './context';

export function EventModal() {
  const { game: s, dispatch } = useGame();
  const e = s.pendingEvents[0];
  if (!e) return null;
  const def = EVENTS[e.id];
  if (!def) return null;
  const choices = def.choices(s, e);
  return (
    <div className="modal-backdrop">
      <div className="modal event" role="dialog" aria-modal="true" aria-labelledby="ev-title">
        <header>
          <h2 id="ev-title">{def.title}</h2>
          {def.who && <span className="who">{def.who}</span>}
        </header>
        <p className="ev-text">{def.text(s, e)}</p>
        <div className="choices">
          {choices.map((c, i) => (
            <button key={i} disabled={!!c.disabled} onClick={() => dispatch({ type: 'chooseEvent', index: i })}>
              <b>{c.label}</b>
              {(c.disabled || c.desc) && <small>{c.disabled ?? c.desc}</small>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function NoticeModal() {
  const { game: s, dispatch } = useGame();
  const n = s.notices[0];
  if (!n || s.pendingEvents.length) return null;
  return (
    <div className="modal-backdrop">
      <div className="modal notice" role="dialog" aria-modal="true" aria-labelledby="nt-title">
        <h2 id="nt-title">{n.title}</h2>
        <p>{n.text}</p>
        <button className="btn-primary" autoFocus onClick={() => dispatch({ type: 'dismissNotice' })}>
          知道了
        </button>
      </div>
    </div>
  );
}

export function EndingModal({ onRestart }: { onRestart: () => void }) {
  const { game: s, dispatch } = useGame();
  const e = s.ending;
  if (!e) return null;
  return (
    <div className="modal-backdrop">
      <div className={`modal ending ending-${e.id}`} role="dialog" aria-modal="true" aria-labelledby="end-title">
        <p className="ending-kicker">结局</p>
        <h2 id="end-title">{e.title}</h2>
        <p>{e.text}</p>
        <table className="table compact">
          <tbody>
            {e.breakdown.map((b) => (
              <tr key={b.label}>
                <td>{b.label}</td>
                <td>{Math.round(b.value)}</td>
              </tr>
            ))}
            <tr>
              <td>
                <b>总分</b>
              </td>
              <td>
                <b>{Math.round(e.score)}</b>
              </td>
            </tr>
          </tbody>
        </table>
        <div className="btns center">
          {e.id !== 'closed' && (
            <button className="btn-primary" onClick={() => dispatch({ type: 'continueGame' })}>
              继续经营下一年
            </button>
          )}
          <button onClick={onRestart}>再开一局</button>
        </div>
      </div>
    </div>
  );
}
