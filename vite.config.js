import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

/**
 * 首页使用手写在 public/ 下的共享导航样式；admin、private 页直接加载
 * `/shared/theme.css`。这里保证共享样式永远排在 Vite 注入的主题样式之后，
 * 并在构建结束后生成一份不受主包 hash 影响的稳定主题副本。
 */
function sharedThemePlugin() {
  return {
    name: 'nz2508-shared-theme',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const shared = [
          '  <link rel="stylesheet" href="/shared/lingokit-ui.css" />',
          '  <link rel="stylesheet" href="/shared/nav.css" />',
        ].join('\n');
        const withoutSharedLinks = html.replace(
          /\s*<link rel="stylesheet" href="\/shared\/(?:lingokit-ui|nav)\.css" \/>/g,
          ''
        );
        return withoutSharedLinks.replace('</head>', `${shared}\n</head>`);
      },
    },
    closeBundle() {
      const dist = resolve(process.cwd(), 'dist');
      const assets = resolve(dist, 'assets');
      if (!existsSync(assets)) return;
      const css = readdirSync(assets).find((file) => /^index-.*\.css$/.test(file));
      if (!css) return;
      mkdirSync(resolve(dist, 'shared'), { recursive: true });
      copyFileSync(resolve(assets, css), resolve(dist, 'shared', 'theme.css'));
    },
  };
}

export default defineConfig({
  plugins: [sharedThemePlugin()],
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
