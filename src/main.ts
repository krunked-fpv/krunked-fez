// ============================================================================
// krunked FEZ — Browser Entrypoint
// ============================================================================

import { GameApp } from './app/GameApp.ts';

function boot(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  const touchRoot = document.getElementById('touch-root');
  const debugRoot = document.getElementById('debug-root');

  if (!canvas || !uiRoot) {
    throw new Error('krunked FEZ: Missing #game-canvas or #ui-root in DOM.');
  }

  const app = new GameApp({
    canvas,
    uiRoot,
    touchRoot,
    debugRoot,
  });
  app.start();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
