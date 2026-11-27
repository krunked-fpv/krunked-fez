// ============================================================================
// krunked FEZ — Keyboard Input Driver
// Remappable keybinds persisted safely in localStorage, edge-triggered press
// tracking cleared each sampleFrame(), and headless/Node-safe listeners.
// ============================================================================

import type { InputFrame } from '../contracts/index.ts';

export type KeybindAction =
  | 'moveLeft'
  | 'moveRight'
  | 'moveUp'
  | 'moveDown'
  | 'jump'
  | 'action'
  | 'rotateLeft'
  | 'rotateRight'
  | 'map'
  | 'inventory'
  | 'firstPerson'
  | 'pause'
  | 'zoomIn'
  | 'zoomOut';

export const KEYBIND_ACTIONS: readonly KeybindAction[] = [
  'moveLeft',
  'moveRight',
  'moveUp',
  'moveDown',
  'jump',
  'action',
  'rotateLeft',
  'rotateRight',
  'map',
  'inventory',
  'firstPerson',
  'pause',
  'zoomIn',
  'zoomOut',
] as const;

export const DEFAULT_KEYBINDS: Readonly<Record<KeybindAction, string>> = {
  moveLeft: 'ArrowLeft',
  moveRight: 'ArrowRight',
  moveUp: 'ArrowUp',
  moveDown: 'ArrowDown',
  jump: 'Space',
  action: 'KeyF',
  rotateLeft: 'KeyQ',
  rotateRight: 'KeyE',
  map: 'Tab',
  inventory: 'KeyI',
  firstPerson: 'KeyV',
  pause: 'Escape',
  zoomIn: 'Equal',
  zoomOut: 'Minus',
};

export const SECONDARY_KEYBINDS: Readonly<Record<KeybindAction, readonly string[]>> = {
  moveLeft: ['KeyA'],
  moveRight: ['KeyD'],
  moveUp: ['KeyW'],
  moveDown: ['KeyS'],
  jump: ['KeyZ'],
  action: ['Enter', 'KeyX'],
  rotateLeft: [],
  rotateRight: [],
  map: ['KeyM'],
  inventory: [],
  firstPerson: ['AltLeft'],
  pause: [],
  zoomIn: ['BracketRight'],
  zoomOut: ['BracketLeft'],
};

const PREVENT_DEFAULT_CODES = new Set<string>([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
  'Tab',
  'AltLeft',
]);

const MODIFIER_ONLY_CODES = new Set<string>([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'MetaLeft',
  'MetaRight',
  'CapsLock',
]);

const DEFAULT_STORAGE_KEY = 'krunked_fez_keybinds_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface KeyboardSample extends Omit<InputFrame, 'device'> {
  hasActivity: boolean;
}

export interface KeyboardDriverOptions {
  target?: EventTarget | null;
  storage?: StorageLike | null;
  storageKey?: string;
  onActivity?: () => void;
}

function isKeybindAction(value: string): value is KeybindAction {
  return (KEYBIND_ACTIONS as readonly string[]).includes(value);
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }
  const el = target as { tagName?: string; isContentEditable?: boolean };
  if (el.isContentEditable) {
    return true;
  }
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted storage environment
  }
  return null;
}

export class KeyboardDriver {
  private readonly target: EventTarget | null;
  private readonly storage: StorageLike | null;
  private readonly storageKey: string;
  private readonly onActivity?: () => void;

  private primaryBinds: Record<KeybindAction, string> = { ...DEFAULT_KEYBINDS };
  private codeToAction = new Map<string, KeybindAction>();
  private heldCodes = new Set<string>();
  private pressedEdges = new Set<KeybindAction>();
  private activityPending = false;
  private disposed = false;

  private readonly boundKeyDown: EventListener;
  private readonly boundKeyUp: EventListener;
  private readonly boundBlur: EventListener;
  private readonly boundVisibilityChange: EventListener;

