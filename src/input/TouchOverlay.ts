// ============================================================================
// krunked FEZ — Strictly Touch-Activated Translucent Glass TouchOverlay
// HARD GATE #2:
// - Starts strictly hidden (visible = false, display = 'none', dataset.visible = 'false')
// - Auto-appears ONLY on touchstart or pointerdown with pointerType === 'touch'
// - NEVER shown on mouse events, keyboard, or gamepad
// - Auto-hides immediately upon notifyNonTouchInput('keyboard' | 'gamepad')
// - Multi-touch safe per-pointerId controls + safe-area responsive layout
//   for mobile portrait (390x844) and Tesla landscape (1280x720)
// ============================================================================

import type {
  InputDeviceKind,
  InputFrame,
  TouchOverlaySnapshot,
} from '../contracts/index.ts';

export type TouchButtonId = 'jump' | 'action' | 'rotateLeft' | 'rotateRight' | 'map' | 'pause';

export interface TouchOverlaySample extends Omit<InputFrame, 'device'> {
  hasActivity: boolean;
}

export interface TouchContainerLike {
  style: { display: string };
  dataset: Record<string, string | undefined>;
  innerHTML?: string;
  appendChild?: (node: Node) => Node;
  querySelector?: (selector: string) => Element | null;
}

export interface WindowTargetLike extends EventTarget {
  innerWidth?: number;
  innerHeight?: number;
}

export interface TouchOverlayOptions {
  windowTarget?: WindowTargetLike | null;
  mode?: 'auto' | 'off';
  onTouchActivate?: () => void;
}

const STYLE_ELEMENT_ID = 'krunked-fez-touch-overlay-style';

const TOUCH_OVERLAY_CSS = `
#touch-root,
.kf-touch-root {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 30;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  touch-action: none;
  font-family: 'Courier New', Courier, monospace;
}

.kf-touch-layer {
  position: absolute;
  inset: 0;
  padding-top: max(12px, env(safe-area-inset-top, 0px));
  padding-bottom: max(16px, env(safe-area-inset-bottom, 0px));
  padding-left: max(16px, env(safe-area-inset-left, 0px));
  padding-right: max(16px, env(safe-area-inset-right, 0px));
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  pointer-events: none;
}

.kf-touch-top {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  padding-top: 48px;
  width: 100%;
  pointer-events: none;
}

.kf-touch-pill {
  pointer-events: auto;
  touch-action: none;
  min-width: 68px;
  height: 36px;
  padding: 0 14px;
  border-radius: 6px;
  border: 2px solid rgba(244, 241, 232, 0.36);
  background: rgba(11, 14, 23, 0.46);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: rgba(244, 241, 232, 0.92);
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.1em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.14);
  transition: transform 60ms ease, border-color 80ms ease, background 80ms ease;
}

.kf-touch-pill.is-active {
  transform: scale(0.94);
  border-color: rgba(255, 190, 36, 0.92);
  background: rgba(255, 190, 36, 0.24);
  color: #ffdf80;
}

.kf-touch-bottom {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  width: 100%;
  pointer-events: none;
}

.kf-stick-zone {
  position: relative;
  pointer-events: auto;
  touch-action: none;
  width: 136px;
  height: 136px;
  border-radius: 16px;
  border: 2px solid rgba(244, 241, 232, 0.32);
  background: radial-gradient(circle at center, rgba(28, 38, 60, 0.42), rgba(11, 14, 23, 0.56));
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  box-shadow: 0 4px 18px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
}

.kf-stick-cross-h,
.kf-stick-cross-v {
  position: absolute;
  background: rgba(244, 241, 232, 0.18);
  pointer-events: none;
}

.kf-stick-cross-h {
  width: 84px;
  height: 22px;
  border-radius: 4px;
}

.kf-stick-cross-v {
  width: 22px;
  height: 84px;
  border-radius: 4px;
}

.kf-stick-puck {
  position: relative;
  width: 46px;
  height: 46px;
  border-radius: 10px;
  border: 2px solid rgba(255, 224, 140, 0.65);
  background: rgba(255, 190, 36, 0.24);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.28);
  pointer-events: none;
  will-change: transform;
}

.kf-stick-zone.is-active {
  border-color: rgba(255, 190, 36, 0.72);
}

.kf-actions-cluster {
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
}

.kf-rotate-row,
.kf-primary-row {
  display: flex;
  gap: 10px;
  pointer-events: none;
}

.kf-touch-btn {
  pointer-events: auto;
  touch-action: none;
  min-width: 64px;
  height: 58px;
  padding: 0 10px;
  border-radius: 10px;
  border: 2px solid rgba(244, 241, 232, 0.36);
  background: rgba(14, 20, 34, 0.5);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: rgba(244, 241, 232, 0.94);
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.08em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.16);
  transition: transform 55ms ease, border-color 70ms ease, background 70ms ease;
}

.kf-touch-btn--jump {
  min-width: 74px;
  height: 64px;
  border-color: rgba(255, 190, 36, 0.55);
}

.kf-touch-btn--rot {
  min-width: 64px;
  height: 44px;
  font-size: 12px;
  border-color: rgba(114, 224, 255, 0.44);
}

.kf-touch-btn.is-active {
  transform: scale(0.93);
  border-color: rgba(255, 190, 36, 0.96);
  background: rgba(255, 190, 36, 0.28);
  color: #fff6d6;
}

[data-layout="portrait"] .kf-touch-layer {
  padding-bottom: max(22px, env(safe-area-inset-bottom, 0px));
  padding-left: max(12px, env(safe-area-inset-left, 0px));
  padding-right: max(12px, env(safe-area-inset-right, 0px));
}

[data-layout="portrait"] .kf-stick-zone {
  width: 120px;
  height: 120px;
}

[data-layout="portrait"] .kf-touch-btn {
  min-width: 58px;
  height: 52px;
  font-size: 12px;
}

[data-layout="portrait"] .kf-touch-btn--jump {
  min-width: 66px;
  height: 58px;
}

[data-layout="portrait"] .kf-touch-btn--rot {
  min-width: 58px;
  height: 40px;
}

[data-layout="landscape"] .kf-touch-layer {
  padding-left: max(24px, env(safe-area-inset-left, 0px));
  padding-right: max(24px, env(safe-area-inset-right, 0px));
  padding-bottom: max(20px, env(safe-area-inset-bottom, 0px));
}
`;

