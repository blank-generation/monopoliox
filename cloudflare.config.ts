import { defineConfig, exports } from 'cf/config';
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'monopoliox',
    compatibilityDate: '2026-12-24',
    entrypoint,
    observability: { enabled: true },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    exports: {
      Game: exports.durableObject({ storage: 'sqlite' }),
    },
  },
});
