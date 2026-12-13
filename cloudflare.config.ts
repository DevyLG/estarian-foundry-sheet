import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'estarian-sheet',
    compatibilityDate: '2026-12-13',
    assets: {
      notFoundHandling: 'single-page-application',
    },
    observability: {
      enabled: true,
      logs: {
        enabled: true,
        invocationLogs: true,
        persist: true,
      },
      traces: {
        enabled: true,
        persist: true,
      },
    },
  },
});
