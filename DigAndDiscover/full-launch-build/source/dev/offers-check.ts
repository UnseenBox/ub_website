/**
 * Headless checks for src/ads/AdOffers.ts (roulette, shop discounts, rock multiplier).
 * Run:
 *   npx esbuild dev/offers-check.ts --bundle --platform=node --format=cjs --outfile=offers-check.cjs
 *   node offers-check.cjs
 */
import { mulberry32 } from '../src/core/Random';
import { TOOL_DEFS } from '../src/data/tools';
import {
  OFFERS_CONFIG,
  OFFERS_STORAGE_KEY,
  ROULETTE_TABLE,
  MultiplierLedger,
  OfferBook,
  coinScale,
  discountedPrice,
  makeMultiplierOffer,
  pickLoanTool,
  pickMultiplier,
  rouletteEntryIndex,
  shouldOfferMultiplier,
  spinRoulette,
  type DiscountCandidate,
  type MultiplierContext,
  type PlayerView,
} from '../src/ads/AdOffers';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || !detail ? '' : ' -> ' + detail));
}

interface FakeStore {
  map: Map<string, string>;
  store: { getItem(key: string): string | null; setItem(key: string, value: string): void };
}

function fakeStore(): FakeStore {
  const map = new Map<string, string>();
  return {
    map,
    store: {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
    },
  };
}

const ENTRY_IDS = new Set(ROULETTE_TABLE.map((entry) => entry.id));
const PLAYER: PlayerView = { level: 6, money: 0, ownedToolIds: ['tool-old-shovel'], equippedPower: 1 };

// ---------------------------------------------------------------------------
// 1. Roulette table and spins
// ---------------------------------------------------------------------------

{
  const sum = ROULETTE_TABLE.reduce((total, entry) => total + entry.weight, 0);
  check('roulette weights sum to 10000', sum === OFFERS_CONFIG.rouletteWeightsTotal, String(sum));
  check('every roulette weight is a positive integer', ROULETTE_TABLE.every((e) => Number.isInteger(e.weight) && e.weight > 0));
  check('roulette entry indexes are derivable', ROULETTE_TABLE.every((e, i) => rouletteEntryIndex(e.id) === i));
}

{
  const rng = mulberry32(20261125);
  const counts = new Map<string, number>();
  const spins = 200000;
  let outside = 0;
  let loanViolations = 0;
  let toolLoans = 0;
  for (let i = 0; i < spins; i++) {
    const result = spinRoulette(rng, PLAYER);
    counts.set(result.entry.id, (counts.get(result.entry.id) ?? 0) + 1);
    if (!ENTRY_IDS.has(result.entry.id) || rouletteEntryIndex(result.entry.id) < 0) outside++;
    if (result.toolId !== undefined) {
      toolLoans++;
      const def = TOOL_DEFS[result.toolId];
      if (!def || def.power <= PLAYER.equippedPower || PLAYER.ownedToolIds.includes(result.toolId)) loanViolations++;
      if (pickLoanTool(PLAYER) !== result.toolId) loanViolations++;
    }
  }
  check('200000 spins stay inside the table', outside === 0, String(outside));
  check('tool loans are never owned and never below equipped power', loanViolations === 0, String(loanViolations));
  check('tool loan entry actually appears', toolLoans > 0, String(toolLoans));

  let worst = 0;
  let worstEntry = '';
  for (const entry of ROULETTE_TABLE) {
    const frequency = ((counts.get(entry.id) ?? 0) / spins) * 100;
    const diff = Math.abs(frequency - entry.weight / 100);
    if (diff > worst) {
      worst = diff;
      worstEntry = entry.id;
    }
  }
  check(
    'measured frequencies are within 0.4 pp of the weights',
    worst <= 0.4,
    `worst ${worstEntry} ${worst.toFixed(3)} pp`,
  );
}

{
  const rng = mulberry32(777);
  let bad = 0;
  let coinSpins = 0;
  for (let i = 0; i < 30000; i++) {
    const level = 1 + (i % 15);
    const player: PlayerView = { ...PLAYER, level };
    const result = spinRoulette(rng, player);
    if (result.entry.kind !== 'coins' && result.entry.kind !== 'jackpot') continue;
    coinSpins++;
    const min = result.entry.min ?? 0;
    const max = result.entry.max ?? 0;
    const scale = coinScale(level);
    if (result.amount % 5 !== 0) bad++;
    if (result.amount < min || result.amount < min * scale) bad++;
    if (result.amount > max * scale) bad++;
  }
  check('coin amounts are multiples of 5 inside [min*scale, max*scale]', bad === 0, `${bad} bad of ${coinSpins}`);
  check('coinScale is 1 at level 1, grows with level and is capped at 40', coinScale(1) === 1 && coinScale(3) > coinScale(2) && Math.abs(coinScale(11) - 16) < 0.01 && coinScale(100) === 40);
}

