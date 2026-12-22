// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com
//
// Builds @scada-editor/shared into a single self-contained browser ESM bundle
// (dist/index.es.js + dist/scada-shared.css). The web shell copies the bundle
// to /assets/scada-shared.esm.js and exposes it through the page import map,
// so directory plugins can keep `@scada-editor/shared` external instead of
// inlining echarts / xlsx / html2canvas / i18n into every plugin bundle.

import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'path';

export default defineConfig({
  plugins: [vue() as any],
  esbuild: {
    tsconfigRaw: {
      compilerOptions: {
        experimentalDecorators: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    minify: 'esbuild',
    target: 'es2020',
    cssCodeSplit: false,
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['es'],
      fileName: () => 'index.es.js',
      cssFileName: 'scada-shared',
    },
    rollupOptions: {
      // Host-provided singletons (same entries as apps/web SHARED_DEPS minus
      // '@scada-editor/shared' itself). Everything else (echarts, xlsx,
      // html2canvas, vue-i18n runtime if any) is bundled once here.
      external: [
        'vue',
        'vue-i18n',
        'pinia',
        'vue-demi',
        '@vue/devtools-api',
        '@scada-editor/core',
        '@scada-editor/plugin-sdk',
      ],
      output: {
        inlineDynamicImports: true,
      },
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