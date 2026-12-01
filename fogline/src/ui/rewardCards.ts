// What a mission's first win brings, as item cards: the map shows them on the mission panel
// and the results on the way to the next fight.

import Phaser from 'phaser';
import type { MissionDef } from '../data/missions';
import { recruitById } from '../data/squad';
import { MODS } from '../data/upgrades';
import { weaponById } from '../data/weapons';
import { isGunUnlocked } from '../systems/Campaign';
import type { ProfileData } from '../systems/Profile';
import { gunPicture } from './gunTile';
import { ITEM_ICON, icon, iconWidth, type IconName } from './icons';
import { C, text, type Part } from './kit';

/** The gun a first win unlocks: its picture (grey until then) and name. */
export function gunCard(scene: Phaser.Scene, id: string, unlocked: boolean): Part {
  const w = 106, h = 112;
  const bg = scene.add.rectangle(0, 0, w, h, C.raised).setOrigin(0).setStrokeStyle(2, C.brass);
  const picture = gunPicture(scene, w / 2, 47, 86, id, { locked: !unlocked });
  const name = text(scene, w / 2, 101, weaponById(id).shortName, { size: 14, color: C.brass, bold: true }).setOrigin(0.5);
  return { c: scene.add.container(0, 0, [bg, picture, name]), w, h };
}

/** One reward: its symbol and short name. */
export function itemCard(scene: Phaser.Scene, name: IconName, label: string): Part {
  const t = text(scene, 0, 0, label, { size: 15, color: C.brass, bold: true }).setOrigin(0.5);
  const w = Math.max(96, Math.ceil(t.width + 20)), h = 70;
  t.setPosition(w / 2, 54);
  const bg = scene.add.rectangle(0, 0, w, h, C.raised).setOrigin(0).setStrokeStyle(2, C.brass);
  const size = iconWidth(name, 1) > 1 ? 30 : 36;
  const items: Phaser.GameObjects.GameObject[] = [bg, icon(scene, name, w / 2, 26, size, name === 'crate' ? C.brass : C.iconTone), t];
  return { c: scene.add.container(0, 0, items), w, h };
}

/** The guns, gear and squad members a first win of this mission brings. A gun is put on sale, not handed over. */
export function prizeCards(scene: Phaser.Scene, p: ProfileData, m: MissionDef): Part[] {
  const cards: Part[] = [];
  for (const id of m.firstClear.weapons) cards.push(gunCard(scene, id, isGunUnlocked(p, id)));
  for (const gear of m.firstClear.gear) {
    const id = gear.split(':')[1];
    cards.push(itemCard(scene, ITEM_ICON[id], MODS.find((mod) => mod.id === id)?.short ?? id.toUpperCase()));
  }
  for (const r of m.firstClear.recruits ?? []) cards.push(itemCard(scene, 'people', recruitById(r)!.name.split(' ')[0].toUpperCase()));
  return cards;
}
