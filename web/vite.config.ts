import { defineConfig } from 'vite';

// Built output is loaded by the Android WebView from
// https://appassets.androidplatform.net/assets/web/index.html
export default defineConfig({
  base: './',
  plugins: [
    {
      // Same mapping MainActivity does: kuromoji asks for *.dat.gz, we ship *.dat.gzip.
      name: 'kuromoji-dict-rename',
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url?.includes('/kuromoji-dict/') && req.url.endsWith('.dat.gz')) req.url += 'ip';
          next();
        });
      },
    },
  ],
  resolve: {
    // kuromoji's browser loader still calls path.join().
    alias: { path: 'path-browserify' },
  },
  build: {
    outDir: '../app/src/main/assets/web',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
  },
});
