// The next fight, shown on the results the moment a win leads to it: where it is fought
// from, the monster it brings that has not been met, and what winning it pays. Tapping the
// card goes there.

import Phaser from 'phaser';
import { ENEMIES } from '../data/enemies';
import type { MissionDef } from '../data/missions';
import { viewFor } from '../data/viewpoints';
import { VIEW } from '../game/config';
import { Battlefield } from '../systems/Battlefield';
import { catsInMission, freshEnemies } from '../systems/Campaign';
import type { ProfileData } from '../systems/Profile';
import { enemyPortrait } from './portraits';
import { prizeCards } from './rewardCards';
import { C, chip, press, row } from './kit';

const PAD = 12;
/** The picture of the place: the battlefield down to the edge of the controls. */
const SHOT_W = 320;
const SHOT_H = Math.round((SHOT_W * VIEW.hudTop) / VIEW.width);
const MONSTER_W = 132;
/** The cages waiting there: a cage picture and how many cats are in them. */
const CAGE_W = 96;
export const NEXT_CARD_H = SHOT_H + PAD * 2;

/** A small still of the next battlefield, painted exactly as it will be fought. */
function placePicture(scene: Phaser.Scene, m: MissionDef, x: number, y: number): Phaser.GameObjects.RenderTexture {
  const before = new Set<Phaser.GameObjects.GameObject>(scene.children.list);
  new Battlefield(scene, m.location, viewFor(m));
  const made = scene.children.list.filter((o) => !before.has(o)) as (Phaser.GameObjects.GameObject & { depth: number })[];
  made.sort((a, b) => a.depth - b.depth);
  const stage = scene.make.container({ x: 0, y: 0 }, false);
  stage.add(made);
  stage.setScale(SHOT_W / VIEW.width);
  const shot = scene.add.renderTexture(x, y, SHOT_W, SHOT_H).setOrigin(0);
  shot.draw(stage);
  stage.destroy();
  return shot;
}

/** The card, centred on `cx` with its top at `top`. Origin of the returned container is its top left. */
export function nextFightCard(
  scene: Phaser.Scene, p: ProfileData, m: MissionDef, cx: number, top: number, go: () => void,
): Phaser.GameObjects.Container {
  const items: Phaser.GameObjects.GameObject[] = [];
  let x = PAD;
  items.push(placePicture(scene, m, x, PAD));
  items.push(scene.add.rectangle(x, PAD, SHOT_W, SHOT_H).setOrigin(0).setStrokeStyle(2, C.lineStrong));
  const badge = chip(scene, { icon: 'play', text: m.number === 1 ? `ACT ${m.act}` : `NEXT ${m.number}`, tone: 'gold', size: 17 });
  badge.c.setPosition(x + 8, PAD + 8);
  items.push(badge.c);
  x += SHOT_W + PAD;

  // The monster nothing so far has brought, standing there and marked new.
  const fresh = freshEnemies(m)[0];
  if (fresh) {
    items.push(scene.add.rectangle(x, PAD, MONSTER_W, SHOT_H, C.tile).setOrigin(0).setStrokeStyle(2, C.goLine));
    const figure = enemyPortrait(scene, ENEMIES[fresh], MONSTER_W - 18, SHOT_H - 36);
    figure.setPosition(x + MONSTER_W / 2, PAD + SHOT_H - 7);
    items.push(figure);
    const tag = chip(scene, { text: 'NEW', tone: 'red', size: 16 });
    tag.c.setPosition(x + MONSTER_W / 2 - tag.w / 2, PAD + 5);
    items.push(tag.c);
    x += MONSTER_W + PAD;
  }

  // The cats waiting in that battle's cages (gold when a soldier is in one).
  const cats = catsInMission(m);
  if (cats > 0) {
    const gold = m.waves.some((w) => (w.cages ?? []).some((c) => c.gold && !p.recruits.includes(c.gold)));
    items.push(scene.add.rectangle(x, PAD, CAGE_W, SHOT_H, C.tile).setOrigin(0).setStrokeStyle(2, gold ? C.gold : C.lineStrong));
    items.push(scene.add.image(x + CAGE_W / 2, PAD + SHOT_H - 34, gold ? 'cage_gold' : 'cage_closed').setOrigin(0.5, 1).setDisplaySize(CAGE_W - 20, CAGE_W - 20));
    const count = chip(scene, { icon: 'cat', iconColor: C.gold, text: `${cats}`, size: 16 });
    count.c.setPosition(x + CAGE_W / 2 - count.w / 2, PAD + SHOT_H - 30);
    items.push(count.c);
    x += CAGE_W + PAD;
  }

  const prizes = prizeCards(scene, p, m);
  if (prizes.length) {
    row(prizes, x, PAD + SHOT_H / 2, 8);
    for (const part of prizes) items.push(part.c);
    x += prizes.reduce((w, part) => w + part.w + 8, 0) - 8 + PAD;
  }

  const w = x, h = NEXT_CARD_H;
  const plate = scene.add.rectangle(0, 0, w, h, C.raised).setOrigin(0).setStrokeStyle(3, C.brass);
  const card = scene.add.container(Math.round(cx - w / 2), top, [plate, ...items]);
  // The whole card is the way there.
  const zone = scene.add.zone(0, 0, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
  press(zone, go, (over) => plate.setStrokeStyle(3, over ? C.gold : C.brass));
  card.add(zone);
  return card;
}
