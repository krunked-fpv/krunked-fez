// ============================================================================
// krunked FEZ — Dev Playtest Drawer (F9)
// Live FPS/Sim telemetry, room warper, resource granter, time scrubber,
// viewpoint & filter switcher, deterministic stepTicks(n), state hash, save reset.
// ============================================================================

import type {
  ColorSwapMode,
  DebugBridge,
  OrthoViewpoint,
  TargetFps,
} from '../contracts/index.ts';

export class DebugDrawer {
  private readonly root: HTMLElement;
  private readonly bridge: DebugBridge;
  private panel: HTMLDivElement;
  private telemetryEl: HTMLPreElement;
  private roomSelect: HTMLSelectElement;
  private timeRange: HTMLInputElement;
  private visible = false;
  private lastSyncedRoomId = '';
  private readonly onKeyDown: (e: KeyboardEvent) => void;

  constructor(root: HTMLElement, bridge: DebugBridge) {
    this.root = root;
    this.bridge = bridge;

    this.panel = document.createElement('div');
    this.panel.id = 'krunked-debug-drawer';
    this.panel.style.cssText = [
      'position: fixed',
      'top: 12px',
      'right: 12px',
      'width: 320px',
      'max-height: calc(100vh - 24px)',
      'overflow-y: auto',
      'background: rgba(10, 14, 24, 0.92)',
      'border: 2px solid #ffbe24',
      'color: #f4f1e8',
      'font-family: "Courier New", monospace',
      'font-size: 11px',
      'padding: 10px',
      'pointer-events: auto',
      'display: none',
      'box-shadow: 0 8px 28px rgba(0,0,0,0.65)',
      'z-index: 9999',
    ].join(';');

    const title = document.createElement('div');
    title.textContent = 'KRUNKED FEZ — PLAYTEST DRAWER [F9]';
    title.style.cssText =
      'font-weight:bold;color:#ffbe24;margin-bottom:8px;letter-spacing:1px;border-bottom:1px solid rgba(255,190,36,0.35);padding-bottom:4px;';
    this.panel.appendChild(title);

    this.telemetryEl = document.createElement('pre');
    this.telemetryEl.style.cssText =
      'margin:0 0 8px 0;padding:6px;background:rgba(255,255,255,0.06);white-space:pre-wrap;line-height:1.35;';
    this.panel.appendChild(this.telemetryEl);

    // Room Warp Row
    const roomRow = this.makeRow('ROOM WARP');
    this.roomSelect = document.createElement('select');
    this.roomSelect.style.cssText =
      'flex:1;background:#161d2f;color:#f4f1e8;border:1px solid #44537a;padding:3px;font-family:inherit;font-size:11px;';
    this.refreshRoomOptions();
    const warpBtn = this.makeButton('WARP', () => {
      this.bridge.warpRoom(this.roomSelect.value);
    });
    roomRow.append(this.roomSelect, warpBtn);
    this.panel.appendChild(roomRow);

    // Viewpoint Row
    const vpRow = this.makeRow('VIEWPOINT');
    const vps: OrthoViewpoint[] = ['Front', 'Right', 'Back', 'Left'];
    for (const vp of vps) {
      vpRow.appendChild(
        this.makeButton(vp.slice(0, 1), () => this.bridge.setViewpoint(vp)),
      );
    }
    this.panel.appendChild(vpRow);

    // Time of Day Scrubber
    const timeWrap = document.createElement('div');
    timeWrap.style.cssText = 'margin:6px 0;';
    const timeHeader = document.createElement('div');
    timeHeader.textContent = 'TIME OF DAY (0-24h)';
    timeHeader.style.cssText = 'color:#9cb2d9;margin-bottom:3px;';
    this.timeRange = document.createElement('input');
    this.timeRange.type = 'range';
    this.timeRange.min = '0';
    this.timeRange.max = '24';
    this.timeRange.step = '0.25';
    this.timeRange.value = '12';
    this.timeRange.style.cssText = 'width:100%;';
    this.timeRange.addEventListener('input', () => {
      this.bridge.setTimeOfDay(parseFloat(this.timeRange.value), true);
    });
    const phaseRow = this.makeRow('');
    phaseRow.append(
      this.makeButton('DAWN', () => this.bridge.setTimeOfDay(4.5, true)),
      this.makeButton('DAY', () => this.bridge.setTimeOfDay(12.0, true)),
      this.makeButton('DUSK', () => this.bridge.setTimeOfDay(19.5, true)),
      this.makeButton('NIGHT', () => this.bridge.setTimeOfDay(23.0, true)),
    );
    timeWrap.append(timeHeader, this.timeRange, phaseRow);
    this.panel.appendChild(timeWrap);

    // FPS & Snap
    const fpsRow = this.makeRow('FPS');
    const fpsChoices: TargetFps[] = [30, 60, 120];
    for (const f of fpsChoices) {
      fpsRow.appendChild(this.makeButton(`${f}`, () => this.bridge.setTargetFps(f)));
    }
    fpsRow.appendChild(
      this.makeButton('60SNAP', () => {
        const m = this.bridge.getMetrics();
        this.bridge.setClassicSnap(m.targetFps !== 60);
      }),
    );
    this.panel.appendChild(fpsRow);

    // Grants Row
    const grantRow = this.makeRow('GRANT');
    grantRow.append(
      this.makeButton('+8 CUBE', () => this.bridge.grantResources({ goldenCubes: 8 })),
      this.makeButton('+8 ANTI', () => this.bridge.grantResources({ antiCubes: 8 })),
      this.makeButton('+KEY', () => this.bridge.grantResources({ keys: 2 })),
      this.makeButton('+ALL', () =>
        this.bridge.grantResources({
          goldenCubes: 32,
          antiCubes: 32,
          keys: 8,
          artifacts: ['tome', 'writing_cube', 'counting_cube', 'skull'],
          heartCubes: 3,
          owls: ['owl_lighthouse', 'owl_waterfall', 'owl_graveyard', 'owl_windmill'],
        }),
      ),
    );
    this.panel.appendChild(grantRow);

    // Modes Row
    const modeRow = this.makeRow('MODES');
    modeRow.append(
      this.makeButton('JETPACK', () => this.bridge.toggleJetpack()),
      this.makeButton('FPS 75°', () => this.bridge.toggleFirstPerson()),
      this.makeButton('MAP', () => this.bridge.openScreen('map')),
    );
    this.panel.appendChild(modeRow);

    // ColorSwap Row
    const swapRow = this.makeRow('FILTER');
    const swaps: ColorSwapMode[] = ['None', 'VirtualBoy', 'Gameboy', 'Cmyk'];
    for (const s of swaps) {
      swapRow.appendChild(
        this.makeButton(s === 'VirtualBoy' ? 'VB' : s === 'Gameboy' ? 'GB' : s.toUpperCase(), () =>
          this.bridge.setColorSwap(s),
        ),
      );
    }
    this.panel.appendChild(swapRow);

    // Determinism & Save Row
    const utilRow = this.makeRow('SIM');
    utilRow.append(
      this.makeButton('STEP +1', () => this.bridge.stepTicks(1)),
      this.makeButton('STEP +60', () => this.bridge.stepTicks(60)),
      this.makeButton('TOUCH ON', () => {
        window.dispatchEvent(
          new PointerEvent('pointerdown', {
            pointerType: 'touch',
            pointerId: 99,
            clientX: 200,
            clientY: 500,
            bubbles: true,
          }),
        );
      }),
      this.makeButton('RESET SAVE', () => this.bridge.resetSave()),
    );
    this.panel.appendChild(utilRow);

    this.root.appendChild(this.panel);

    this.onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'F9') {
        e.preventDefault();
        this.toggle();
      }
    };
    window.addEventListener('keydown', this.onKeyDown);
  }

  private makeRow(label: string): HTMLDivElement {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:4px;margin:5px 0;flex-wrap:wrap;';
    if (label) {
      const span = document.createElement('span');
      span.textContent = label;
      span.style.cssText = 'color:#9cb2d9;min-width:58px;font-size:10px;';
      row.appendChild(span);
    }
    return row;
  }

  private makeButton(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.cssText = [
      'background:#1c253d',
      'color:#f4f1e8',
      'border:1px solid #4d608f',
      'padding:3px 6px',
      'cursor:pointer',
      'font-family:inherit',
      'font-size:10px',
    ].join(';');
    btn.addEventListener('click', onClick);
    return btn;
  }

  public refreshRoomOptions(): void {
    const ids = this.bridge.getRoomIds();
    const prev = this.roomSelect.value || this.lastSyncedRoomId;
    this.roomSelect.innerHTML = '';
    for (const id of ids) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = id;
      this.roomSelect.appendChild(opt);
    }
    if (prev && ids.includes(prev)) {
      this.roomSelect.value = prev;
    }
  }

  public toggle(force?: boolean): void {
    this.visible = force ?? !this.visible;
    this.panel.style.display = this.visible ? 'block' : 'none';
    if (this.visible) {
      this.refreshRoomOptions();
      this.update();
    }
  }

  public update(): void {
    if (!this.visible) return;
    const m = this.bridge.getMetrics();
    const s = this.bridge.getState();
    this.telemetryEl.textContent =
      `FPS: ${m.fps.toFixed(1)} / ${m.targetFps}  SIM: ${m.simHz}Hz  T:${m.tick}\n` +
      `ROOM: ${m.roomId}  VP: ${m.viewpoint}  ACT: ${m.playerAction}\n` +
      `POS: (${m.playerPos.x.toFixed(2)}, ${m.playerPos.y.toFixed(2)}, ${m.playerPos.z.toFixed(2)}) BG:${m.inBackground ? 'Y' : 'N'}\n` +
      `TIME: ${m.timeOfDayHours.toFixed(2)}h (${m.dayPhase})  DEV: ${m.activeDevice}\n` +
      `CUBES: ${s.inventory.goldenCubes}/32  ANTI: ${s.inventory.antiCubes}/32  BITS: ${s.inventory.cubeBits}/8\n` +
      `KEYS: ${s.inventory.keys}  ART: ${s.inventory.artifacts.length}/4  HEARTS: ${s.inventory.heartCubes}/3  OWLS: ${s.inventory.owls.length}/4\n` +
      `HASH: ${m.stateHash}  PACK: ${m.assetPackMode}  DC: ${m.drawCalls}`;
    if (this.lastSyncedRoomId !== m.roomId) {
      this.lastSyncedRoomId = m.roomId;
      this.roomSelect.value = m.roomId;
    }
    this.timeRange.value = m.timeOfDayHours.toFixed(2);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.panel.remove();
  }
}
