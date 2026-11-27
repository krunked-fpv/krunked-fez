// ============================================================================
// krunked FEZ — Browser Entrypoint
// ============================================================================

import { GameApp } from './app/GameApp.ts';
import { AssetPackManager } from './assets/AssetPackManager.ts';

function boot(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  const touchRoot = document.getElementById('touch-root');
  const debugRoot = document.getElementById('debug-root');

  if (!canvas || !uiRoot) {
    throw new Error('krunked FEZ: Missing #game-canvas or #ui-root in DOM.');
  }

  const packManager = new AssetPackManager();
  const app = new GameApp({
    canvas,
    uiRoot,
    touchRoot,
    debugRoot,
    assetPackProvider: packManager,
  });
  app.start();

  // Asynchronously restore persisted IndexedDB custom pack OR probe local Vite /fez-assets/
  void (async () => {
    const restored = await packManager.restoreFromStorage();
    if (!restored) {
      await packManager.probeLocalDevAssets('/fez-assets');
    }
  })();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