{
  const noLoan: PlayerView = { level: 1, money: 0, ownedToolIds: [], equippedPower: 99 };
  check('pickLoanTool is null when nothing is stronger', pickLoanTool(noLoan) === null);
  const rng = mulberry32(12345);
  let toolEntries = 0;
  let loans = 0;
  for (let i = 0; i < 40000; i++) {
    const result = spinRoulette(rng, noLoan);
    if (result.entry.kind === 'tool') toolEntries++;
    if (result.toolId !== undefined) loans++;
  }
  check('no loan available: the tool slot pays coins', toolEntries === 0 && loans === 0, `${toolEntries}/${loans}`);

  const midPlayer: PlayerView = { level: 7, money: 0, ownedToolIds: ['tool-old-shovel', 'tool-iron-shovel'], equippedPower: 3.6 };
  const loan = pickLoanTool(midPlayer);
  check('pickLoanTool skips owned tools and picks the strongest allowed one (level + 3)', loan === 'tool-diamond-shovel', String(loan));
}

// ---------------------------------------------------------------------------
// 2. Shop discounts
// ---------------------------------------------------------------------------

const CANDIDATES: DiscountCandidate[] = [
  { id: 'tool-iron-shovel', section: 'tools', price: 180 },
  { id: 'up-stamina-tank', section: 'upgrades', price: 240 },
  { id: 'up-stamina-regen', section: 'upgrades', price: 400 },
  { id: 'up-stamina-efficiency', section: 'upgrades', price: 330 },
  { id: 'up-dig-damage', section: 'upgrades', price: 370 },
  { id: 'trait-big-hole', section: 'skills', price: 4000 },
  { id: 'trait-angry', section: 'skills', price: 8500 },
  { id: 'trait-hot-rock', section: 'skills', price: 1200 },
];

{
  const fake = fakeStore();
  const book = new OfferBook(fake.store);
  const rng = mulberry32(11);
  for (let i = 0; i < 200; i++) book.sync(CANDIDATES, 1000, rng);
  check('tools hold at most 1 offer', book.pendingCount('tools') === 1, String(book.pendingCount('tools')));
  check('upgrades hold at most 3 offers', book.pendingCount('upgrades') === 3, String(book.pendingCount('upgrades')));
  check('skills hold at most 2 offers', book.pendingCount('skills') === 2, String(book.pendingCount('skills')));

  const cheapFake = fakeStore();
  const cheapBook = new OfferBook(cheapFake.store);
  const cheapRng = mulberry32(12);
  for (let i = 0; i < 50; i++) cheapBook.sync([{ id: 'cheap-skill', section: 'skills', price: 100 }], 0, cheapRng);
  check('candidates below 150 never get an offer', cheapBook.pendingCount('skills') === 0);
}

{
  const fake = fakeStore();
  const book = new OfferBook(fake.store);
  const rng = mulberry32(21);
  const upgrades = CANDIDATES.filter((c) => c.section === 'upgrades');
  book.sync(upgrades, 0, rng);
  book.sync(upgrades, 0, rng);
  check('two syncs create two offers', book.pendingCount('upgrades') === 2, String(book.pendingCount('upgrades')));

  const pendingId = upgrades.find((c) => book.stateOf(c.id) === 'pending')?.id ?? '';
  const pendingBase = upgrades.find((c) => c.id === pendingId)?.price ?? 0;
  const waitId = upgrades.find((c) => c.id !== pendingId && book.stateOf(c.id) === 'pending')?.id ?? '';

  check('pending price is the base price', book.priceFor(pendingId, pendingBase) === pendingBase);
  check('activate a pending offer', book.activate(pendingId, 1000) === true);
  check('activate twice returns false the second time', book.activate(pendingId, 1000) === false);
  check('active price is discounted', book.priceFor(pendingId, pendingBase) === discountedPrice(pendingBase));
  check('discounted price is never below 1', book.priceFor(pendingId, 1) === 1 && discountedPrice(0) === 1 && discountedPrice(1) === 1);

  book.sync(upgrades, 30999, rng);
  check('no new offer during the 60 s cooldown', book.pendingCount('upgrades') === 1, String(book.pendingCount('upgrades')));
  book.sync(upgrades, 61000, rng);
  check('a new offer appears after the 60 s cooldown', book.pendingCount('upgrades') === 2, String(book.pendingCount('upgrades')));

  book.consume(pendingId);
  check('consume removes the offer', book.stateOf(pendingId) === null && book.priceFor(pendingId, pendingBase) === pendingBase);

  const activeId = waitId;
  check('second offer can be activated for the active-survival check', book.stateOf(activeId) === 'pending');
}

