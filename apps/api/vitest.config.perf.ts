import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    include: ['test/**/*.perf-spec.ts'],
    hookTimeout: 180000,
    testTimeout: 300000,
    fileParallelism: false,
  },
});
