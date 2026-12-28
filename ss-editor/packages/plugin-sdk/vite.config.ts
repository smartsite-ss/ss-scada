// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'path';
import { createRequire } from 'module';
// Load the CJS plugin via createRequire: in ESM config packages ("type": "module"),
// Vite bundles vite.config.ts to .mjs and a static import of this .cjs would inline
// its require("fs") into esbuild's ESM __require shim ("Dynamic require ... not supported").
const _require = createRequire(import.meta.url);
const { vitePluginBundledPlugins } = _require('../plugins/scripts/vite-plugin-bundled-plugins.cjs');

export default defineConfig({
  plugins: [
    vitePluginBundledPlugins(),
    vue() as any,
  ],
  esbuild: {
    // Plugin source files use the @Graphic({}) decorator (experimentalDecorators), which esbuild does not support by default
    tsconfigRaw: {
      compilerOptions: {
        experimentalDecorators: true,
      },
    },
  },
  build: {
    lib: {
      entry: './src/index.ts',
      formats: ['es', 'umd'],
      name: 'ScadaEditorPluginSDK',
      // Match package.json exports (import: dist/index.js, require: dist/index.umd.cjs)
      // and the web shell's shared-deps copy path.
      fileName: (format) => (format === 'es' ? 'index.js' : 'index.umd.cjs'),
    },
    rollupOptions: {
      external: ['vue', 'vue-router', '@scada-editor/core', '@scada-editor/plugin-sdk', '@scada-editor/system', 'pinia', 'vue-i18n', '@monaco-editor/loader'],
      output: {
        globals: {
          vue: 'Vue',
          'vue-router': 'VueRouter',
          '@scada-editor/core': 'ScadaEditorCore',
          '@scada-editor/system': 'ScadaEditorSystem',
          pinia: 'Pinia',
          'vue-i18n': 'VueI18n',
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        silenceDeprecations: ['legacy-js-api', 'import'],
      },
    },
  },
});