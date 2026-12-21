// Explicit game state machine: menu, playing, paused, won, lost.

export const GAME_STATES = Object.freeze({
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  WON: 'won',
  LOST: 'lost',
});

const ALLOWED_TRANSITIONS = Object.freeze({
  [GAME_STATES.MENU]: new Set([GAME_STATES.PLAYING]),
  [GAME_STATES.PLAYING]: new Set([
    GAME_STATES.PAUSED,
    GAME_STATES.WON,
    GAME_STATES.LOST,
    GAME_STATES.PLAYING, // instant restart (R)
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.PAUSED]: new Set([
    GAME_STATES.PLAYING,
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.WON]: new Set([
    GAME_STATES.PLAYING,
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.LOST]: new Set([
    GAME_STATES.PLAYING,
    GAME_STATES.MENU,
  ]),
});

export class GameStateMachine {
  constructor(initialState = GAME_STATES.MENU) {
    this.state = initialState;
    this._listeners = new Set();
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  canTransition(nextState) {
    const allowed = ALLOWED_TRANSITIONS[this.state];
    return Boolean(allowed && allowed.has(nextState));
  }

  transition(nextState, meta = null) {
    if (!this.canTransition(nextState)) {
      return false;
    }
    const prev = this.state;
    this.state = nextState;
    for (const fn of this._listeners) {
      fn(nextState, prev, meta);
    }
    return true;
  }

  is(state) {
    return this.state === state;
  }
}
