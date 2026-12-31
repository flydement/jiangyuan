import type { GameState } from './types';

const KEY = 'jiangyuan.save.v1';

export function saveGame(s: GameState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* 存档失败（隐私模式/空间满）不影响游玩 */
  }
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    if (s?.version !== 1 || !Array.isArray(s.vats)) return null;
    s.notices ??= [];
    s.pendingEvents ??= [];
    s.resun ??= [];
    return s;
  } catch {
    return null;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export const hasSave = () => {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
};
