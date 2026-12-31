import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Action, gameReducer } from './engine/actions';
import { autoPauseReason } from './engine/autoplay';
import { clearSave, hasSave, loadGame, saveGame } from './engine/save';
import { createGame } from './engine/state';
import type { GameState } from './engine/types';
import { Build } from './ui/Build';
import { GameCtx } from './ui/context';
import { Koji } from './ui/Koji';
import { Ledger } from './ui/Ledger';
import { EndingModal, EventModal, NoticeModal } from './ui/Modals';
import { People } from './ui/People';
import { Shop } from './ui/Shop';
import { Side } from './ui/Side';
import { Start } from './ui/Start';
import { TopBar } from './ui/TopBar';
import { Yard } from './ui/Yard';
import { AchievementBanner, DayCurtain, FloatLayer } from './ui/Effects';
import { Help } from './ui/Help';
import { diffFx } from './ui/fx';
import { type Sfx, play, setAmbient, soundEnabled, toggleSound } from './ui/sound';

const SFX: Partial<Record<Action['type'], Sfx>> = {
  turn: 'turn', turnAll: 'turn', routine: 'turn', cover: 'cover', coverAll: 'cover', reinforce: 'cover', reinforceAll: 'cover',
  press: 'press', deliver: 'coin', sellDregs: 'coin', endDay: 'bell', packGift: 'coin',
};

const TABS = [
  { id: 'yard', name: '晒场', View: Yard },
  { id: 'koji', name: '曲房', View: Koji },
  { id: 'shop', name: '铺子', View: Shop },
  { id: 'people', name: '人手', View: People },
  { id: 'build', name: '扩园', View: Build },
  { id: 'ledger', name: '账本', View: Ledger },
] as const;
type TabId = (typeof TABS)[number]['id'];

const DAY_MS = 3000;

