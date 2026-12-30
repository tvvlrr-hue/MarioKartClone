import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'node:fs';
import path from 'node:path';

export default defineConfig({
  base: './',
  plugins: [
    viteSingleFile(),
    {
      name: 'rename-standalone-output',
      closeBundle() {
        const outDir = path.resolve('release');
        const src = path.join(outDir, 'index.html');
        const dest = path.join(outDir, 'ShellshockGP.html');
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dest);
          fs.unlinkSync(src);
        }
      },
    },
  ],
  build: {
    outDir: 'release',
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 10000,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
