import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { cloudflare } from '@cloudflare/vite-plugin';

const isSingleFile = process.env.SINGLEFILE === 'true';

export default defineConfig({
  plugins: isSingleFile ? [react(), viteSingleFile()] : [react(), cloudflare()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    ...(isSingleFile
      ? {
          assetsInlineLimit: 100000000,
          chunkSizeWarningLimit: 10000,
          cssCodeSplit: false,
        }
      : {
          cssCodeSplit: true,
        }),
  },
});
