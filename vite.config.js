import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8787',
      '/data': 'http://127.0.0.1:8787',
    },
  },
  preview: { host: '0.0.0.0', port: 4173 },
  build: {
    // 项目遵循热铁盒文档：不在任何地方使用 base64（Vite 默认会内联小资源）。
    assetsInlineLimit: 0,
    target: 'es2020',
    sourcemap: false,
  },
});
