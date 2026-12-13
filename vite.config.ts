import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

const isSingleFile = process.env.SINGLEFILE === 'true';

export default defineConfig({
  plugins: isSingleFile ? [react(), viteSingleFile()] : [react()],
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
