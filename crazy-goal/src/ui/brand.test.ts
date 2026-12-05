import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLUBS } from '../../data/clubs';
import { SKINS } from '../ball/Skins';
import { logoSvg } from './Logo';

/** The game is BOLA KINGS (your club stays BOLA FC). No screen, share text or page tag may carry an older name. */
const OLD_NAMES = /CRAZY KORA|Crazy Kora|KORA FC|KORA GOLD|KORA MATCHDAY|كريزي|'BOLA'|<title>BOLA<|BOLA play field|Bola"/;

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(ts|html|css)$/.test(e.name) && !e.name.includes('.test.') ? [join(dir, e.name)] : []));

describe('the name of the game', () => {
  it('is BOLA KINGS everywhere a player can see it', () => {
    const left = [...files('src'), ...files('data'), 'index.html', 'capacitor.config.ts'].flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .flatMap((line, i) => (OLD_NAMES.test(line) ? [`${f}:${i + 1}`] : [])),
    );
    expect(left).toEqual([]);
  });

  it('names your club and the gold ball after it', () => {
    expect(CLUBS.kora.name).toBe('BOLA FC');
    expect(SKINS.find((s) => s.id === 'tex-gold')!.name).toBe('BOLA GOLD');
  });

  it('draws the BOLA KINGS wordmark, the ball as its O wearing a crown, on the main menu and the loading screen', () => {
    const logo = logoSvg();
    expect(logo).toContain('aria-label="Bola Kings"');
    expect(logo).toMatch(/>KINGS<\/text>/);
    expect(logo).toContain('data-part="crown"');
    expect(logo).toMatch(/>B<\/text>/);
    expect(logo).toMatch(/>LA<\/text>/);
    expect(logo).not.toContain('CRAZY');
    const page = readFileSync('index.html', 'utf8');
    expect(page).toContain('<title>BOLA KINGS</title>');
    expect(page).toMatch(/<svg class="ld-logo"[^>]*aria-label="Bola Kings"/);
  });
});
