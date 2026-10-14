import { build } from 'vite';
import { spawnSync } from 'node:child_process';

await build({
  configFile: false,
  logLevel: 'error',
  build: {
    outDir: 'output/tests',
    lib: { entry: 'tests/core.test.js', formats: ['es'], fileName: () => 'core.test.mjs' },
    rollupOptions: { external: ['node:test', 'node:assert/strict', 'node:fs', 'node:crypto'] },
    minify: false,
  },
});
const result = spawnSync(process.execPath, ['--test', 'output/tests/core.test.mjs'], { stdio: 'inherit' });
process.exitCode = result.status ?? 1;
