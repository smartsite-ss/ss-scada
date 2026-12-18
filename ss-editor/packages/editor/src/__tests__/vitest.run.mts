// Test-only Vitest config used when the package's CJS vitest.config.ts cannot be
// loaded (for example under Node 24, where vitest refuses require('vitest')).
// It mirrors packages/editor/vitest.config.ts without modifying product files.

import { defineConfig } from 'vitest/config';
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

// The workspace's hoisted @vitejs/plugin-vue@5 package is broken in this install,
// so load a valid plugin-vue 4 ESM build from the pnpm store instead.
const pnpmRoot = resolve(packageRoot, '../../node_modules/.pnpm');
const pluginDir = readdirSync(pnpmRoot).find((name) => name.startsWith('@vitejs+plugin-vue@4.'));
if (!pluginDir) throw new Error('No usable @vitejs/plugin-vue 4.x installation found');
const pluginEntry = resolve(
  pnpmRoot,
  pluginDir,
  'node_modules/@vitejs/plugin-vue/dist/index.mjs',
);
const vueModule = await import(pathToFileURL(pluginEntry).href);
const vue = vueModule.default ?? vueModule;

const routerDir = readdirSync(pnpmRoot).find((name) => name.startsWith('vue-router@'));
if (!routerDir) throw new Error('No vue-router installation found');
const routerEntry = resolve(
  pnpmRoot,
  routerDir,
  'node_modules/vue-router/dist/vue-router.esm-bundler.js',
);

export default defineConfig({
  root: packageRoot,
  plugins: [vue()],
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    setupFiles: ['./src/__tests__/setup.ts'],
    server: {
      deps: {
        inline: [/@scada-editor\/.*/],
      },
    },
  },
  resolve: {
    alias: {
      '@': resolve(packageRoot, 'src'),
      '@scada-editor/plugin-sdk': resolve(packageRoot, '../plugin-sdk/src/index.ts'),
      'vue-router': routerEntry,
      '@monaco-editor/loader': resolve(packageRoot, 'src/__tests__/stubs/monaco-loader.ts'),
    },
  },
});
