import type { UiIconKey } from '../art/UiIcons';

/**
 * The "What's new" card. Bump UPDATE.version for every release that players should hear about: returning players see
 * the card once per version; brand-new players never see it (everything is new to them).
 */
export interface UpdateNote {
  icon: UiIconKey;
  text: string;
}

export const UPDATE = {
  version: '2026-12',
  title: "What's new",
  notes: [
    { icon: 'shovel', text: 'Phones: tap to mark a spot, then hold to keep digging' },
    { icon: 'deposit', text: 'Every layer is much deeper now' },
    { icon: 'rain', text: 'Weather! Heat, rain and snow change the day' },
    { icon: 'rock', text: 'Big boulders and old junk block the way' },
    { icon: 'scanner', text: 'Rock Scanners are here: find hidden rich pockets' },
    { icon: 'belt', text: 'Tool Belt: switch tools without the shop' },
    { icon: 'lamp', text: 'Deeper is darker. Get a Headlamp!' },
    { icon: 'store', text: 'A colourful shop and new Gear' },
    { icon: 'gear', text: 'Settings: auto-scroll, sound, vibration' },
  ] as UpdateNote[],
  footer: 'More updates are on the way!',
};
