import Phaser from 'phaser';
import { state } from './core/GameState';
import { BootScene } from './scenes/BootScene';
import { DreamScene } from './scenes/DreamScene';
import { DigScene } from './scenes/DigScene';
import { WorkshopScene } from './scenes/WorkshopScene';
import { HudScene } from './scenes/HudScene';
import { EndOfDayScene } from './scenes/EndOfDayScene';
import { StoreScene } from './scenes/StoreScene';
import { GoalsScene } from './scenes/GoalsScene';
import { CollectionScene } from './scenes/CollectionScene';
import { RelocateScene } from './scenes/RelocateScene';
import { LedgerScene } from './scenes/LedgerScene';
import { GameOverScene } from './scenes/GameOverScene';
import { ResetScene } from './scenes/ResetScene';
import { DebtNoticeScene } from './scenes/DebtNoticeScene';
import { SettingsScene } from './scenes/SettingsScene';
import { WhatsNewScene } from './scenes/WhatsNewScene';
import { DPR, deviceSize, fitCamera } from './ui/dpr';

/**
 * Creates the game. Loaded by main.ts only after the CrazyGames SDK (and its Data Module) is ready, because the
 * game state reads the save the moment this module is imported.
 */
export function startGame(): Phaser.Game {
  const size = deviceSize(window.innerWidth, window.innerHeight);
  const game = new Phaser.Game({
    type: Phaser.AUTO, // WebGL with automatic Canvas fallback
    parent: 'game',
    backgroundColor: '#7fcfff',
    // The canvas is DPR x the CSS size and shown at the CSS size (zoom 1/DPR): sharp on high-DPI screens.
    // Every scene's cameras are zoomed back by DPR (see ui/dpr.ts), so all game code keeps working in CSS pixels.
    scale: {
      mode: Phaser.Scale.NONE,
      width: size.width,
      height: size.height,
      zoom: 1 / DPR,
    },
    render: { antialias: true, powerPreference: 'high-performance' },
    input: { activePointers: 2 },
    audio: { noAudio: true }, // sounds are synthesized by our own lightweight Sfx module
    disableContextMenu: true,
    banner: false,
    // Scene order = draw order: the HUD always renders on top.
    scene: [BootScene, DigScene, WorkshopScene, HudScene, EndOfDayScene, StoreScene, GoalsScene, CollectionScene, RelocateScene, LedgerScene, GameOverScene, ResetScene, DebtNoticeScene, SettingsScene, WhatsNewScene, DreamScene],
  });
  // Every scene's main camera draws CSS-pixel coordinates at device resolution, also after a scene restart.
  game.events.once(Phaser.Core.Events.READY, () => {
    for (const scene of game.scene.scenes) {
      scene.sys.events.on(Phaser.Scenes.Events.CREATE, () => fitCamera(scene.cameras.main));
    }
  });
  // Scale mode NONE does not follow the window: resize to the new CSS size x DPR ourselves.
  let pending = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      const next = deviceSize(window.innerWidth, window.innerHeight);
      if (next.width !== game.scale.width || next.height !== game.scale.height) game.scale.resize(next.width, next.height);
    });
  });
  // Dev server only: handy for poking at the running game from the console / tests.
  if (import.meta.env.DEV) (window as unknown as { __dd: unknown }).__dd = { game, state };
  return game;
}