const STICK_RADIUS_PX = 46;
const STICK_DEADZONE = 0.14;

export class TouchOverlay {
  private readonly container: TouchContainerLike | null;
  private readonly windowTarget: WindowTargetLike | null;
  private readonly onTouchActivate?: () => void;

  private _visible = false;
  private mode: 'auto' | 'off';
  private activeDevice: InputDeviceKind = 'keyboard';
  private layout: 'portrait' | 'landscape' = 'landscape';

  // Multi-touch state tracked strictly per pointerId
  private stickPointerId: number | null = null;
  private stickCenterX = 0;
  private stickCenterY = 0;
  private stickMoveX = 0;
  private stickMoveY = 0;

  private readonly buttonPointers = new Map<TouchButtonId, Set<number>>([
    ['jump', new Set()],
    ['action', new Set()],
    ['rotateLeft', new Set()],
    ['rotateRight', new Set()],
    ['map', new Set()],
    ['pause', new Set()],
  ]);
  private readonly pressedEdges = new Set<TouchButtonId>();
  private activityPending = false;

  private stickZoneEl: HTMLElement | null = null;
  private stickPuckEl: HTMLElement | null = null;
  private readonly buttonEls = new Map<TouchButtonId, HTMLElement>();
  private readonly cleanupCallbacks: Array<() => void> = [];

  private disposed = false;

  private readonly boundGlobalTouchStart: EventListener;
  private readonly boundGlobalPointerDown: EventListener;
  private readonly boundResize: EventListener;

  constructor(container: TouchContainerLike | null, options: TouchOverlayOptions = {}) {
    this.container = container;
    this.windowTarget =
      options.windowTarget !== undefined
        ? options.windowTarget
        : typeof window !== 'undefined'
          ? window
          : null;
    this.mode = options.mode ?? 'auto';
    this.onTouchActivate = options.onTouchActivate;

    this.layout = this.computeLayout();

    // Mount glass controls when running inside a real browser DOM
    this.mountControlsIfDom();

    // HARD GATE #2: Strictly hidden on initial state!
    this.applyVisibility(false);
    this.applyLayoutAttribute();

    this.boundGlobalTouchStart = () => {
      this.handleTouchActivation();
    };
    this.boundGlobalPointerDown = (event: Event) => {
      const pe = event as { pointerType?: string };
      if (pe.pointerType === 'touch') {
        this.handleTouchActivation();
      }
    };
    this.boundResize = () => {
      this.layout = this.computeLayout();
      this.applyLayoutAttribute();
    };

    if (this.windowTarget) {
      this.windowTarget.addEventListener('touchstart', this.boundGlobalTouchStart, { passive: true });
      this.windowTarget.addEventListener('pointerdown', this.boundGlobalPointerDown, { passive: true });
      this.windowTarget.addEventListener('resize', this.boundResize);
    }
  }