  constructor(options: KeyboardDriverOptions = {}) {
    this.target =
      options.target !== undefined
        ? options.target
        : typeof window !== 'undefined'
          ? window
          : null;
    this.storage = options.storage !== undefined ? options.storage : getDefaultStorage();
    this.storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
    this.onActivity = options.onActivity;

    this.loadFromStorage();
    this.rebuildCodeMap();

    this.boundKeyDown = (event: Event) => this.onKeyDownEvent(event as KeyboardEvent);
    this.boundKeyUp = (event: Event) => this.onKeyUpEvent(event as KeyboardEvent);
    this.boundBlur = () => this.clearHeldState();
    this.boundVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        this.clearHeldState();
      }
    };

    if (this.target) {
      this.target.addEventListener('keydown', this.boundKeyDown);
      this.target.addEventListener('keyup', this.boundKeyUp);
      this.target.addEventListener('blur', this.boundBlur);
    }
    if (typeof document !== 'undefined' && this.target === (typeof window !== 'undefined' ? window : null)) {
      document.addEventListener('visibilitychange', this.boundVisibilityChange);
    }
  }

  private loadFromStorage(): void {
    if (!this.storage) {
      return;
    }
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) {
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        return;
      }
      const record = parsed as Record<string, unknown>;
      for (const action of KEYBIND_ACTIONS) {
        const value = record[action];
        if (typeof value === 'string' && value.length > 0) {
          this.primaryBinds[action] = value;
        }
      }
    } catch {
      // Ignore corrupt or inaccessible localStorage
    }
  }

  private saveToStorage(): void {
    if (!this.storage) {
      return;
    }
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(this.primaryBinds));
    } catch {
      // Ignore quota / security errors
    }
  }

  private rebuildCodeMap(): void {
    this.codeToAction.clear();
    // Primary bindings always take precedence
    for (const action of KEYBIND_ACTIONS) {
      const primary = this.primaryBinds[action];
      if (primary) {
        this.codeToAction.set(primary, action);
      }
    }
    // Secondary bindings attach only when not overridden by any primary binding
    for (const action of KEYBIND_ACTIONS) {
      const secondaries = SECONDARY_KEYBINDS[action];
      for (const code of secondaries) {
        if (!this.codeToAction.has(code)) {
          this.codeToAction.set(code, action);
        }
      }
    }
  }

  private onKeyDownEvent(e: KeyboardEvent): void {
    if (this.disposed) {
      return;
    }
    if (isEditableElement(e.target)) {
      return;
    }
    const code = e.code;
    if (!code) {
      return;
    }
    const action = this.codeToAction.get(code);
    if (action && PREVENT_DEFAULT_CODES.has(code)) {
      e.preventDefault?.();
    }
    this.handleKeyDown(code, Boolean(e.repeat));
  }

  private onKeyUpEvent(e: KeyboardEvent): void {
    if (this.disposed) {
      return;
    }
    if (!e.code) {
      return;
    }
    this.handleKeyUp(e.code);
  }

  public handleKeyDown(code: string, repeat = false): void {
    if (this.disposed || !code) {
      return;
    }
    const action = this.codeToAction.get(code);
    if (code !== 'F9' && (action || !MODIFIER_ONLY_CODES.has(code))) {
      this.activityPending = true;
      this.onActivity?.();
    }
    if (!action) {
      return;
    }
    const wasHeld = this.heldCodes.has(code);
    this.heldCodes.add(code);
    if (!repeat && !wasHeld) {
      this.pressedEdges.add(action);
    }
  }

  public handleKeyUp(code: string): void {
    if (this.disposed || !code) {
      return;
    }
    this.heldCodes.delete(code);
  }

  public clearHeldState(): void {
    this.heldCodes.clear();
    this.pressedEdges.clear();
  }

  private isActionHeld(action: KeybindAction): boolean {
    for (const code of this.heldCodes) {
      if (this.codeToAction.get(code) === action) {
        return true;
      }
    }
    return false;
  }

  public sampleFrame(): KeyboardSample {
    const left = this.isActionHeld('moveLeft');
    const right = this.isActionHeld('moveRight');
    const up = this.isActionHeld('moveUp');
    const down = this.isActionHeld('moveDown');

    const moveX = (right ? 1 : 0) - (left ? 1 : 0);
    const moveY = (up ? 1 : 0) - (down ? 1 : 0);

    const jumpHeld = this.isActionHeld('jump');
    const actionHeld = this.isActionHeld('action');

    const jumpPressed = this.pressedEdges.has('jump');
    const actionPressed = this.pressedEdges.has('action');
    const rotateLeftPressed = this.pressedEdges.has('rotateLeft');
    const rotateRightPressed = this.pressedEdges.has('rotateRight');
    const mapPressed = this.pressedEdges.has('map');
    const inventoryPressed = this.pressedEdges.has('inventory');
    const firstPersonPressed = this.pressedEdges.has('firstPerson');
    const pausePressed = this.pressedEdges.has('pause');
    const zoomInPressed = this.pressedEdges.has('zoomIn');
    const zoomOutPressed = this.pressedEdges.has('zoomOut');

    let hasBoundHeld = false;
    for (const code of this.heldCodes) {
      if (this.codeToAction.has(code)) {
        hasBoundHeld = true;
        break;
      }
    }

    const hasActivity = this.activityPending || hasBoundHeld || this.pressedEdges.size > 0;

    // Clear all edge-triggered presses and pending activity for the next frame
    this.pressedEdges.clear();
    this.activityPending = false;

    return {
      moveX,
      moveY,
      lookX: 0,
      lookY: 0,
      jumpHeld,
      jumpPressed,
      actionHeld,
      actionPressed,
      rotateLeftPressed,
      rotateRightPressed,
      mapPressed,
      inventoryPressed,
      firstPersonPressed,
      pausePressed,
      zoomInPressed,
      zoomOutPressed,
      hasActivity,
    };
  }

  public getKeybinds(): Record<string, string> {
    return { ...this.primaryBinds };
  }

  public getCodesForAction(action: KeybindAction): string[] {
    const codes: string[] = [];
    for (const [code, mappedAction] of this.codeToAction.entries()) {
      if (mappedAction === action) {
        codes.push(code);
      }
    }
    return codes;
  }

  public setKeybind(action: string, code: string): void {
    if (!isKeybindAction(action) || typeof code !== 'string' || code.trim().length === 0) {
      return;
    }
    const cleanCode = code.trim();
    const prevPrimary = this.primaryBinds[action];
    if (prevPrimary === cleanCode) {
      return;
    }

    // If another action currently owns cleanCode as its primary, swap so no action is orphaned
    for (const other of KEYBIND_ACTIONS) {
      if (other !== action && this.primaryBinds[other] === cleanCode) {
        this.primaryBinds[other] = prevPrimary;
        break;
      }
    }

    this.primaryBinds[action] = cleanCode;
    this.rebuildCodeMap();
    this.clearHeldState();
    this.saveToStorage();
  }

  public resetKeybinds(): void {
    this.primaryBinds = { ...DEFAULT_KEYBINDS };
    this.rebuildCodeMap();
    this.clearHeldState();
    if (this.storage) {
      try {
        this.storage.removeItem(this.storageKey);
      } catch {
        // Ignore storage error
      }
    }
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.clearHeldState();
    if (this.target) {
      this.target.removeEventListener('keydown', this.boundKeyDown);
      this.target.removeEventListener('keyup', this.boundKeyUp);
      this.target.removeEventListener('blur', this.boundBlur);
    }
    if (typeof document !== 'undefined' && this.target === (typeof window !== 'undefined' ? window : null)) {
      document.removeEventListener('visibilitychange', this.boundVisibilityChange);
    }
  }
}
