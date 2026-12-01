// The page-wide half of our own counting: which screen the player is on, a phone turned
// upright and back, what broke, and where they were when they left.

import Phaser from 'phaser';
import { UPRIGHT_QUERY, watchUpright } from '../game/portraitHold';
import type { GameScene } from '../game/GameScene';
import { telemetry, type Props } from './telemetry';

/** How often what has gathered is sent, and how many errors one visit reports. */
const SEND_MS = 10_000;
const MAX_ERRORS = 5;

/** The screen showing, and the battle behind it when there is one. */
function where(game: Phaser.Game): Props {
  const shown = game.scene.getScenes(true).map((s) => s.scene.key);
  const battle = game.scene.getScene('Game') as GameScene | null;
  const fighting = !!battle && (game.scene.isActive('Game') || game.scene.isPaused('Game'));
  return {
    scene: shown[shown.length - 1] ?? 'none',
    mission: fighting ? battle.mission?.id ?? null : null,
    wave: fighting ? battle.waves?.wave ?? null : null,
  };
}

export function watchVisit(game: Phaser.Game): void {
  telemetry.track('script_ready', { ms: Math.round(performance.now()) });

  let last = 'Boot';
  game.events.once(Phaser.Core.Events.READY, () => {
    for (const scene of game.scene.scenes) {
      scene.events.on(Phaser.Scenes.Events.START, () => {
        telemetry.track('screen_view', { scene: scene.scene.key, from: last });
        last = scene.scene.key;
      });
    }
    game.canvas.addEventListener('webglcontextlost', () => telemetry.track('error', { ...where(game), message: 'webgl context lost' }));
  });

  const media = window.matchMedia?.(UPRIGHT_QUERY);
  if (media) {
    let since = media.matches ? performance.now() : 0;
    if (since) telemetry.track('portrait_seen');
    watchUpright(media, (upright) => {
      if (upright) {
        since = performance.now();
        telemetry.track('portrait_seen');
      } else if (since) {
        telemetry.track('landscape_ok', { seconds: Math.round((performance.now() - since) / 1000) });
        since = 0;
      }
    });
  }

  let errors = 0;
  const broke = (message: string): void => {
    if (errors++ >= MAX_ERRORS) return;
    telemetry.track('error', { ...where(game), message });
    telemetry.flush();
  };
  window.addEventListener('error', (e) => broke(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => broke(String((e.reason as Error | undefined)?.message ?? e.reason)));

  // Leaving, or only looking away: the last of these in a visit is where it ended.
  let leftAt = -Infinity;
  const leaving = (): void => {
    // Closing a page both hides it and leaves it: that is one leaving.
    if (performance.now() - leftAt < 500) return;
    leftAt = performance.now();
    telemetry.track('session_end', where(game));
    telemetry.flush();
  };
  window.addEventListener('pagehide', leaving);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leaving(); });
  window.setInterval(() => telemetry.flush(), SEND_MS);
}