export default function App() {
  const [game, setGame] = useState<GameState | null>(null);
  const gameRef = useRef<GameState | null>(null);
  const [tab, setTab] = useState<TabId>('yard');
  const [speed, setSpeed] = useState(0);
  const [toast, setToast] = useState<{ text: string; bad: boolean; id: number } | null>(null);
  const [canContinue] = useState(hasSave);
  const [sound, setSound] = useState(soundEnabled);
  const [help, setHelp] = useState(false);
  const ackRef = useRef<Record<string, number>>({});
  const lastPause = useRef<{ text: string; soft: boolean } | null>(null);

  const showToast = useCallback((text: string, bad = false) => setToast({ text, bad, id: Date.now() }), []);

  const commit = useCallback((s: GameState) => {
    gameRef.current = s;
    setGame(s);
  }, []);

  const dispatch = useCallback(
    (a: Action) => {
      const cur = gameRef.current;
      if (!cur) return { ok: false, msg: '还没开张' };
      const { state, result } = gameReducer(cur, a);
      if (result.ok) {
        commit(state);
        diffFx(cur, state, a.type);
        const sfx = SFX[a.type];
        if (sfx) play(sfx);
      } else play('bad');
      if (result.msg) showToast(result.msg, !result.ok);
      return result;
    },
    [commit, showToast],
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // 每过一天自动存档
  useEffect(() => {
    if (game) saveGame(game);
  }, [game?.day, game?.ending, game]);

  // 自动推进：先按老规矩排工，再结束今天；遇事自动暂停
  useEffect(() => {
    if (!speed) return;
    const id = setInterval(() => {
      const cur = gameRef.current;
      if (!cur) return;
      const reason = autoPauseReason(cur, ackRef.current);
      if (reason) {
        setSpeed(0);
        lastPause.current = reason;
        showToast(`已暂停：${reason.text}${reason.soft ? '（再点播放就跳过）' : ''}`);
        return;
      }
      let { state } = gameReducer(cur, { type: 'routine' });
      state = gameReducer(state, { type: 'endDay' }).state;
      commit(state);
      diffFx(cur, state, 'auto');
    }, DAY_MS / speed);
    return () => clearInterval(id);
  }, [speed, commit, showToast]);

  // 切分区回到顶部
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab]);

  // 环境声跟着天气走
  useEffect(() => {
    if (game) setAmbient(game.weather.today.type === 'storm' ? 'storm' : game.weather.today.shown);
  }, [game?.weather.today.shown, game?.weather.today.type, sound, game]);

  // 快捷键：空格结束今天，R 老规矩，P 暂停，1—6 切分区
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const cur = gameRef.current;
      const el = e.target as HTMLElement | null;
      if (!cur || e.metaKey || e.ctrlKey || e.altKey) return;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
      if (cur.pendingEvents.length || cur.notices.length || cur.ending) return;
      if (e.key === ' ') {
        e.preventDefault();
        dispatch({ type: 'endDay' });
      } else if (e.key === 'r' || e.key === 'R') dispatch({ type: 'routine' });
      else if (e.key === 'p' || e.key === 'P') setSpeed((v) => (v ? 0 : 1));
      else if (/^[1-6]$/.test(e.key)) setTab(TABS[Number(e.key) - 1].id);
      else if (e.key === '?') setHelp((h) => !h);
      else if (e.key === 'Escape') setHelp(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  const endDay = () => {
    const r = dispatch({ type: 'endDay' });
    if (r.ok) setToast(null);
  };

  const ctx = useMemo(() => (game ? { game, dispatch } : null), [game, dispatch]);

  if (!game || !ctx) {
    return (
      <Start
        canContinue={canContinue}
        onContinue={() => {
          const s = loadGame();
          if (s) commit(s);
          else commit(createGame());
        }}
        onNew={() => {
          clearSave();
          commit(createGame());
        }}
      />
    );
  }

  const Tab = TABS.find((t) => t.id === tab)!;
  return (
    <GameCtx.Provider value={ctx}>
      <div className={`app wx-${game.weather.today.shown}`}>
        <TopBar
          speed={speed}
          setSpeed={(n) => {
            const lp = lastPause.current;
            if (n > 0 && lp?.soft && gameRef.current) ackRef.current[lp.text] = gameRef.current.day;
            lastPause.current = null;
            setSpeed(n);
          }}
          onEndDay={endDay}
          onHelp={() => setHelp(true)}
          sound={sound}
          onSound={() => game && setSound(toggleSound(game.weather.today.shown))}
          onMenu={() => {
            if (confirm('回到开始界面？进度已自动存档。')) {
              setSpeed(0);
              saveGame(game);
              gameRef.current = null;
              setGame(null);
            }
          }}
        />
        <nav className="tabs" aria-label="分区">
          {TABS.map((t) => (
            <button key={t.id} data-fx-anchor={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
              {t.name}
              {t.id === 'shop' && game.orders.some((o) => o.status === 'offer') && <i className="dot" aria-label="有新订单" />}
              {t.id === 'koji' && game.koji.batches.some((k) => k.ready) && <i className="dot" aria-label="曲出房了" />}
            </button>
          ))}
        </nav>
        <div className="layout">
          <main className="main view-enter" key={tab}>
            {Tab.id === 'ledger' ? <Ledger onLoad={commit} /> : <Tab.View />}
          </main>
          <Side />
        </div>
        {help && <Help onClose={() => setHelp(false)} />}
        <FloatLayer />
        <AchievementBanner />
        <DayCurtain enabled={speed <= 1} />
        <EventModal />
        <NoticeModal />
        <EndingModal
          onRestart={() => {
            clearSave();
            setSpeed(0);
            commit(createGame());
          }}
        />
        {toast && (
          <div key={toast.id} className={`toast ${toast.bad ? 'bad' : ''}`} role="status">
            {toast.text}
          </div>
        )}
      </div>
    </GameCtx.Provider>
  );
}