{
  const fake = fakeStore();
  const book = new OfferBook(fake.store);
  const rng = mulberry32(31);
  book.sync(CANDIDATES, 0, rng);
  const firstPending = CANDIDATES.find((c) => book.stateOf(c.id) === 'pending');
  const id = firstPending?.id ?? '';
  const base = firstPending?.price ?? 0;
  book.activate(id, 1000);
  const afterActivate = book.stateOf(id);
  book.sync(CANDIDATES, 2000, rng);
  check('an ACTIVE offer survives sync while its id is a candidate', afterActivate === 'active' && book.stateOf(id) === 'active');
  check('the surviving active offer still shows the discount', book.priceFor(id, base) === discountedPrice(base));

  const remaining = CANDIDATES.filter((c) => c.id !== id);
  book.sync(remaining, 2000, rng);
  check('a purchased (non-candidate) item loses its offer', book.stateOf(id) === null);
}

{
  const fake = fakeStore();
  const book = new OfferBook(fake.store);
  const rng = mulberry32(41);
  const candidates: DiscountCandidate[] = [
    { id: 'tool-iron-shovel', section: 'tools', price: 200 },
    { id: 'up-stamina-tank', section: 'upgrades', price: 500 },
  ];
  book.sync(candidates, 0, rng);
  book.sync(candidates, 0, rng);
  const toolId = 'tool-iron-shovel';
  const upgradeId = 'up-stamina-tank';
  check('both sections hold one pending offer', book.stateOf(toolId) === 'pending' && book.stateOf(upgradeId) === 'pending');

  book.sync(candidates, 899000, rng);
  check('pending offers under 900 s are kept', book.stateOf(toolId) === 'pending');

  book.activate(upgradeId, 899000);
  book.sync(candidates, 900000, rng);
  check('pending offers expire after 900 s', book.stateOf(toolId) === null);
  check('the activated offer stays active through the expiry', book.stateOf(upgradeId) === 'active');
  check('cooldown prevents a replacement during expiry', book.pendingCount('tools') === 0);
}

{
  const fake = fakeStore();
  const book = new OfferBook(fake.store);
  const rng = mulberry32(51);
  book.sync(CANDIDATES, 0, rng);
  book.sync(CANDIDATES, 0, rng);
  const activeId = CANDIDATES.find((c) => book.stateOf(c.id) === 'pending')?.id ?? '';
  const activeBase = CANDIDATES.find((c) => c.id === activeId)?.price ?? 0;
  book.activate(activeId, 5000);
  book.markSpin(5000, 3);
  book.markMultiplierOffer(7000);
  book.save();

  const loaded = new OfferBook(fake.store);
  loaded.load();
  check('save/load keeps the discount states', loaded.stateOf(activeId) === 'active');
  check('save/load keeps the discounted price', loaded.priceFor(activeId, activeBase) === discountedPrice(activeBase));
  check('save/load keeps every section count', (['tools', 'upgrades', 'skills'] as const).every((s) => loaded.pendingCount(s) === book.pendingCount(s)));
  check('save/load keeps the roulette day block', loaded.rouletteWaitSeconds(5000 + 480000, 3) === 1);
  check('save/load keeps the roulette 8 minute cooldown', loaded.rouletteWaitSeconds(5000 + 480000, 4) === 0);
  check('save/load keeps the multiplier cooldown', loaded.multiplierWaitSeconds(7000 + 1000) > 0);
}

{
  const fake = fakeStore();
  fake.map.set(OFFERS_STORAGE_KEY, '{ this is not json');
  const corrupt = new OfferBook(fake.store);
  let threw = false;
  try {
    corrupt.load();
  } catch {
    threw = true;
  }
  check('corrupt JSON is ignored', !threw && corrupt.pendingCount('tools') === 0);

  fake.map.set(OFFERS_STORAGE_KEY, JSON.stringify({ v: 2, offers: [] }));
  const wrongVersion = new OfferBook(fake.store);
  let threw2 = false;
  try {
    wrongVersion.load();
  } catch {
    threw2 = true;
  }
  check('wrong save version is ignored', !threw2 && wrongVersion.pendingCount('skills') === 0);
}