  public get visible(): boolean {
    return this._visible;
  }

  public isVisible(): boolean {
    return this._visible;
  }

  private computeLayout(): 'portrait' | 'landscape' {
    const w = this.windowTarget?.innerWidth ?? 1280;
    const h = this.windowTarget?.innerHeight ?? 720;
    return w < h ? 'portrait' : 'landscape';
  }

  private applyLayoutAttribute(): void {
    if (this.container) {
      this.container.dataset.layout = this.layout;
    }
  }

  private applyVisibility(nextVisible: boolean): void {
    this._visible = nextVisible;
    if (this.container) {
      this.container.style.display = nextVisible ? 'block' : 'none';
      this.container.dataset.visible = nextVisible ? 'true' : 'false';
    }
  }

  private handleTouchActivation(): void {
    if (this.disposed || this.mode !== 'auto') {
      return;
    }
    this.activeDevice = 'touch';
    this.activityPending = true;
    if (!this._visible) {
      this.applyVisibility(true);
    }
    this.onTouchActivate?.();
  }

  public notifyNonTouchInput(device: 'keyboard' | 'gamepad'): void {
    if (this.disposed) {
      return;
    }
    this.activeDevice = device;
    if (this._visible) {
      this.applyVisibility(false);
    }
    this.clearTouchInputs();
  }

  public setMode(mode: 'auto' | 'off'): void {
    this.mode = mode;
    if (mode === 'off') {
      this.applyVisibility(false);
      this.clearTouchInputs();
    }
  }

  public setActiveDevice(device: InputDeviceKind): void {
    this.activeDevice = device;
    if (device !== 'touch') {
      this.applyVisibility(false);
      this.clearTouchInputs();
    }
  }

  private clearTouchInputs(): void {
    this.stickPointerId = null;
    this.stickMoveX = 0;
    this.stickMoveY = 0;
    this.updateStickVisual();
    for (const [id, set] of this.buttonPointers.entries()) {
      set.clear();
      this.buttonEls.get(id)?.classList.remove('is-active');
    }
    this.pressedEdges.clear();
    this.activityPending = false;
  }

  private injectStyle(): void {
    if (typeof document === 'undefined' || !document.head) {
      return;
    }
    if (document.getElementById(STYLE_ELEMENT_ID)) {
      return;
    }
    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = TOUCH_OVERLAY_CSS;
    document.head.appendChild(style);
  }

  private mountControlsIfDom(): void {
    if (!this.container || typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return;
    }
    if (typeof this.container.appendChild !== 'function') {
      return;
    }

    this.injectStyle();
    this.container.innerHTML = '';

    const layer = document.createElement('div');
    layer.className = 'kf-touch-layer';

    // Top bar: MAP and PAUSE subtle pills
    const topBar = document.createElement('div');
    topBar.className = 'kf-touch-top';

    const mapBtn = this.createTouchButton('map', 'MAP', 'kf-touch-pill');
    const pauseBtn = this.createTouchButton('pause', 'PAUSE', 'kf-touch-pill');
    topBar.appendChild(mapBtn);
    topBar.appendChild(pauseBtn);

    // Bottom bar: Left virtual thumbstick / D-pad + Right glass button cluster
    const bottomBar = document.createElement('div');
    bottomBar.className = 'kf-touch-bottom';

    const stickZone = document.createElement('div');
    stickZone.className = 'kf-stick-zone';
    stickZone.dataset.control = 'move-stick';
    stickZone.setAttribute('aria-label', 'Move Thumbstick');

    const crossH = document.createElement('div');
    crossH.className = 'kf-stick-cross-h';
    const crossV = document.createElement('div');
    crossV.className = 'kf-stick-cross-v';
    const puck = document.createElement('div');
    puck.className = 'kf-stick-puck';

    stickZone.appendChild(crossH);
    stickZone.appendChild(crossV);
    stickZone.appendChild(puck);
    this.stickZoneEl = stickZone;
    this.stickPuckEl = puck;
    this.bindStickEvents(stickZone);

    const rightCluster = document.createElement('div');
    rightCluster.className = 'kf-actions-cluster';

    const rotateRow = document.createElement('div');
    rotateRow.className = 'kf-rotate-row';
    rotateRow.appendChild(this.createTouchButton('rotateLeft', 'ROT L', 'kf-touch-btn kf-touch-btn--rot'));
    rotateRow.appendChild(this.createTouchButton('rotateRight', 'ROT R', 'kf-touch-btn kf-touch-btn--rot'));

    const primaryRow = document.createElement('div');
    primaryRow.className = 'kf-primary-row';
    primaryRow.appendChild(this.createTouchButton('action', 'ACT', 'kf-touch-btn'));
    primaryRow.appendChild(this.createTouchButton('jump', 'JUMP', 'kf-touch-btn kf-touch-btn--jump'));

    rightCluster.appendChild(rotateRow);
    rightCluster.appendChild(primaryRow);

    bottomBar.appendChild(stickZone);
    bottomBar.appendChild(rightCluster);

    layer.appendChild(topBar);
    layer.appendChild(bottomBar);
    this.container.appendChild(layer);
  }

