import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'node:fs';
import path from 'node:path';

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [
    viteSingleFile({ removeViteModuleLoader: true }),
    {
      name: 'harden-standalone-output',
      closeBundle() {
        const outDir = path.resolve('release');
        const src = path.join(outDir, 'index.html');
        const dest = path.join(outDir, 'ShellshockGP.html');
        if (!fs.existsSync(src)) return;

        let html = fs.readFileSync(src, 'utf8');

        // Extract the inlined app <script type="module" ...>...</script> from <head>
        // and move it to the end of <body> as a classic IIFE script (no module / no crossorigin).
        const moduleTagMatch = html.match(/<script\b[^>]*\btype=["']module["'][^>]*>([\s\S]*?)<\/script>/i);
        if (moduleTagMatch) {
          const fullTag = moduleTagMatch[0];
          const scriptBody = moduleTagMatch[1];
          // Remove from its original position (use function replacement so '$' in JS is never interpreted!)
          html = html.replace(fullTag, () => '');
          // Insert clean classic <script> right before </body>
          html = html.replace(/<\/body>/i, () => `  <script>${scriptBody}</script>\n  </body>`);
        }

        // Remove any lingering crossorigin attributes on remaining style/link tags
        html = html.replace(/\s+crossorigin(?:=["'][^"']*["'])?/gi, '');

        fs.writeFileSync(dest, html, 'utf8');
        fs.unlinkSync(src);
      },
    },
  ],
  build: {
    outDir: 'release',
    emptyOutDir: true,
    target: 'es2020',
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 10000,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        format: 'iife',
        name: 'ShellshockGP',
        inlineDynamicImports: true,
      },
    },
  },
});