// ---------------------------------------------------------------------------
// 3. Rock multiplier
// ---------------------------------------------------------------------------

const NORMAL_CTX: MultiplierContext = { money: 1000, level: 5, rockValue: 100, nextMilestone: null };
const BROKE_CTX: MultiplierContext = { money: 100, level: 5, rockValue: 100, nextMilestone: null };

function multiplierDistribution(ctx: MultiplierContext, seed: number): Record<string, number> {
  const rng = mulberry32(seed);
  const counts: Record<string, number> = { '1.5': 0, '2': 0, '3': 0 };
  const picks = 100000;
  for (let i = 0; i < picks; i++) counts[String(pickMultiplier(rng, ctx))]++;
  return { '1.5': (counts['1.5'] / picks) * 100, '2': (counts['2'] / picks) * 100, '3': (counts['3'] / picks) * 100 };
}

{
  const normal = multiplierDistribution(NORMAL_CTX, 61);
  const broke = multiplierDistribution(BROKE_CTX, 62);
  check(
    'normal multiplier distribution matches 62/30/8 within 1 point',
    Math.abs(normal['1.5'] - 62) <= 1 && Math.abs(normal['2'] - 30) <= 1 && Math.abs(normal['3'] - 8) <= 1,
    JSON.stringify(normal),
  );
  check(
    'broke multiplier distribution matches 35/40/25 within 1 point',
    Math.abs(broke['1.5'] - 35) <= 1 && Math.abs(broke['2'] - 40) <= 1 && Math.abs(broke['3'] - 25) <= 1,
    JSON.stringify(broke),
  );
}

{
  const rng = mulberry32(71);
  let capViolations = 0;
  const ids = new Set<string>();
  const huge: MultiplierContext = { money: 1000, level: 5, rockValue: 1000000, nextMilestone: null };
  for (let i = 0; i < 2000; i++) {
    const offer = makeMultiplierOffer(rng, huge, ['rock-a', 'rock-b']);
    ids.add(offer.id);
    if (offer.bonus > OFFERS_CONFIG.maxBonus) capViolations++;
    if (offer.bonus !== Math.min(OFFERS_CONFIG.maxBonus, Math.round(offer.baseValue * (offer.mult - 1)))) capViolations++;
    if (offer.baseValue !== huge.rockValue || offer.rockIds.length !== 2) capViolations++;
  }
  check('multiplier bonus never exceeds 50000 and matches the formula', capViolations === 0, String(capViolations));
  check('multiplier offer ids are unique', ids.size === 2000, String(ids.size));

  const ledger = new MultiplierLedger();
  const id = makeMultiplierOffer(rng, NORMAL_CTX, ['rock-a']).id;
  check('redeem pays the first time', ledger.redeem(id) === true);
  check('redeem never pays twice', ledger.redeem(id) === false);
  check('redeem works for a different offer', ledger.redeem(id + '-other') === true);
}

{
  const rng = mulberry32(81);
  check('no multiplier for a rock below 30', shouldOfferMultiplier(rng, { ...NORMAL_CTX, rockValue: 29 }, 0) === false);
  check('no multiplier while the offer is on cooldown', shouldOfferMultiplier(rng, { ...NORMAL_CTX, rockValue: 100 }, 1) === false);

  const allowedRng = mulberry32(82);
  let allowed = 0;
  const tries = 50000;
  for (let i = 0; i < tries; i++) if (shouldOfferMultiplier(allowedRng, NORMAL_CTX, 0)) allowed++;
  const rate = (allowed / tries) * 100;
  check('normal offer chance is about 35%', Math.abs(rate - 35) <= 2, rate.toFixed(2) + '%');

  const brokeRng = mulberry32(83);
  let brokeAllowed = 0;
  for (let i = 0; i < tries; i++) if (shouldOfferMultiplier(brokeRng, BROKE_CTX, 0)) brokeAllowed++;
  const brokeRate = (brokeAllowed / tries) * 100;
  check('broke offer chance is about 60%', Math.abs(brokeRate - 60) <= 2, brokeRate.toFixed(2) + '%');
}

console.log(failures === 0 ? '\nALL OFFER CHECKS PASSED' : '\n' + failures + ' FAILED');
process.exit(failures === 0 ? 0 : 1);