  private createTouchButton(id: TouchButtonId, label: string, className: string): HTMLElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    btn.dataset.touchAction = id;
    btn.setAttribute('aria-label', label);
    this.buttonEls.set(id, btn);

    const onPointerDown = (ev: PointerEvent) => {
      if (ev.pointerType !== 'touch') {
        return;
      }
      ev.preventDefault();
      this.handleTouchActivation();
      try {
        btn.setPointerCapture?.(ev.pointerId);
      } catch {
        // Ignore if capture not supported
      }
      this.pressButtonPointer(id, ev.pointerId);
    };

    const onPointerRelease = (ev: PointerEvent) => {
      if (ev.pointerType !== 'touch') {
        return;
      }
      this.releaseButtonPointer(id, ev.pointerId);
    };

    btn.addEventListener('pointerdown', onPointerDown);
    btn.addEventListener('pointerup', onPointerRelease);
    btn.addEventListener('pointercancel', onPointerRelease);
    btn.addEventListener('lostpointercapture', onPointerRelease);

    this.cleanupCallbacks.push(() => {
      btn.removeEventListener('pointerdown', onPointerDown);
      btn.removeEventListener('pointerup', onPointerRelease);
      btn.removeEventListener('pointercancel', onPointerRelease);
      btn.removeEventListener('lostpointercapture', onPointerRelease);
    });

