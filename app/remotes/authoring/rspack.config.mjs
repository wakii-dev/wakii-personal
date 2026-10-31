import { ModuleFederationPlugin } from '@module-federation/enhanced/rspack';
import { DefinePlugin, HtmlRspackPlugin } from '@rspack/core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Windows-safe absolute path (URL.pathname yields /C:/... which is wrong on win32)
const rootDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * Remote `authoring` — MF REMOTE (generated 2026-10-30 — gen-app --remote, the app/remotes/tasks pattern).
 * Exposes ./AuthoringPage — loaded into a shell slot (registry conventions/08; RENAMING
 * the name/expose is breaking — sync conventions/08 + shell). Dev port 4004 (conventions/05).
 * Pin matrix per app/shared mfToolkit (react 19.3.0 / rspack 1.7.12 / mf-enhanced 0.21.6
 * — upgrades require a re-spike through app/spike).
 *
 * Build-time env (conventions/06 — no hardcoding):
 *   API_BASE_URL — API base. Dev native: '' + the dev-server /api proxy (below).
 *     Prod (via gateway): '' (same-origin).
 *   REMOTE_PUBLIC_PATH — chunk publicPath. Dev: http://localhost:4004/ ;
 *     Prod: /remotes/authoring/ (relative via the gateway, conventions/08).
 */
const isDev = process.env.NODE_ENV !== 'production';

const apiBaseUrl = process.env.API_BASE_URL ?? '';
const publicPath = process.env.REMOTE_PUBLIC_PATH || (isDev ? 'http://localhost:4004/' : '/remotes/authoring/');

export default {
  // 2 entries (BUG-1 sf-5b — the tasks pattern): `index` = async boundary for the MF
  // container (remoteEntry.js — RUNTIME-006: a static shared entry → loadShareSync
  // before share init → crash in-shell); `standalone` = STATIC entry for the :4004
  // debug page — the whole graph bundles synchronously, no async shared chunks.
  // index.html only injects `standalone`.
  entry: {
    index: './src/index.tsx',
    standalone: './src/standalone.tsx',
  },
  output: {
    publicPath,
    filename: isDev ? '[name].js' : '[name].[contenthash].js',
    cssFilename: isDev ? '[name].css' : '[name].[contenthash].css',
    clean: true,
  },
  resolve: {
    extensions: ['.tsx', '.ts', '.jsx', '.js'],
    // fe-shared (READ-ONLY) imports NodeNext-style: './x.js' points at a .ts file
    extensionAlias: {
      '.js': ['.ts', '.tsx', '.js'],
    },
    // fe-shared src/ui imports 'react' but the package does not declare it — resolve
    // through the consumer's node_modules (the tasks pattern — one runtime singleton).
    modules: [path.resolve(rootDir, 'node_modules'), 'node_modules'],
  },
  module: {
    rules: [
      {
        test: /\.css$/,
        // Tailwind v4 via postcss — mirrors shell/tasks
        type: 'css',
        use: [
          {
            loader: 'postcss-loader',
            options: {
              postcssOptions: {
                plugins: { '@tailwindcss/postcss': {} },
              },
            },
          },
        ],
      },
      {
        test: /\.tsx?$/,
        // fe-shared is a raw TS package (main: ./src/index.ts) — the bundler compiles it too
        // + question/ + question-editor/ (NGUYÊN dir — gồm index.ts barrel root,
        // không chỉ src/) — @wakii/fe-shared subpaths consumed qua source (raw TS),
        // cùng pattern template (bundler compile fe-shared).
        include: [
          path.resolve(rootDir, 'src'),
          path.resolve(rootDir, '../../shared/question'),
          path.resolve(rootDir, '../../shared/question-editor'),
          // TOEIC data-entry (port doltech) import colorsV2 từ @wakii/fe-shared/dol-theme
          // (raw TS consumed qua source) — thiếu entry này swc bỏ qua file → rspack parse
          // TS bằng parser JS mặc định → "Expected ',', got 'ident'" ở export { type X }.
          path.resolve(rootDir, '../../shared/dol-theme'),
          /[\\/]app[\\/](shared|ui-kit)[\\/]src/,
          /[\\/]app[\\/]shared[\\/]auth-client[\\/]src/,
        ],
        use: {
          loader: 'builtin:swc-loader',
          options: {
            jsc: {
              parser: { syntax: 'typescript', tsx: true },
              transform: { react: { runtime: 'automatic' } },
              target: 'es2022',
            },
          },
        },
        type: 'javascript/auto',
      },
    ],
  },
  plugins: [
    // index.html is only for the standalone debug page (:4004) — injects ONLY the standalone entry
    new HtmlRspackPlugin({
      template: './index.html',
      chunks: ['standalone'],
    }),
    new DefinePlugin({
      __API_BASE_URL__: JSON.stringify(apiBaseUrl),
    }),
    new ModuleFederationPlugin({
      name: 'authoring',
      filename: 'remoteEntry.js',
      exposes: {
        './AuthoringPage': './src/AuthoringPage.tsx',
      },
      // Name có dấu gạch ngang ≠ JS identifier → library mặc định type 'var' FAIL build
      // ("Library name base (authoring) must be a valid identifier" — tasks/activity
      // không dính vì name là identifier hợp lệ). 'global' gán self['authoring'] —
      // host MF lookup theo remote name nên KHÔNG đổi name.
      library: { type: 'global', name: 'authoring' },
      // Singletons per the pin matrix — requiredVersion: false ("catalog:" deps confuse
      // mf-enhanced's inference); eager: true (BUG-1 sf-5b — stale prod chunk ids). Tasks pattern.
      shared: {
        react: { singleton: true, requiredVersion: false, eager: true },
        'react-dom': { singleton: true, requiredVersion: false, eager: true },
        'react/jsx-runtime': { singleton: true, requiredVersion: false, eager: true },
        // MUST be shared symmetrically with the shell — missing it splits the context from
        // the host QueryClientProvider → "No QueryClient set" when mounted in-shell (2026-10-23 lesson).
        '@tanstack/react-query': { singleton: true, requiredVersion: false, eager: true },
      },
    }),
  ],
  experiments: {
    css: true,
  },
  devServer: {
    port: Number(process.env.REMOTE_AUTHORING_PORT || 4004),
    headers: { 'Access-Control-Allow-Origin': '*' },
    hot: true,
    // DEV-ONLY proxy (the tasks pattern): dev with API_BASE_URL='' goes through this proxy.
    // authoring API (contracts/exams authoring surface) nằm trên exams-svc — wizard v1
    // demo chạy InMemoryWizardApi nhưng proxy vẫn trỏ đúng service cho HTTP transport.
    proxy: [
      {
        context: ['/api'],
        target: `http://localhost:${process.env.EXAMS_SVC_PORT || 3004}`,
      },
    ],
  },
};
