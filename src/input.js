// Action-mapped input system with edge vs held separation, discrete action buffering,
// physical key codes, and last-input-wins mouse/keyboard aiming with a 3px deadzone.

import { CANVAS_WIDTH, CANVAS_HEIGHT, INPUT_CONFIG } from './config.js';

const KEY_BINDINGS = Object.freeze({
  KeyA: 'tiltLeft',
  ArrowLeft: 'tiltLeft',
  KeyD: 'tiltRight',
  ArrowRight: 'tiltRight',
  Space: 'vent',
  KeyR: 'restart',
  KeyP: 'pause',
  Escape: 'pause',
  KeyQ: 'switchPrev',
  KeyE: 'switchNext',
  KeyM: 'mute',
  Enter: 'confirm',
});

const EDGE_ACTIONS = new Set(['restart', 'pause', 'switchPrev', 'switchNext', 'mute', 'confirm']);

export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Map();
    this.pressedAt = new Map();
    this.gameTime = 0;

    // Last-input-wins aiming state
    this.inputMode = 'keyboard'; // 'keyboard' | 'mouse'
    this.mouseX = CANVAS_WIDTH * 0.5;
    this.mouseY = CANVAS_HEIGHT * 0.5;
    this._lastRawMouseX = null;
    this._lastRawMouseY = null;
    this.mouseDown = false;
    this.pendingClick = null;

    this._boundKeyDown = (e) => this._onKeyDown(e);
    this._boundKeyUp = (e) => this._onKeyUp(e);
    this._boundPointerMove = (e) => this._onPointerMove(e);
    this._boundPointerDown = (e) => this._onPointerDown(e);
    this._boundPointerUp = () => this._onPointerUp();
    this._boundBlur = () => this.clearAll();
  }

  attach() {
    window.addEventListener('keydown', this._boundKeyDown);
    window.addEventListener('keyup', this._boundKeyUp);
    window.addEventListener('blur', this._boundBlur);
    if (this.canvas) {
      this.canvas.addEventListener('pointermove', this._boundPointerMove);
      this.canvas.addEventListener('pointerdown', this._boundPointerDown);
      window.addEventListener('pointerup', this._boundPointerUp);
    }
  }

  detach() {
    window.removeEventListener('keydown', this._boundKeyDown);
    window.removeEventListener('keyup', this._boundKeyUp);
    window.removeEventListener('blur', this._boundBlur);
    if (this.canvas) {
      this.canvas.removeEventListener('pointermove', this._boundPointerMove);
      this.canvas.removeEventListener('pointerdown', this._boundPointerDown);
      window.removeEventListener('pointerup', this._boundPointerUp);
    }
  }

  advanceTime(dt) {
    this.gameTime += dt;
  }

  clearBuffers() {
    this.pressedAt.clear();
    this.pendingClick = null;
  }

  clearAll() {
    this.held.clear();
    this.clearBuffers();
    this.mouseDown = false;
  }

  isHeld(action) {
    return this.held.get(action) === true;
  }

  getTiltAxis() {
    const left = this.isHeld('tiltLeft') ? -1 : 0;
    const right = this.isHeld('tiltRight') ? 1 : 0;
    return left + right;
  }

  consume(action) {
    const t = this.pressedAt.get(action);
    if (t === undefined) return false;
    if (this.gameTime - t > INPUT_CONFIG.actionBufferSeconds) {
      this.pressedAt.delete(action);
      return false;
    }
    this.pressedAt.delete(action);
    return true;
  }

  consumeClick() {
    const click = this.pendingClick;
    this.pendingClick = null;
    return click;
  }

  _onKeyDown(e) {
    const action = KEY_BINDINGS[e.code];
    if (!action) return;

    if (e.code === 'Space' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
    }

    if (action === 'tiltLeft' || action === 'tiltRight') {
      this.inputMode = 'keyboard';
    }

    this.held.set(action, true);
    if (!e.repeat && EDGE_ACTIONS.has(action)) {
      this.pressedAt.set(action, this.gameTime);
    }
  }

  _onKeyUp(e) {
    const action = KEY_BINDINGS[e.code];
    if (!action) return;
    this.held.set(action, false);
  }

  _toCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT;
    return { x, y };
  }

  _onPointerMove(e) {
    const { x, y } = this._toCanvasCoords(e);
    if (this._lastRawMouseX === null || this._lastRawMouseY === null) {
      this._lastRawMouseX = e.clientX;
      this._lastRawMouseY = e.clientY;
      this.mouseX = x;
      this.mouseY = y;
      return;
    }

    const dx = e.clientX - this._lastRawMouseX;
    const dy = e.clientY - this._lastRawMouseY;
    const distSq = dx * dx + dy * dy;
    const thresh = INPUT_CONFIG.mouseMoveThresholdPx;

    if (distSq >= thresh * thresh) {
      this._lastRawMouseX = e.clientX;
      this._lastRawMouseY = e.clientY;
      this.mouseX = x;
      this.mouseY = y;
      this.inputMode = 'mouse';
    }
  }

  _onPointerDown(e) {
    const { x, y } = this._toCanvasCoords(e);
    this.mouseX = x;
    this.mouseY = y;
    this._lastRawMouseX = e.clientX;
    this._lastRawMouseY = e.clientY;
    this.mouseDown = true;
    this.pendingClick = { x, y, button: e.button };
  }

  _onPointerUp() {
    this.mouseDown = false;
  }
}
