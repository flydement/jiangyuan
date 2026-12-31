import { createContext, useContext } from 'react';
import type { Action, ActionResult } from '../engine/actions';
import type { GameState } from '../engine/types';

export interface GameCtxValue {
  game: GameState;
  dispatch: (a: Action) => ActionResult;
}

export const GameCtx = createContext<GameCtxValue | null>(null);

export function useGame(): GameCtxValue {
  const v = useContext(GameCtx);
  if (!v) throw new Error('GameCtx missing');
  return v;
}
