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
    s.cellar ??= [];
    s.inventory.aged ??= [0, 0, 0, 0, 0];
    s.inventory.gift ??= [0, 0, 0, 0, 0];
    s.pricing.aged ??= 'normal';
    s.pricing.gift ??= 'normal';
    s.facilities.bottling ??= false;
    s.facilities.cellar ??= false;
    s.facilities.tourism ??= false;
    s.label ??= { style: 'kraft', color: '#8a2b1d', motto: '晒足一百八十天' };
    return s;
  } catch {
    return null;
  }
}

/** 导出/导入存档（JSON 文本） */
export function exportSave(s: GameState): string {
  return JSON.stringify(s);
}

export function importSave(text: string): GameState | null {
  try {
    const s = JSON.parse(text) as GameState;
    if (s?.version !== 1 || !Array.isArray(s.vats) || typeof s.day !== 'number') return null;
    localStorage.setItem(KEY, JSON.stringify(s));
    return loadGame();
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
