import { configDefaults, defineConfig } from 'vitest/config';

// The level sweeps fire thousands of shots at every level and take minutes; everything else takes seconds.
//   npm test             the fast tests only
//   npm run test:levels  the sweeps only (after changing physics, Level, mechanics or level data, and before a release)
//   npm run test:all     both
const SWEEPS = ['src/**/*.validate.test.ts'];

// Only the TypeScript unit tests under src/. free-kicks/tools/tests/*.test.js are plain node
// scripts with their own runner (see docs/FREE_KICKS.md), so vitest must leave them alone.
export default defineConfig(({ mode }) => ({
  test: {
    include: mode === 'levels' ? SWEEPS : ['src/**/*.test.ts'],
    exclude: mode === 'levels' || mode === 'all' ? configDefaults.exclude : [...configDefaults.exclude, ...SWEEPS],
    environment: 'node',
  },
}));
