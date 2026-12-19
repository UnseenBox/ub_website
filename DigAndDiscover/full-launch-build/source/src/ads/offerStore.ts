import { storage } from '../core/storage';
import { MultiplierLedger, OfferBook, OFFERS_STORAGE_KEY } from './AdOffers';

/**
 * The one shop-discount / spin-cooldown book of the running game and the ledger that pays each rock multiplier once.
 * Loaded when the game starts; `?reset` (the same switch the save uses) starts them empty too.
 * Saved through the game storage (the CrazyGames Data Module on the portal, localStorage elsewhere).
 */
// Offer changes are rare (an ad watched, a discount used) and must not be lost to a reload (a free extra spin), so
// they are written at once instead of joining the 30-second batch.
export const offerBook = new OfferBook({
  getItem: (key) => storage.getItem(key),
  setItem: (key, value) => storage.setItem(key, value, true),
});
export const multiplierLedger = new MultiplierLedger();

try {
  if (new URLSearchParams(window.location.search).has('reset')) storage.removeItem(OFFERS_STORAGE_KEY);
} catch {
  /* no storage: nothing to clear */
}
offerBook.load();