    return btn;
  }

  private bindStickEvents(zone: HTMLElement): void {
    const onPointerDown = (ev: PointerEvent) => {
      if (ev.pointerType !== 'touch') {
        return;
      }
      ev.preventDefault();
      this.handleTouchActivation();
      if (this.stickPointerId !== null) {
        return;
      }
      this.stickPointerId = ev.pointerId;
      try {
        zone.setPointerCapture?.(ev.pointerId);
      } catch {
        // Ignore if capture not supported
      }
      const rect = zone.getBoundingClientRect();
      this.stickCenterX = rect.left + rect.width * 0.5;
      this.stickCenterY = rect.top + rect.height * 0.5;
      this.updateStickFromPoint(ev.clientX, ev.clientY);
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (ev.pointerType !== 'touch' || ev.pointerId !== this.stickPointerId) {
        return;
      }
      ev.preventDefault();
      this.updateStickFromPoint(ev.clientX, ev.clientY);
    };

    const onPointerEnd = (ev: PointerEvent) => {
      if (ev.pointerId !== this.stickPointerId) {
        return;
      }
      this.stickPointerId = null;
      this.stickMoveX = 0;
      this.stickMoveY = 0;
      this.updateStickVisual();
    };

    zone.addEventListener('pointerdown', onPointerDown);
    zone.addEventListener('pointermove', onPointerMove);
    zone.addEventListener('pointerup', onPointerEnd);
    zone.addEventListener('pointercancel', onPointerEnd);
    zone.addEventListener('lostpointercapture', onPointerEnd);

    this.cleanupCallbacks.push(() => {
      zone.removeEventListener('pointerdown', onPointerDown);
      zone.removeEventListener('pointermove', onPointerMove);
      zone.removeEventListener('pointerup', onPointerEnd);
      zone.removeEventListener('pointercancel', onPointerEnd);
      zone.removeEventListener('lostpointercapture', onPointerEnd);
    });
  }

  private updateStickFromPoint(clientX: number, clientY: number): void {
    const dx = clientX - this.stickCenterX;
    const dy = clientY - this.stickCenterY;
    const dist = Math.hypot(dx, dy);
    const normDist = Math.min(1, dist / STICK_RADIUS_PX);

    if (normDist <= STICK_DEADZONE || dist <= 1e-6) {
      this.stickMoveX = 0;
      this.stickMoveY = 0;
    } else {
      const scaled = (normDist - STICK_DEADZONE) / (1 - STICK_DEADZONE);
      this.stickMoveX = (dx / dist) * scaled;
      // Screen Y grows downward; game moveY is +1 up, -1 down
      this.stickMoveY = -(dy / dist) * scaled;
      this.activityPending = true;
    }
    this.updateStickVisual();
  }

  private updateStickVisual(): void {
    if (this.stickZoneEl) {
      this.stickZoneEl.classList.toggle('is-active', this.stickPointerId !== null);
    }
    if (this.stickPuckEl) {
      const px = this.stickMoveX * 32;
      const py = -this.stickMoveY * 32;
      this.stickPuckEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
    }
  }

  /**
   * Public multi-touch helper for programmatic / test button presses by pointerId.
   */
  public pressButtonPointer(id: TouchButtonId, pointerId: number): void {
    const set = this.buttonPointers.get(id);
    if (!set) return;
    const wasEmpty = set.size === 0;
    set.add(pointerId);
    if (wasEmpty) {
      this.pressedEdges.add(id);
    }
    this.activityPending = true;
    this.buttonEls.get(id)?.classList.add('is-active');
  }

  public releaseButtonPointer(id: TouchButtonId, pointerId: number): void {
    const set = this.buttonPointers.get(id);
    if (!set) return;
    set.delete(pointerId);
    if (set.size === 0) {
      this.buttonEls.get(id)?.classList.remove('is-active');
    }
  }

  public setVirtualStick(x: number, y: number): void {
    this.stickMoveX = Math.max(-1, Math.min(1, x));
    this.stickMoveY = Math.max(-1, Math.min(1, y));
    if (Math.abs(this.stickMoveX) > 0 || Math.abs(this.stickMoveY) > 0) {
      this.activityPending = true;
    }
    this.updateStickVisual();
  }

  private isButtonHeld(id: TouchButtonId): boolean {
    const set = this.buttonPointers.get(id);
    return Boolean(set && set.size > 0);
  }

  public sampleFrame(): TouchOverlaySample {
    const jumpHeld = this.isButtonHeld('jump');
    const actionHeld = this.isButtonHeld('action');

    const jumpPressed = this.pressedEdges.has('jump');
    const actionPressed = this.pressedEdges.has('action');
    const rotateLeftPressed = this.pressedEdges.has('rotateLeft');
    const rotateRightPressed = this.pressedEdges.has('rotateRight');
    const mapPressed = this.pressedEdges.has('map');
    const pausePressed = this.pressedEdges.has('pause');

    let anyHeld = this.stickPointerId !== null || Math.abs(this.stickMoveX) > 0 || Math.abs(this.stickMoveY) > 0;
    if (!anyHeld) {
      for (const set of this.buttonPointers.values()) {
        if (set.size > 0) {
          anyHeld = true;
          break;
        }
      }
    }

    const hasActivity = this._visible && (this.activityPending || anyHeld || this.pressedEdges.size > 0);

    this.pressedEdges.clear();
    this.activityPending = false;

    return {
      moveX: this._visible ? this.stickMoveX : 0,
      moveY: this._visible ? this.stickMoveY : 0,
      lookX: 0,
      lookY: 0,
      jumpHeld: this._visible && jumpHeld,
      jumpPressed: this._visible && jumpPressed,
      actionHeld: this._visible && actionHeld,
      actionPressed: this._visible && actionPressed,
      rotateLeftPressed: this._visible && rotateLeftPressed,
      rotateRightPressed: this._visible && rotateRightPressed,
      mapPressed: this._visible && mapPressed,
      inventoryPressed: false,
      firstPersonPressed: false,
      pausePressed: this._visible && pausePressed,
      zoomInPressed: false,
      zoomOutPressed: false,
      hasActivity,
    };
  }

  public getSnapshot(): TouchOverlaySnapshot {
    return {
      visible: this._visible,
      mode: this.mode,
      activeDevice: this.activeDevice,
      layout: this.layout,
    };
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.clearTouchInputs();
    this.applyVisibility(false);
    for (const cleanup of this.cleanupCallbacks) {
      cleanup();
    }
    this.cleanupCallbacks.length = 0;
    if (this.windowTarget) {
      this.windowTarget.removeEventListener('touchstart', this.boundGlobalTouchStart);
      this.windowTarget.removeEventListener('pointerdown', this.boundGlobalPointerDown);
      this.windowTarget.removeEventListener('resize', this.boundResize);
    }
  }
}
