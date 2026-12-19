import { GAME_CONFIG } from '../src/config/GameConfig';
import { LAYERS } from '../src/data/layers';
import { TOOL_DEFS } from '../src/data/tools';
import { ExcavationSystem, REGEN_FRACTION } from '../src/systems/ExcavationSystem';

const WORLD = GAME_CONFIG.world;
const SURFACE = WORLD.surfaceY;
const COLUMN_WIDTH = WORLD.columnWidth;
const TOOL = TOOL_DEFS['tool-iron-shovel'];

function buildDig(): ExcavationSystem {
  return new ExcavationSystem(
    { width: WORLD.width, surfaceY: WORLD.surfaceY, bedrockHeight: WORLD.bedrockHeight, unitsPerMeter: WORLD.unitsPerMeter, columnWidth: WORLD.columnWidth },
    LAYERS,
    () => {},
  );
}

function digAt(dig: ExcavationSystem, x: number, swings: number): void {
  for (let i = 0; i < swings; i++) {
    dig.dig(x, TOOL);
  }
}

function check(condition: boolean, msg: string): void {
  if (!condition) throw new Error(`FAIL: ${msg}`);
  console.log(`OK: ${msg}`);
}

function approxEqual(a: number, b: number, tol = 1): boolean {
  return Math.abs(a - b) <= tol;
}

// Test 1: Build system and dig ~12 swings at several x positions
const dig = buildDig();

digAt(dig, 200, 4);
digAt(dig, 400, 4);
digAt(dig, 600, 4);

const deepestBefore = dig.deepestUnits;
const layerBefore = dig.deepestLayerIndex;
const swingsBefore = dig.swingCount;

// Record floors after digging
const floorsAfterDig = Array.from(dig.floors);

// Test 2: Call regenerate once with empty keep list
const changed = dig.regenerate(REGEN_FRACTION, []);

// Check: floors rise by about 15% of depth (tolerance 1 unit)
for (const c of changed) {
  const depth = floorsAfterDig[c.col] - SURFACE;
  const expectedRaise = Math.max(1, Math.floor(depth * REGEN_FRACTION));
  const actualRaise = floorsAfterDig[c.col] - c.to;
  check(approxEqual(actualRaise, expectedRaise, 1), `Column ${c.col}: raise ${actualRaise} ~= expected ${expectedRaise}`);
}

// Check: deepestUnits/deepestLayerIndex/swingCount unchanged
check(dig.deepestUnits === deepestBefore, `deepestUnits unchanged: ${dig.deepestUnits} === ${deepestBefore}`);
check(dig.deepestLayerIndex === layerBefore, `deepestLayerIndex unchanged: ${dig.deepestLayerIndex} === ${layerBefore}`);
check(dig.swingCount === swingsBefore, `swingCount unchanged: ${dig.swingCount} === ${swingsBefore}`);

// Test 3: Columns inside keep ranges unchanged
const dig2 = buildDig();
digAt(dig2, 200, 4);
digAt(dig2, 400, 4);
const keep = [{ x: 200, half: 50 }]; // protect column around x=200
const floorsBeforeRegen = Array.from(dig2.floors);
dig2.regenerate(REGEN_FRACTION, keep);
check(dig2.floors[Math.round(200 / COLUMN_WIDTH)] === floorsBeforeRegen[Math.round(200 / COLUMN_WIDTH)], 'Keep range column unchanged');
check(dig2.floors[Math.round(400 / COLUMN_WIDTH)] < floorsBeforeRegen[Math.round(400 / COLUMN_WIDTH)], 'Non-keep column changed');

// Test 4: Undug columns unchanged
const dig3 = buildDig();
digAt(dig3, 200, 4);
const undugCol = Math.round(800 / COLUMN_WIDTH);
const undugFloorBefore = dig3.floors[undugCol];
dig3.regenerate(REGEN_FRACTION, []);
check(dig3.floors[undugCol] === undugFloorBefore, `Undug column ${undugCol} unchanged`);

// Test 5: Never above surfaceY
const dig4 = buildDig();
digAt(dig4, 200, 20); // Dig deep
dig4.regenerate(REGEN_FRACTION, []);
for (let c = 0; c < dig4.floors.length; c++) {
  check(dig4.floors[c] >= SURFACE, `Column ${c} floor ${dig4.floors[c]} >= surfaceY ${SURFACE}`);
}

// Test 6: Ten consecutive calls shrink the hole monotonically and never go negative
const dig5 = buildDig();
digAt(dig5, 300, 10);
let prevFloor = dig5.floors[Math.round(300 / COLUMN_WIDTH)];
for (let day = 0; day < 10; day++) {
  dig5.regenerate(REGEN_FRACTION, []);
  const currFloor = dig5.floors[Math.round(300 / COLUMN_WIDTH)];
  check(currFloor <= prevFloor, `Day ${day}: floor ${currFloor} <= prev ${prevFloor} (monotonic)`);
  check(currFloor >= SURFACE, `Day ${day}: floor ${currFloor} >= surfaceY ${SURFACE} (never negative)`);
  prevFloor = currFloor;
}

// Test 7: atBottom stays true if bedrock was reached before
const dig6 = buildDig();
// Dig all the way to bedrock
while (!dig6.atBottom) {
  dig6.dig(300, TOOL);
}
check(dig6.atBottom === true, 'atBottom true after reaching bedrock');
const atBottomBefore = dig6.atBottom;
dig6.regenerate(REGEN_FRACTION, []);
check(dig6.atBottom === atBottomBefore, 'atBottom stays true after regenerate');

console.log('\nALL REGEN CHECKS PASSED');